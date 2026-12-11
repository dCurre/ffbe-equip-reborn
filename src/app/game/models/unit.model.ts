import type { Rarity } from '../../../core/constants/unit-restrictions';

/**
 * A unit as `units.json`, `unitsWithPassives.json` and `unitsWithSkill.json` write it: the fields they share that the
 * pages read. Each page extends it with what it reads from its own file (`unitSearch.json` has another shape).
 */
export interface UnitData {
  id: string;
  name: string;
  jpname?: string;
  wikiEntry?: string;
  min_rarity: Rarity;
  max_rarity: Rarity;
  sex: string;
  /** the roles of the unit (a role the game does not name is null) */
  roles?: (string | null)[];
  equip: string[];
  stats: {
    maxStats: Record<string, number>;
    pots: Record<string, number>;
    plus?: { maxStats: Record<string, number>; minStats: Record<string, number> };
  };
  /** The Japan version of a unit with other abilities (`jp-<id>`): the id of the unit it is a version of. */
  variantOf?: string;
  /** on a unit with a Brave Shift: the id of the other form */
  braveShift?: string;
  /** on the Brave Shift form: the id of the unit it shifts from */
  braveShifted?: string;
  /** An NV unit that can be enhanced to NV+ with Azure Pearls (level 130, LB level 50): from the raw `awakening` of the unit. */
  nvPlus?: boolean;
  fragmentId?: string;
  /** a unit Global does not have: only Japan, or made for Exvius Offline */
  server?: 'JP' | 'Offline';
}

/**
 * In Chinese and Korean only the Global units have a translated name: by name alone, the English names of the Japan
 * and Exvius Offline ones would all come first. The language (`?l=`) is read once: a new language reloads the page (`ServerContext`).
 */
const JAPAN_LAST = ['zh', 'ko'].includes(new URLSearchParams(globalThis.location?.search).get('l') ?? '');

/** By name; in Chinese and Korean the Japan and Exvius Offline units after the Global ones. */
export const compareUnitNames = (a: UnitData, b: UnitData): number =>
  (JAPAN_LAST ? Number(!!a.server) - Number(!!b.server) : 0) || a.name.localeCompare(b.name);

/** A line of `releasedUnits.json`. `type` is how the unit is obtained (`event` = time limited). */
export interface ReleasedUnit {
  type: string;
  name: string;
  jpname?: string;
}
