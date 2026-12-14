import { Component, computed, input, output, signal } from '@angular/core';
import { Button } from '../../../shared/components/button/button';
import { Checkbox } from '../../../shared/components/checkbox/checkbox';
import { Icon } from '../../../shared/components/icon/icon';
import { STRINGS } from '../../../strings/en';
import type { LegacyEntry } from '../shared/legacy-apply';

/** A button that opens the list of the reworked skills and items: each with what changed and its switch. */
@Component({
  selector: 'app-legacy-picker',
  imports: [Button, Checkbox, Icon],
  host: { '(document:click)': 'open.set(false)', '(keydown.escape)': 'escape($event)' },
  templateUrl: './legacy-picker.html',
  styleUrls: ['../../../shared/components/rich-select/rich-select.css', './legacy-picker.css'],
})
export class LegacyPicker {
  protected readonly t = STRINGS.legacy;
  readonly choices = input.required<readonly (LegacyEntry & { on: boolean })[]>();
  readonly busy = input(false);
  readonly chosen = output<{ ids: readonly string[]; on: boolean }>();
  protected readonly open = signal(false);
  protected readonly count = computed(() => this.choices().filter((choice) => choice.on).length);

  /** an Esc that closes the list stops here (a page clears its search on Esc) */
  protected escape(event: Event): void {
    if (this.open()) event.stopPropagation();
    this.open.set(false);
  }

  protected setAll(on: boolean): void {
    this.chosen.emit({ ids: this.choices().map((choice) => choice.id), on });
  }

  protected image(icon: string): string {
    return icon.startsWith('img/') ? icon : `img/items/${icon}`;
  }
}
