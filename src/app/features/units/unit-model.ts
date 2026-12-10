import type { SpriteName } from '../../shared/components/icon/icon';
import { is7StarOrNV, isNV, isNVA, type Rarity } from '../../../core/constants/unit-restrictions';
import type { Item } from '../../game/helpers/item';
import { compareUnitNames, type UnitData } from '../../game/models/unit.model';
import { isOwned, ItemInventory, OwnedUnit, OwnedUnits, totalCopies } from '../../shared/services/inventory';
import { STRINGS } from '../../strings/en';
import { searchName } from '../../shared/helpers/search-name';
import { rarityPictureId } from '../../shared/helpers/unit-picture';

/** A unit of `units.json`. */
export interface GameUnit extends UnitData {
  /** Added from `releasedUnits.json`: how the unit is obtained (`event` = time limited). */
  summon_type?: string;
}

/** The TMR / STMR item of a unit, a line of `data.json`. */
export interface TrustItem extends Item {
  tmrUnit?: string;
  stmrUnit?: string;
}

/**
 * The units as they can be owned: a Global unit also reaches what only its [JP] version has (a higher rarity, the NV+ of
 * a unit born NV), as FFBE Offline gives it to the Global unit.
 */
export function withVersionForms(units: Readonly<Record<string, GameUnit>>): Record<string, GameUnit> {
  const result = { ...units };
  for (const version of Object.values(units)) {
    const unit = version.variantOf ? result[version.variantOf] : undefined;
    if (!unit) continue;
    if (rarityValue(version) > rarityValue(unit)) result[unit.id] = { ...unit, max_rarity: version.max_rarity };
    else if (version.nvPlus && isNV(unit)) result[unit.id] = { ...unit, nvPlus: true };
  }
  return result;
}

/** A rarity to draw: an NV / NVA crystal picture, then the stars (`filled` of the base, up to `total` with empty ones). */
export interface RarityParts {
  icon: SpriteName | 'crystal-NVPlus' | null;
  filled: number;
  total: number;
}

export function rarityParts(min: Rarity, max: Rarity): RarityParts {
  if (min === 'NV') return { icon: 'crystal-NV', filled: 0, total: 0 };
  const base = Number(min);
  if (max === 'NV') return { icon: 'crystal-NVA', filled: base, total: base }; // the base, as the stars of the other rarities
  return { icon: null, filled: base, total: Math.max(base, Number(max)) };
}

/** The picture of a unit: its highest form (a 7* that is not owned as 7* shows the 6* picture). */
export function unitImage(unit: GameUnit, owned: OwnedUnit | undefined): string {
  const shown = unit.max_rarity === '7' && owned && !owned.sevenStar ? '6' : unit.max_rarity;
  return `img/units/unit_icon_${rarityPictureId(unit.id, shown)}.png`;
}

const rarityValue = (unit: GameUnit): number => (unit.max_rarity === 'NV' ? 8 : Number(unit.max_rarity));

export function sortByRarity(units: readonly GameUnit[]): GameUnit[] {
  return [...units].sort((a, b) => {
    const maxA = rarityValue(a);
    const maxB = rarityValue(b);
    if (maxA !== maxB) return maxB - maxA;
    // the units that reach NV+ come before the other ones born NV
    if (a.min_rarity === b.min_rarity) return Number(!!b.nvPlus) - Number(!!a.nvPlus) || compareUnitNames(a, b);
    return (isNV(b) ? 8 : Number(b.min_rarity)) - (isNV(a) ? 8 : Number(a.min_rarity));
  });
}

/** The letter a name is filed under (accents ignored); every other first character goes under "#". */
export function initialOf(name: string): string {
  const letter = name.normalize('NFD').replace(/[̀-ͯ]/g, '').charAt(0).toUpperCase();
  return /^[A-Z]$/.test(letter) ? letter : '#';
}

export const sortAlphabetically = (units: readonly GameUnit[]): GameUnit[] =>
  [...units].sort(compareUnitNames);

/** Units that have a TMR, by the name of the TMR. */
export const sortByTrustName = (units: readonly GameUnit[], tmrs: Readonly<Record<string, TrustItem>>): GameUnit[] =>
  [...units].sort((a, b) => tmrs[a.id].name.localeCompare(tmrs[b.id].name));

