import { inject, Injectable, signal } from '@angular/core';
import { StaticData } from './static-data';

/** A skill as it was: its effects, in the form the units have them. */
export interface OldSkill {
  effects: { effect: object | null; desc: string }[];
  mpCost?: number;
  /** only when the rework did not change it */
  chainFamily?: string;
}

/** What skills and items were before the game reworked them (`ALL/legacyValues.json`). */
export interface LegacyValues {
  skills: Record<string, OldSkill>;
  /** the fields of the item that were different, and texts for what is not a field */
  items: Record<string, Record<string, unknown> & { lines?: string[] }>;
  /** skill -> the units that did not have it yet (they learned it with their NV) */
  removed: Record<string, string[]>;
}

@Injectable({ providedIn: 'root' })
export class Legacy {
  private readonly values = signal<LegacyValues | null>(null);

  constructor() {
    // an extra line: without the file the pages show the current values only
    inject(StaticData)
      .get<LegacyValues>('legacyValues')
      .then(
        (values) => this.values.set(values),
        () => undefined,
      );
  }

  old(id: string | number): OldSkill | undefined {
    return this.values()?.skills?.[id];
  }

  /** The texts of an old skill: one for each effect, then the MP cost. */
  skill(id: string | number): readonly string[] {
    const old = this.old(id);
    if (!old) return [];
    const lines = old.effects.map((e) => e.desc);
    return old.mpCost === undefined ? lines : [...lines, `${old.mpCost} MP`];
  }

  removed(id: string | number, unitId: string | number): boolean {
    return !!this.values()?.removed?.[id]?.includes(String(unitId));
  }

  item(id: string | number) {
    return this.values()?.items?.[id];
  }
}
