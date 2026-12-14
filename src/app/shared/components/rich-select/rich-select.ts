import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, ElementRef, inject, input, model, output, signal, viewChild } from '@angular/core';
import { Icon } from '../icon/icon';
import { STRINGS } from '../../../strings/en';

/** An option of the select: a picture and a tag are optional. `tagKind` colors the tag (`damage`, `stat`, `lb`, `skill`, `equip`, `materia`, `magic`, `multicast`, `unsupported`). */
export interface RichOption {
  value: string;
  label: string;
  /** another text the option is found by, never shown */
  alias?: string;
  disabled?: boolean;
  icon?: string;
  tag?: string;
  tagKind?: string;
  /** a small sign after the label (a star), with what it means as `markTitle` */
  mark?: string;
  markTitle?: string;
}

/** The dropdown of the site: options with an optional picture and tag, a search field in the list. `[(value)]` is the option chosen. */
@Component({
  selector: 'app-rich-select',
  imports: [Icon, NgTemplateOutlet],
  host: { '(document:click)': 'close($event)' },
  templateUrl: './rich-select.html',
  styleUrl: './rich-select.css',
})
export class RichSelect {
  protected readonly t = STRINGS.richSelect;
  /** a string is an option whose label is its value */
  readonly options = input.required<readonly (RichOption | string)[]>();
  readonly value = model('');
  readonly placeholder = input<string>(STRINGS.richSelect.select);
  /** when given, the list starts with the empty choice ('') under this name */
  readonly emptyLabel = input('');
  /** off for a short list: on a phone the keyboard would cover it */
  readonly focusSearch = input(true);
  readonly picked = output<string>();
  protected readonly open = signal(false);
  protected readonly query = signal('');
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  private readonly all = computed(() =>
    this.options().map((o): RichOption => (typeof o === 'string' ? { value: o, label: o } : o)),
  );
  /** a value that is not among the options (a unit hidden by a filter) is still shown */
  protected readonly current = computed((): RichOption | undefined => {
    const value = this.value();
    return this.all().find((o) => o.value === value) ?? (value ? { value, label: value } : undefined);
  });
  protected readonly shown = computed(() => {
    const text = this.query().trim().toLowerCase();
    return text ? this.all().filter((o) => `${o.label}|${o.alias ?? ''}`.toLowerCase().includes(text)) : this.all();
  });

  protected toggle(): void {
    if (this.open()) this.open.set(false);
    else this.show();
  }

  /** Opens the list on the chosen option. */
  show(): void {
    this.query.set('');
    this.open.set(true);
    setTimeout(() => {
      if (this.focusSearch()) this.host.querySelector('input')?.focus();
      this.scrollToSelected();
    });
  }

  /** The list opens with the chosen option in the middle (not from the first one). */
  private scrollToSelected(): void {
    const list = this.host.querySelector<HTMLElement>('ul');
    const selected = this.host.querySelector<HTMLElement>('li a.selected');
    if (!list || !selected) return;
    const offset = selected.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    list.scrollTop = offset - (list.clientHeight - selected.clientHeight) / 2;
  }

  protected close(event: Event): void {
    if (!this.host.contains(event.target as Node)) this.open.set(false);
  }

  /** Enter takes the first option found by what was typed. */
  protected pickFirst(): void {
    const first = this.query().trim() && this.shown().find((o) => !o.disabled);
    if (first) this.pick(first.value);
  }

  protected dismiss(): void {
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }

  protected pick(value: string): void {
    this.dismiss();
    this.value.set(value);
    this.picked.emit(value);
  }
}