/** Every word of the search must be in the name of the unit, or be one of its equipments. */
export function filterByName(units: readonly GameUnit[], text: string): GameUnit[] {
  const words = text.toLowerCase().split(' ');
  return units.filter((unit) =>
    words.every((word) => searchName(unit).toLowerCase().includes(word) || unit.equip.includes(word)),
  );
}

export function filterByTrustName(
  units: readonly GameUnit[],
  tmrs: Readonly<Record<string, TrustItem>>,
  text: string,
): GameUnit[] {
  const search = text.toLowerCase();
  return units.filter((unit) => tmrs[unit.id] && (!search || tmrs[unit.id].name.toLowerCase().includes(search)));
}

// --- Collection statistics ---

/** The rows of the statistics: each unit is in one only, the one of its base rarity, whatever it reaches. */
export type RarityKey = 'NV' | '5' | '4' | '3';
export interface StatLine {
  /** units owned (different ones) */
  different: number;
  total: number;
}
export type StatGroup = Record<RarityKey, StatLine>;
export interface CollectionStats {
  all: StatGroup;
  timeLimited: StatGroup;
  notLimited: StatGroup;
}

const emptyGroup = (): StatGroup => ({
  NV: { different: 0, total: 0 },
  '5': { different: 0, total: 0 },
  '4': { different: 0, total: 0 },
  '3': { different: 0, total: 0 },
});

export function collectionStats(units: readonly GameUnit[], owned: OwnedUnits): CollectionStats {
  const all = emptyGroup();
  const timeLimited = emptyGroup();
  for (const unit of units) {
    const key = String(unit.min_rarity) as RarityKey;
    if (!(key in all)) continue;
    const mine = Number(isOwned(owned[unit.id])); // in any form
    for (const group of unit.summon_type === 'event' ? [all, timeLimited] : [all]) {
      group[key].total++;
      group[key].different += mine;
    }
  }
  const notLimited = emptyGroup();
  for (const key of Object.keys(all) as RarityKey[]) {
    notLimited[key] = {
      different: all[key].different - timeLimited[key].different,
      total: all[key].total - timeLimited[key].total,
    };
  }
  return { all, timeLimited, notLimited };
}

// --- Edits of the owned units (each one changes `owned` in place and returns nothing) ---

/** The copies a TMR can come from: the NV ones (`nv`) or the base ones, plus two for each 7* one. */
const tmrCopies = (nv: boolean, mine: Pick<OwnedUnit, 'number' | 'sevenStar' | 'nv'>): number =>
  (nv ? (mine.nv ?? 0) : mine.number) + (mine.sevenStar ?? 0) * 2;

/** The awakened copies, 7* and NV: the ones an STMR can come from. */
const awakenedCopies = (mine: Pick<OwnedUnit, 'sevenStar' | 'nv'>): number => (mine.sevenStar ?? 0) + (mine.nv ?? 0);

/**
 * How many of the owned copies have the TMR / STMR unlocked, out of the ones that can (every copy for the TMR, the
 * awakened ones for the STMR): from the unit only, whatever is in the inventory.
 */
export function unlockedTrust(mine: OwnedUnit | undefined) {
  const counter = (copies: number, toFarm = 0) => ({ unlocked: Math.max(0, copies - toFarm), copies });
  return {
    tmr: counter(mine ? totalCopies(mine) : 0, mine?.farmable),
    stmr: counter(mine ? awakenedCopies(mine) : 0, mine?.farmableStmr),
  };
}

/** The copies still to farm: never less than none, nor more than the copies there are. */
const toFarm = (count: number, copies: number): number => Math.max(0, Math.min(count, copies));

/** Takes the unit out of the collection when nothing is owned or left to farm. */
function dropIfEmpty(owned: OwnedUnits, id: string): void {
  const mine = owned[id];
  if (!mine.number && !mine.farmable && !mine.tmrMoogles && !mine.sevenStar && !mine.farmableStmr && !mine.nv) {
    delete owned[id];
  }
}

/**
 * One more copy of a unit: its TMR (and its STMR, for an awakened one) is still to farm, whatever the inventory holds. With
 * an `exLevel` the copy is an NV one (NV+ with that `rarity`) at that EX level, whatever the base of the unit; with only a
 * `rarity` (`"1"` … `"7"`) it is a copy of that rarity, else one of the lowest rarity.
 */
