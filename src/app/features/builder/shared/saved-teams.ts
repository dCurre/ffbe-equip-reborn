import { computed, signal } from '@angular/core';
import type { Toast, ToastAction } from '../../../shared/services/toast';
import type { UserData } from '../../../shared/services/user-data';
import { STRINGS } from '../../../strings/en';
import type { SharedData } from './state-hash';

export interface SavedTeam {
  name: string;
  /** the data of a build link, as the page writes it */
  team: SharedData;
}

/** The teams the user saved in the Drive (the `savedTeams` file), and which one is open in the builder. */
export class SavedTeams {
  readonly teams = signal<readonly SavedTeam[]>([]);
  /** the index of the team being edited, -1 for a new one */
  readonly current = signal(-1);
  readonly title = computed(() => {
    const team = this.teams()[this.current()];
    return team ? team.name : STRINGS.savedTeams.newTeam;
  });

  private file: Record<string, unknown> = {};
  private loaded = false;

  constructor(
    private readonly userData: UserData,
    private readonly toast: Toast,
  ) {}

  /** Reads the teams the first time; false when the Drive could not be read. */
  async load(): Promise<boolean> {
    if (this.loaded) return true;
    try {
      this.file = await this.userData.read<Record<string, unknown>>('savedTeams');
      this.teams.set((this.file['teams'] as SavedTeam[] | undefined) ?? []);
      this.loaded = true;
      return true;
    } catch {
      this.toast.show(STRINGS.savedTeams.anErrorOccuredWhile, 'error');
      return false;
    }
  }

  /** Saves over the team being edited. */
  async save(team: SharedData): Promise<void> {
    const index = this.current();
    await this.write(this.teams().map((saved, i) => (i === index ? { ...saved, team } : saved)));
  }

  /** Saves a new team, which becomes the one being edited. */
  async saveAs(name: string, team: SharedData): Promise<void> {
    if (!(await this.load())) return;
    if (await this.write([...this.teams(), { name, team }])) this.current.set(this.teams().length - 1);
  }

  /** Deletes a team at once; the message offers to put it back. */
  async remove(index: number): Promise<void> {
    const [teams, current] = [this.teams(), this.current()];
    const undo = { label: STRINGS.savedTeams.undo, run: () => void this.restore(teams, current) };
    if (
      !(await this.write(
        this.teams().filter((_, i) => i !== index),
        STRINGS.savedTeams.teamDeleted,
        undo,
      ))
    )
      return;
    if (current === index) this.current.set(-1);
    else if (current > index) this.current.set(current - 1);
  }

  private async restore(teams: readonly SavedTeam[], current: number): Promise<void> {
    if (await this.write(teams)) this.current.set(current);
  }

  private async write(
    teams: readonly SavedTeam[],
    message: string = STRINGS.savedTeams.teamSaved,
    action?: ToastAction,
  ): Promise<boolean> {
    try {
      await this.userData.write('savedTeams', { ...this.file, teams });
      this.teams.set(teams);
      this.toast.show(message, 'success', action);
      return true;
    } catch {
      this.toast.show(STRINGS.savedTeams.anErrorOccuredWhile2, 'error');
      return false;
    }
  }
}
