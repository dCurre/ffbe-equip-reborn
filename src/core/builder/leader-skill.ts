import { baseStats } from '../constants/base-lists.js';

/** The boosts (%) of a leader skill to the base stats (`leaderSkills.json`). */
type Boost = { hp?: number; mp?: number; atk?: number; def?: number; mag?: number; spr?: number };

/** What a leader skill gives to the units of some categories; `morale` replaces it in the battles with morale (Clash of Wills). */
export interface LeaderEffect extends Boost {
  categories: string[];
  /** a category the unit must have too ("Water units in The Guardians") */
  requires?: string;
  morale?: Boost & { categories: string[] };
}

export interface LeaderSkill {
  name: string;
  effects: LeaderEffect[];
}

/**
 * The boost (%) the leader skill gives to a unit: the first effect that has one of the categories of the unit (and
 * the required one, if any)
 * (the effects never stack, and the data lists the highest first). Empty when the unit has none.
 * shortcut: "the first one", checked on the 22 skills with two effects (all in descending order); verify in game if a new one is not.
 */
export function leaderBoost(
  skill: LeaderSkill | undefined,
  categories: string[] | undefined,
  morale: boolean,
): Record<string, number> {
  for (const effect of skill?.effects ?? []) {
    const used = morale && effect.morale ? effect.morale : effect;
    if (
      used.categories.some((category) => categories?.includes(category)) &&
      (!effect.requires || categories?.includes(effect.requires))
    )
      return Object.fromEntries(
        baseStats.map((stat) => [stat, used[stat as keyof Boost] ?? 0]).filter(([, value]) => value),
      );
  }
  return {};
}