export function addOne(
  owned: OwnedUnits,
  unit: GameUnit,
  exLevel?: number,
  rarity?: string,
): void {
  const nvUnit = isNV(unit);
  const nv = nvUnit || exLevel !== undefined; // an NV copy
  const sevenStar = !nv && rarity === '7';
  owned[unit.id] ??= is7StarOrNV(unit)
    ? { number: 0, farmable: 0, farmableStmr: 0, ...(nv ? { nv: 0 } : {}) }
    : { number: 0, farmable: 0 };
  const mine = owned[unit.id];
  // the copies of an NV unit live in `nv` only (like in an import); `number` stays 0
  if (nv) {
    const counts = [...exCounts(mine)];
    const plus = [...nvPlusExCounts(mine)];
    const level = exLevel ?? 0; // a new copy is at EX0 unless the pill of a level asked for it
    counts[level]++;
    if (rarity === 'NV+') plus[level]++;
    mine.nv = (mine.nv ?? 0) + 1;
    setNvCopies(mine, counts, plus);
  } else if (sevenStar) {
    mine.sevenStar = (mine.sevenStar ?? 0) + 1;
  } else {
    const at = rarity ?? unit.min_rarity;
    mine.base = { ...baseCopies(unit, mine) };
    mine.number += 1;
    mine.base[at] = (mine.base[at] ?? 0) + 1;
  }
  mine.farmable += 1;
  if (nv || sevenStar) mine.farmableStmr = (mine.farmableStmr ?? 0) + 1;
}

/** What the "tools" tab adds: one copy of each unit the user has none of; returns those units. */
export function addMissing(owned: OwnedUnits, units: readonly GameUnit[]): GameUnit[] {
  const missing = units.filter((unit) => !isOwned(owned[unit.id]));
  for (const unit of missing) addOne(owned, unit);
  return missing;
}

/** A copy of any rarity can be removed; an NV unit has its copies in `nv` only (as in an import). */
export const canRemove = (unit: GameUnit, mine: OwnedUnit | undefined): boolean =>
  !!mine && (isNV(unit) ? (mine.nv ?? 0) : totalCopies(mine)) >= 1;

/** A unit with a 7★ can be awakened while a base copy is owned. */
export const canAwaken = (unit: GameUnit, mine: OwnedUnit | undefined): boolean =>
  unit.max_rarity === '7' && (mine?.number ?? 0) >= 1;

/**
 * One copy less (the reverse of `addOne`): a copy still to farm goes first, so what is unlocked stays. The unit leaves the
 * collection when nothing is left. The lowest copy goes first: a base one, then a 7* one, then an NV one (a plain NV one
 * before an NV+). With an `exLevel` it is a copy of that EX level that goes (of the grade of `rarity`, `"NV"` or `"NV+"`),
 * with only a `rarity` a copy of that rarity (nothing happens when there is none).
 */
export function removeOne(
  owned: OwnedUnits,
  unit: GameUnit,
  exLevel?: number,
  rarity?: string,
): void {
  const mine = owned[unit.id];
  if (!mine) return;
  const nvUnit = isNV(unit);
  const counts = [...exCounts(mine)];
  const plus = [...nvPlusExCounts(mine)];
  const plain = counts.map((n, level) => n - plus[level]);
  const there =
    exLevel !== undefined
      ? (rarity === 'NV+' ? plus : rarity === 'NV' ? plain : counts)[exLevel] > 0
      : rarity === undefined
        ? canRemove(unit, mine)
        : (rarity === '7' ? (mine.sevenStar ?? 0) : (baseCopies(unit, mine)[rarity] ?? 0)) > 0;
  if (!there) return;
  const nv = nvUnit || exLevel !== undefined || (rarity === undefined && !mine.number && !mine.sevenStar);
  const sevenStar = !nv && (rarity === undefined ? !mine.number : rarity === '7');
  if (nv) {
    // without a level, the plain NV copy with the lowest EX level; an NV+ one when there is no plain one
    const lowestPlain = plain.findIndex((n) => n > 0);
    const level = exLevel ?? (lowestPlain >= 0 ? lowestPlain : plus.findIndex((n) => n > 0));
    if (rarity === 'NV+' || !plain[level]) plus[level]--;
    counts[level]--;
    mine.nv! -= 1;
    setNvCopies(mine, counts, plus);
    if (nvUnit) mine.number = 0; // an NV unit never keeps base copies
  } else if (sevenStar) {
    mine.sevenStar! -= 1;
  } else {
    takeBaseCopies(mine, unit, 1, rarity);
    mine.number -= 1;
  }
  mine.farmable = toFarm(mine.farmable - 1, totalCopies(mine));
  if (nv || sevenStar) mine.farmableStmr = toFarm((mine.farmableStmr ?? 0) - 1, awakenedCopies(mine));
  dropIfEmpty(owned, unit.id);
}

