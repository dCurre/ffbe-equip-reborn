import { ImportedEsper } from '../espers/esper-import';
import { ImportedItem } from '../inventory/inventory-model';
import { ImportedUnit } from '../units/unit-import';

/** A unit of the roster of a full save (the one of FFBE Offline). */
interface SaveUnit {
  /** the key of the copy in the other sections */
  instance_id?: string;
  master_id: string;
  level: number;
  nv_ex_level?: number;
  /** the over levels (0 to 10) */
  limit_ex_level?: number;
  lb_level?: number;
  /** HP, MP, ATK, DEF, MAG, SPR, doors included; missing: none */
  stat_pots?: unknown;
  /** the TMR and the STMR progress of the copy, 0 to 1000 (`""`: none yet); missing or `null`: complete (`null`: no TMR in that game) */
  affinity_points?: unknown;
  /** 1 for a unit marked as favourite in the game */
  favourite?: unknown;
}

/** What the site reads of a full save: the personal data (`identity`) and the rest are never read. */
export interface GameSave {
  /** the project that wrote the file (none: FFBE Offline) */
  source?: { name?: unknown; version?: unknown };
  roster: SaveUnit[];
  /** the enhanced skills of the copies: by `instance_id`, base skill id to the one it is at (missing: none yet) */
  exvius_sublimation?: { skills?: Record<string, Record<string, unknown>> };
  /** the Clash of Wills seasons: the stage played and the best score */
  exvius_tfa?: { seasons?: Record<string, { mission?: unknown; best_score?: unknown }> };
  /** the Dark Visions seasons: the best of each stage (its score is under an obfuscated key) */
  exvius_parade?: { seasons?: Record<string, { bests?: Record<string, Record<string, unknown>> }> };
  /** the Colosseum rounds played: `boss_wins` is the times the boss was beaten */
  exvius_colosseum?: { rounds?: Record<string, { boss_wins?: unknown }> };
  progress?: { cleared_missions?: unknown; cleared_challenges?: Record<string, unknown> };
  beasts?: { esper_id: string; rarity: number; level: number; board: string }[];
  vision_cards?: { vc_id: string; level: number }[];
  inventory?: {
    equipment?: { item_id: number; count: number }[];
    items?: { item_type: number; item_id: number; count: number }[];
  };
  /** the enhanced equipment: one entry per copy, which is no longer in the count of `inventory.equipment` */
  exvius_equipment_growth?: { items?: Record<string, { item_id: string; abilities?: { id: string }[] }> };
}

/** The ids of the game one kind of entry can have: the ones the site has too, and the ones it knows by another id. */
export interface IdTable {
  same: readonly string[];
  other: Readonly<Record<string, string>>;
}

/** `gameIds.json`, written by `tools/ids/sync.mjs`. */
export interface GameIds {
  units: IdTable;
  items: IdTable;
}

/**
 * The entries of a save under the ids of the site. An id the table does not list is not imported, even if the site has it:
 * in the game it can be another unit or item.
 */
export function toSiteIds<T extends { id: string }>(
  entries: readonly T[],
  { same, other }: IdTable,
): { known: T[]; unknown: string[] } {
  const unchanged = new Set(same);
  const known: T[] = [];
  const unknown: string[] = [];
  for (const entry of entries) {
    const id = other[entry.id] ?? (unchanged.has(entry.id) ? entry.id : undefined);
    if (id) known.push({ ...entry, id });
    else unknown.push(entry.id);
  }
  return { known, unknown };
}

const ITEM_TYPE_CONSUMABLE = 20;
const ITEM_TYPE_MATERIA = 22;

export const isSaveFile = (data: unknown): data is GameSave =>
  typeof data === 'object' &&
  data !== null &&
  !Array.isArray(data) &&
  Array.isArray((data as GameSave).roster) &&
  (data as GameSave).roster.every((u) => typeof u?.master_id === 'string' && typeof u.level === 'number');

/** The project that wrote the save, with its version: a file without `source` is one of FFBE Offline. */
export const saveSource = ({ source }: GameSave): string =>
  [source?.name, source?.version]
    .filter((part): part is string => typeof part === 'string' && part.trim() !== '')
    .join(' ') || 'FFBE Offline';

/** The TMR (0) or STMR (1) progress of a copy; a copy without the field counts as complete. */
const trust = ({ affinity_points: points }: SaveUnit, index: 0 | 1): number =>
  Array.isArray(points) ? Math.min(1000, Math.max(0, Number(points[index]) || 0)) : 1000;

const within = (value: unknown, max: number): number => Math.min(max, Math.max(0, Math.floor(Number(value) || 0)));

/**
 * The units of the save in the format of the unit file: one entry per unit owned (a copy is a row, like the file of the
 * game). The TMR moogles and the other items stored as units (ids starting with 9) are not units.
 */
