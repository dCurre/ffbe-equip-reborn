import { inject, Injectable } from '@angular/core';
import { GoogleDrive } from './google-drive';

/** The files of the user's data in the Drive app folder; the file name is `<table>_<server>.json`, as on the old site. */
export type UserTable = 'itemInventory' | 'units' | 'espers' | 'consumables' | 'savedTeams' | 'settings' | 'clearedMissions' | 'clearedChallenges' | 'stageScores';

/** The user's inventory, units, espers and consumables, one set per game server. */
@Injectable({ providedIn: 'root' })
export class UserData {
  private readonly drive = inject(GoogleDrive);

  readonly loggedIn = this.drive.loggedIn;

  read<T = Record<string, unknown>>(table: UserTable, emptyValue = {} as T): Promise<T> {
    return this.drive.readJson<T>(this.fileName(table), emptyValue);
  }

  write(table: UserTable, data: unknown): Promise<void> {
    return this.drive.writeJson(this.fileName(table), data);
  }

  private fileName(table: UserTable): string {
    // the Global and Japan data are one set (`ALL`), the files the users saved keep the name of the Global server
    return `${table}_GL.json`;
  }
}