/** How a 7* unit can be awakened: with two copies, or with one copy and a prism. */
export function awaken(mine: OwnedUnit, unit: GameUnit, copiesUsed: 1 | 2): void {
  takeBaseCopies(mine, unit, copiesUsed);
  mine.number -= copiesUsed;
  mine.sevenStar = (mine.sevenStar ?? 0) + 1;
  mine.farmableStmr = (mine.farmableStmr ?? 0) + 1;
}

/** The ways an STMR can have been farmed; each one says what it used up. */
export type StmrSource = 'sevenStar' | 'twoLower' | 'oneLowerAndMoogle' | 'moogles';

export function farmedStmrSources(mine: OwnedUnit): { source: StmrSource; text: string }[] {
  const sources: { source: StmrSource; text: string }[] = [];
  if ((mine.sevenStar ?? 0) >= 2) sources.push({ source: 'sevenStar', text: STRINGS.unitModel.fusedA7 });
  if (mine.number >= 2) sources.push({ source: 'twoLower', text: STRINGS.unitModel.fusedTwo56 });
  if (mine.number >= 1) {
    sources.push({ source: 'oneLowerAndMoogle', text: STRINGS.unitModel.fusedOne56 });
  }
  sources.push({ source: 'moogles', text: STRINGS.unitModel.fusedSuperTrustMoogles });
  return sources;
}

export function useStmrSource(mine: OwnedUnit, unit: GameUnit, source: StmrSource): void {
  const farmableStmr = mine.farmableStmr ?? 0;
  if (source === 'sevenStar') {
    mine.farmableStmr = farmableStmr - 2;
    mine.sevenStar = (mine.sevenStar ?? 0) - 1;
  } else if (source === 'twoLower') {
    mine.farmableStmr = farmableStmr - 1;
    takeBaseCopies(mine, unit, 2);
    mine.number -= 2;
  } else if (source === 'oneLowerAndMoogle') {
    mine.farmableStmr = farmableStmr - 1;
    takeBaseCopies(mine, unit, 1);
    mine.number -= 1;
  } else {
    mine.farmableStmr = farmableStmr - 1;
  }
}

/** The copies of a unit owned at one rarity (`"1"` … `"7"`, `"NV"` or `"NV+"`). */
export interface RarityCopies {
  rarity: string;
  count: number;
  /** the EX level of the NV / NV+ copies counted (each of them has its own EX level) */
  ex?: number;
}

/** The key of a count: the rarity, and the EX level for the NV copies. */
export const copyKey = (copy: RarityCopies): string => (copy.ex === undefined ? copy.rarity : `${copy.rarity}-EX${copy.ex}`);

/**
 * The base copies by rarity. The breakdown of an import or an edit is kept while it adds up to `number`; a button that changes
 * `number` without it (a fusion) leaves it out of date, and then all the copies count on the lowest rarity of the unit.
 */
function baseCopies(unit: GameUnit, mine: OwnedUnit | undefined): Record<string, number> {
  const kept = mine?.base;
  if (kept && Object.values(kept).reduce((sum, n) => sum + n, 0) === mine.number) return kept;
  return mine?.number ? { [String(unit.min_rarity)]: mine.number } : {};
}

/**
 * The NV copies at each EX level (EX0 to EX3). The breakdown is kept while it adds up to `nv`; else one copy is at the highest
 * EX level (the only one the older data knew) and the others at EX0.
 */
export function exCounts(mine: OwnedUnit | undefined): number[] {
  const nv = mine?.nv ?? 0;
  const kept = mine?.exCopies;
  if (kept && kept.length === 4 && kept.reduce((sum, n) => sum + n, 0) === nv) return kept;
  const counts = [0, 0, 0, 0];
  if (nv > 0) {
    counts[Math.min(3, mine?.exRank ?? 0)] = 1;
    counts[0] += nv - 1;
  }
  return counts;
}

/**
 * The NV+ copies at each EX level: a part of `exCounts`. The breakdown is kept while it adds up to `nvPlus` and fits in
 * those; else (the older data knew only how many are NV+) they are the copies at the highest levels.
 */