export const unitsFromSave = (save: GameSave): ImportedUnit[] =>
  save.roster
    .filter((u) => !u.master_id.startsWith('9'))
    .map((u) => ({
      id: u.master_id,
      level: u.level,
      tmr: trust(u, 0),
      stmr: trust(u, 1),
      exRank: u.nv_ex_level ?? 0,
      overLevel: within(u.limit_ex_level, 10),
      lbLevel: within(u.lb_level, 99),
      enhanced: Object.fromEntries(
        Object.entries(save.exvius_sublimation?.skills?.[u.instance_id ?? ''] ?? {}).map(([base, at]) => [base, String(at)]),
      ),
      statPots: Array.from({ length: 6 }, (_, i) => within(Array.isArray(u.stat_pots) ? u.stat_pots[i] : 0, 2000)),
      ...(u.favourite ? { favourite: true } : {}),
    }));

/** The consumables of the save in the format of the consumables file (the ones that are owned). */
export const consumablesFromSaveFile = (save: GameSave): { itemId: string; itemQty: string }[] =>
  (save.inventory?.items ?? [])
    .filter((i) => i.item_type === ITEM_TYPE_CONSUMABLE && i.count > 0)
    .map((i) => ({ itemId: String(i.item_id), itemQty: String(i.count) }));

/** The Espers of the save in the format of the Esper file (the board is the same hex string). */
export const espersFromSave = (save: GameSave): ImportedEsper[] =>
  (save.beasts ?? []).map((e) => ({ id: e.esper_id, rarity: e.rarity, level: e.level, board: e.board }));

/** The ids of the stages the save has cleared (all of them: the Events page marks the ones it lists). */
export const clearedFromSave = (save: GameSave): number[] => {
  const cleared = save.progress?.cleared_missions;
  return (Array.isArray(cleared) ? cleared : []).map(Number).filter((id) => Number.isInteger(id) && id > 0);
};

/** The ids of the Colosseum rounds whose boss the save has beaten (they open the next round). */
export const colosseumFromSave = (save: GameSave): number[] =>
  Object.entries(save.exvius_colosseum?.rounds ?? {})
    .filter(([, round]) => Number(round.boss_wins) > 0)
    .map(([id]) => Number(id));

/** The best score of the stages that have one (Clash of Wills, Dark Visions), by stage. */
export const scoresFromSave = (save: GameSave): Record<string, number> =>
  Object.fromEntries([
    ...Object.values(save.exvius_parade?.seasons ?? {}).flatMap(({ bests }) =>
      Object.entries(bests ?? {}).flatMap(([stage, best]) =>
        Number(best['7HSK9eBV']) > 0 ? [[stage, Number(best['7HSK9eBV'])]] : [],
      ),
    ),
    ...Object.values(save.exvius_tfa?.seasons ?? {}).flatMap(({ mission, best_score }) =>
      Number(mission) > 0 && Number(best_score) > 0 ? [[String(mission), Number(best_score)]] : [],
    ),
  ]);

/**
 * The bonus objectives completed in each stage, as their positions in the stage (0: the first). The save has their ids,
 * which end with the position; some stages count from 1, so a lowest digit of 1 is read as the first objective ("Complete
 * the quest", done with every clear).
 */
export const challengesFromSave = (save: GameSave): Record<string, number[]> =>
  Object.fromEntries(
    Object.entries(save.progress?.cleared_challenges ?? {}).flatMap(([stage, ids]) => {
      const digits = (Array.isArray(ids) ? ids : []).map((id) => Number(String(id).slice(-1))).filter(Number.isInteger);
      const first = Math.min(1, ...digits);
      return digits.length ? [[stage, digits.map((digit) => digit - first)]] : [];
    }),
  );

/**
 * The equipment, materia and vision cards of the save in the format of the inventory file (what is equipped on a unit is
 * already counted in the inventory of the save). The ids the site does not know (new or custom items) are left out by
 * `toSiteIds`, and a later save imports them once `gameIds.json` lists them.
 */
export const itemsFromSave = (save: GameSave): ImportedItem[] => [
  ...(save.inventory?.equipment ?? []).map((i) => ({ id: String(i.item_id), count: i.count })),
  ...(save.inventory?.items ?? [])
    .filter((i) => i.item_type === ITEM_TYPE_MATERIA)
    .map((i) => ({ id: String(i.item_id), count: i.count })),
  ...(save.vision_cards ?? []).map((c) => ({ id: c.vc_id, count: 1, level: c.level })),
  ...Object.values(save.exvius_equipment_growth?.items ?? {}).map((i) => ({
    id: String(i.item_id),
    count: 1,
    enhancements: (i.abilities ?? []).slice(0, 3).map((a) => String(a.id)),
  })),
];
