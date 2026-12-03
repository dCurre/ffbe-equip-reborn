import { Component, computed, effect, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
import { Button } from '../../../shared/components/button/button';
import { Icon } from '../../../shared/components/icon/icon';
import { Panel } from '../../../shared/components/panel/panel';
import { Toast } from '../../../shared/services/toast';
import type { SavedTeams } from '../shared/saved-teams';
import { pictureId } from '../../../shared/helpers/unit-picture';
import { STRINGS } from '../../../strings/en';

/**
 * The bar of the teams saved in the Drive: it unfolds into the list to load, add or delete a team; a new team is named
 * in the bar itself. No confirmation: loading and deleting offer an Undo instead.
 */
@Component({
  selector: 'app-saved-teams',
  imports: [Panel, Button, Icon],
  templateUrl: './saved-teams.html',
  styleUrl: './saved-teams.css',
})
export class SavedTeamsPanel {
  protected readonly pictureId = pictureId;
  protected readonly t = STRINGS.savedTeams;
  private readonly toast = inject(Toast);

  readonly teams = input.required<SavedTeams>();
  /** the builder has units: saving makes sense */
  readonly hasUnits = input.required<boolean>();
  readonly save = output<void>();
  readonly saveAs = output<string>();
  readonly loadTeam = output<number>();
  readonly importTeam = output<number>();

  protected readonly listOpen = signal(false);
  protected readonly naming = signal(false);
  protected readonly name = signal('');
  private readonly nameField = viewChild<ElementRef<HTMLInputElement>>('nameField');

  /** The newest team first. */
  protected readonly entries = computed(() =>
    this.teams()
      .teams()
      .map((saved, index) => ({ saved, index }))
      .reverse(),
  );

  constructor() {
    effect(() => this.nameField()?.nativeElement.focus());
    // the list is read from the Drive the first time it opens; it closes again when the Drive cannot be read
    effect(() => {
      if (this.listOpen())
        void this.teams()
          .load()
          .then((read) => read || this.listOpen.set(false));
    });
  }

  protected saveClicked(): void {
    if (this.teams().current() < 0) this.startNaming();
    else this.save.emit();
  }

  protected startNaming(): void {
    this.name.set('');
    this.naming.set(true);
  }

  protected confirmName(): void {
    const name = this.name().trim();
    if (!name) {
      this.toast.show(this.t.pleaseEnterAName, 'error');
      return;
    }
    this.naming.set(false);
    this.saveAs.emit(name);
  }

  protected load(index: number): void {
    this.listOpen.set(false);
    this.loadTeam.emit(index);
  }

  protected importClicked(index: number): void {
    this.listOpen.set(false);
    this.importTeam.emit(index);
  }
}