export function nvPlusExCounts(mine: OwnedUnit | undefined): number[] {
  const all = exCounts(mine);
  let left = Math.min(mine?.nvPlus ?? 0, mine?.nv ?? 0);
  const kept = mine?.nvPlusEx;
  const fits = kept?.length === 4 && kept.every((n, level) => n <= all[level]);
  if (fits && kept.reduce((sum, n) => sum + n, 0) === left) return kept;
  const counts = [0, 0, 0, 0];
  for (let level = 3; level >= 0; level--) {
    counts[level] = Math.min(all[level], left);
    left -= counts[level];
  }
  return counts;
}

/** Writes the NV copies (all of them, and the NV+ among them, by EX level) and the numbers that follow from them. */
function setNvCopies(mine: OwnedUnit, counts: number[], plus: number[]): void {
  mine.exCopies = counts;
  mine.exRank = counts.reduce((top, n, level) => (n > 0 ? level : top), 0);
  const nvPlus = plus.reduce((sum, n) => sum + n, 0);
  if (nvPlus) {
    mine.nvPlus = nvPlus;
    mine.nvPlusEx = plus;
  } else {
    delete mine.nvPlus;
    delete mine.nvPlusEx;
  }
}

/** One NV copy goes up one EX level: the lowest one that is not at EX3 yet, a plain NV one before an NV+. */
export function raiseEx(mine: OwnedUnit): void {
  const counts = [...exCounts(mine)];
  const from = counts.findIndex((n, level) => level < 3 && n > 0);
  if (from < 0) return;
  const plus = [...nvPlusExCounts(mine)];
  if (counts[from] === plus[from]) {
    plus[from]--;
    plus[from + 1]++;
  }
  counts[from]--;
  counts[from + 1]++;
  setNvCopies(mine, counts, plus);
}

/** The copies of a unit by each rarity it can have, from the base to NV (NV+ only for the units that have it). */
export function copiesByRarity(unit: GameUnit, mine: OwnedUnit | undefined): RarityCopies[] {
  const max = String(unit.max_rarity);
  const list: RarityCopies[] = [];
  if (!isNV(unit)) {
    const base = baseCopies(unit, mine);
    const top = max === 'NV' ? 6 : Math.min(6, Number(max));
    for (let rarity = Number(unit.min_rarity); rarity <= top; rarity++) list.push({ rarity: String(rarity), count: base[rarity] ?? 0 });
    if (max === 'NV' || max === '7') list.push({ rarity: '7', count: mine?.sevenStar ?? 0 });
  }
  if (max === 'NV') {
    const plus = unit.nvPlus ? nvPlusExCounts(mine) : [0, 0, 0, 0];
    exCounts(mine).forEach((count, ex) => list.push({ rarity: 'NV', count: count - plus[ex], ex }));
    if (unit.nvPlus) plus.forEach((count, ex) => list.push({ rarity: 'NV+', count, ex }));
  }
  return list;
}

/**
 * Takes `count` copies off the base ones (the lowest rarity first, or only the ones of `from`), keeping the breakdown in
 * step with `number`.
 */
function takeBaseCopies(mine: OwnedUnit, unit: GameUnit, count: number, from?: string): void {
  const base = { ...baseCopies(unit, mine) };
  for (const rarity of from === undefined ? Object.keys(base).sort() : [from]) {
    const taken = Math.min(base[rarity], count);
    base[rarity] -= taken;
    count -= taken;
  }
  const left = Object.entries(base).filter(([, n]) => n > 0);
  if (left.length) mine.base = Object.fromEntries(left);
  else delete mine.base;
}

/** What the edit dialog holds; empty, invalid or negative numbers count as 0. */
export interface UnitEdit {
  number: number;
  /** the base copies by rarity: its sum is `number` */
  base: Record<string, number>;
  sevenStar: number;
  nv: number;
  /** the NV and NV+ copies at EX0 to EX3: its sum is `nv` */
  ex: number[];
  /** how many of the `ex` copies of each level are NV+ */
  nvPlusEx: number[];
  fragments: number;
  tmrMoogles: string;
}

export const num = (value: string | number): number => {
  const parsed = typeof value === 'number' ? value : parseInt(value, 10);
  return Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
};

/** The values of "TMR Moogles owned" (`50, 100`): null if one of them is not a number. */
export function parseMoogles(text: string): number[] | null {
  const result: number[] = [];
  for (const part of text.split(',')) {
    const value = part.trim();
    if (!text.trim()) return [];
    if (!value || Number.isNaN(Number(value))) return null;
    result.push(Number(value));
  }
  return result;
}

