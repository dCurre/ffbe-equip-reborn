import type { WritableSignal } from '@angular/core';
import { elementList } from '../../../../core/constants/base-lists';
import type { Traits } from '../../../game/components/monster-traits/monster-traits';
import type { BuilderState } from './builder-state';
import { defaultMonsterAttackFormula } from './goal';

const STATS = ['atk', 'def', 'mag', 'spr'] as const;
/** The buffs of the enemy, in percent. */
export type EnemyBuffs = Partial<Record<(typeof STATS)[number], number>>;

/** A monster as the Builder takes it from the Events page. */
export interface Enemy {
  name: string;
  atk?: number | null;
  def?: number | null;
  mag?: number | null;
  spr?: number | null;
  races: string[];
  traits?: Traits;
  icon?: string;
  source?: string;
}

/** Who the enemy is, to show it in the Enemy tab; null when the values are typed by hand. */
export interface EnemyInfo {
  name: string;
  icon?: string;
  /** made for Exvius Offline: it has no wiki page */
  offline?: boolean;
}

/**
 * Makes the monster the enemy of the build: stats, buffs, breaks allowed, element resistances and races. With
 * `breakUnknown` a monster that says nothing about the breaks keeps them allowed, else it cannot be broken.
 */
export function setEnemy(s: BuilderState, enemy: Enemy, buffs: EnemyBuffs, breakUnknown = false): void {
  const text = (value: unknown): string => (value ? String(value) : '');
  const { traits } = enemy;
  s.monster.set({ atk: text(enemy.atk), mag: text(enemy.mag), def: text(enemy.def), spr: text(enemy.spr) });
  // the wiki writes the damage resistances in the notes: "25% physical resistance.", "Magical damage resist 50%"
  const notes = (traits?.notes ?? []).join(' ');
  const resisted = (kind: string): string => {
    const found = new RegExp(
      `${kind} damage resist (\\d+)%|(\\d+)% ${kind} resistance|resistant to ${kind} damage \\((\\d+)%`,
      'i',
    ).exec(notes);
    return text(Number(found?.[1] ?? found?.[2] ?? found?.[3] ?? 0));
  };
  s.monsterDamageResists.set({ physical: resisted('physical'), magical: resisted('magical') });
  s.monsterBuffs.set(Object.fromEntries(STATS.map((stat) => [stat, text(buffs[stat])])));
  s.monsterBreaks.set({});
  s.monsterBreakability.set(
    Object.fromEntries(
      STATS.map((stat) => [stat, breakUnknown && !traits?.break ? true : !!traits?.break?.includes(stat)]),
    ),
  );
  s.monsterResists.set(
    Object.fromEntries(
      elementList.map((element) => [
        element,
        // the absorbed elements are 999 in the Builder
        traits?.absorb?.includes(element)
          ? '999'
          : text([...(traits?.resist ?? []), ...(traits?.weak ?? [])].find((r) => r.name === element)?.percent),
      ]),
    ),
  );
  s.races.set(enemy.races);
  s.monsterInfo.set({ name: enemy.name, icon: enemy.icon, offline: enemy.source === 'offline' });
  s.refresh();
}

/** The enemy of a page just opened. */
export const blankEnemy = () => ({
  races: [] as readonly string[],
  monsterInfo: null as EnemyInfo | null,
  monster: { atk: '', mag: '', def: '', spr: '' },
  monsterBreaks: {} as Record<string, string>,
  monsterBuffs: {} as Record<string, string>,
  monsterDamageResists: { physical: '', magical: '' },
  morale: false,
  monsterBreakability: { atk: true, def: true, mag: true, spr: true } as Record<string, boolean>,
  monsterResists: {} as Record<string, string>,
  monsterImperils: {} as Record<string, string>,
  monsterAttackFormula: defaultMonsterAttackFormula,
});
export type EnemyValues = ReturnType<typeof blankEnemy>;

/** Writes some inputs of the enemy; returns the ones they replaced, to write them back (Undo). */
export function writeEnemy(s: BuilderState, values: Partial<EnemyValues>): Partial<EnemyValues> {
  const before: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    const input = s[key as keyof EnemyValues] as WritableSignal<unknown>;
    before[key] = input();
    input.set(value);
  }
  s.refresh();
  return before;
}