/** The most TMR / STMR a unit can have: one per copy (two per 7* copy) for the TMR, one per awakened copy for the STMR. */
export function maxTrust(unit: GameUnit, mine: Pick<UnitEdit, 'number' | 'sevenStar' | 'nv'>): { tmr: number; stmr: number } {
  return { tmr: Math.max(0, tmrCopies(isNV(unit), mine)), stmr: Math.max(0, awakenedCopies(mine)) };
}

/**
 * Takes out of the inventory the TMR / STMR items of the copies that are gone and had them unlocked, and no others:
 * `before` is what the unit had unlocked before the change, `mine` the unit now (undefined: gone). `byHand` is how the
 * user changed the quantities in the same step (the edit dialog): what was taken out that way is not taken twice. Changes
 * `items` in place.
 */
export function removeLostTrust(
  items: ItemInventory,
  before: ReturnType<typeof unlockedTrust>,
  mine: OwnedUnit | undefined,
  trust: Record<'tmr' | 'stmr', Pick<TrustItem, 'id'> | undefined>,
  byHand: { tmr: number; stmr: number } = { tmr: 0, stmr: 0 },
): void {
  const after = unlockedTrust(mine);
  for (const kind of ['tmr', 'stmr'] as const) {
    const item = trust[kind];
    const lost = before[kind].unlocked + Math.min(0, byHand[kind]) - after[kind].unlocked;
    if (!item || lost <= 0) continue;
    const owned = items[item.id];
    const left = (typeof owned === 'number' ? owned : 0) - lost;
    if (left > 0) items[item.id] = left;
    else delete items[item.id];
    // the enhanced copies are part of the count: none stays beyond it
    const enhanced = items.enchantments?.[item.id];
    if (enhanced && enhanced.length > left) {
      if (left > 0) enhanced.length = left;
      else delete items.enchantments[item.id];
    }
  }
}

/**
 * Gives the EX+3 rewards of a unit with a copy at EX+3 (`ids`: the materia and vision cards whose `vc` lists it): one of
 * each the inventory lacks, never one more (a save import already counts them). Lowering the EX level takes none away.
 * Changes `items` in place; tells whether one was added.
 */
export function addEx3Rewards(items: ItemInventory, mine: OwnedUnit | undefined, ids: readonly string[]): boolean {
  if (!exCounts(mine)[3]) return false;
  const missing = ids.filter((id) => !(typeof items[id] === 'number' && items[id] > 0));
  for (const id of missing) items[id] = 1;
  return missing.length > 0;
}

/**
 * Applies the edit dialog to the unit; the unit is removed from `owned` when nothing is left. The copies added are to farm
 * and the ones removed are taken from those first; `unlocked` is how many more TMR / STMR the user says were farmed.
 */
export function applyEdit(
  owned: OwnedUnits,
  unit: GameUnit,
  edit: UnitEdit,
  moogles: number[],
  unlocked: { tmr: number; stmr: number } = { tmr: 0, stmr: 0 },
): void {
  const mine = (owned[unit.id] ??= { number: 0, farmable: 0, sevenStar: 0, farmableStmr: 0 });
  const before = { tmr: totalCopies(mine), stmr: awakenedCopies(mine) };
  const max = String(unit.max_rarity);
  const nvUnit = isNV(unit);
  mine.number = nvUnit ? 0 : edit.number; // an NV unit has its copies in `nv` only
  if (mine.number) mine.base = edit.base;
  else delete mine.base;
  if (max === 'NV') {
    mine.nv = edit.nv;
    if (edit.nv) setNvCopies(mine, edit.ex, unit.nvPlus ? edit.nvPlusEx : [0, 0, 0, 0]);
    else {
      delete mine.nvPlus;
      delete mine.nvPlusEx;
      delete mine.exCopies;
      delete mine.exRank;
    }
  }
  if (max === '7' || isNVA(unit)) mine.sevenStar = edit.sevenStar;
  const copies = totalCopies(mine);
  mine.farmable = toFarm(mine.farmable + copies - before.tmr - unlocked.tmr, copies);
  if (is7StarOrNV(unit)) {
    const awakened = awakenedCopies(mine);
    mine.farmableStmr = toFarm((mine.farmableStmr ?? 0) + awakened - before.stmr - unlocked.stmr, awakened);
  }
  if (moogles.length > 0) mine.tmrMoogles = moogles;
  else delete mine.tmrMoogles;
  dropIfEmpty(owned, unit.id);
}
