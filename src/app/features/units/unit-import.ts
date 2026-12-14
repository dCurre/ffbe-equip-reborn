import { isNV } from '../../../core/constants/unit-restrictions';
import type { UnitCopyStats } from '../../../core/inventory-data';
import type { OwnedUnit, OwnedUnits } from '../../shared/services/inventory';
import { GameUnit, TrustItem, withVersionForms } from './unit-model';
import { STRINGS } from '../../strings/en';

/** A unit of the file exported from the game (see the "FFBE sync" instructions). */
export interface ImportedUnit {
  id: string;
  level: number;
  tmr: number;
  stmr?: number;
  tmrId?: string;
  exRank?: number;
  favourite?: boolean;
  /** only a full save has these three (see `unitsFromSave`) */
  overLevel?: number;
  lbLevel?: number;
  statPots?: number[];
  enhanced?: Record<string, string>;
}

const STATS = ['hp', 'mp', 'atk', 'def', 'mag', 'spr'];

const inRange = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max;

const isStatBlock = (value: unknown): boolean =>
  typeof value === 'object' &&
  value !== null &&
  STATS.every((stat) => inRange((value as Record<string, unknown>)[stat], 0, 2000));

const isImportedUnit = (unit: Record<string, unknown>): boolean =>
  typeof unit?.['id'] === 'string' &&
  unit['id'].length >= 9 &&
  unit['id'].length <= 10 &&
  inRange(unit['level'], 0, 130) &&
  inRange(unit['tmr'], 0, 1000) &&
  (unit['stmr'] === undefined || inRange(unit['stmr'], 0, 1000)) &&
  (unit['tmrId'] === undefined ||
    (typeof unit['tmrId'] === 'string' && unit['tmrId'].length >= 1 && unit['tmrId'].length <= 10)) &&
  (unit['overLevel'] === undefined || inRange(unit['overLevel'], 0, 10)) &&
  (unit['lbLevel'] === undefined || inRange(unit['lbLevel'], 0, 99)) &&
  (unit['statPots'] === undefined ||
    (Array.isArray(unit['statPots']) && unit['statPots'].length === 6 && unit['statPots'].every((v) => inRange(v, 0, 2000)))) &&
  (unit['enhanced'] === undefined ||
    (typeof unit['enhanced'] === 'object' &&
      unit['enhanced'] !== null &&
      Object.values(unit['enhanced']).every((id) => typeof id === 'string'))) &&
  (unit['pots'] === undefined || isStatBlock(unit['pots'])) &&
  (unit['doors'] === undefined || isStatBlock(unit['doors'])) &&
  (unit['enhancements'] === undefined ||
    (Array.isArray(unit['enhancements']) &&
      unit['enhancements'].length <= 30 &&
      unit['enhancements'].every((e) => typeof e === 'string' && e.length >= 5 && e.length <= 10)));

export const isUnitFile = (data: unknown): data is ImportedUnit[] =>
  Array.isArray(data) && data.length <= 9999 && data.every(isImportedUnit);

export const isConsumablesFile = (data: unknown): data is { itemId: string; itemQty: string }[] =>
  Array.isArray(data) &&
  data.length <= 9999 &&
  data.every(
    (c) =>
      typeof c?.itemId === 'string' &&
      c.itemId.length >= 9 &&
      c.itemId.length <= 10 &&
      typeof c.itemQty === 'string' &&
      c.itemQty.length >= 1 &&
      c.itemQty.length <= 10,
  );

export const consumablesFromFile = (file: { itemId: string; itemQty: string }[]): Record<string, number> =>
  Object.fromEntries(file.map((c) => [c.itemId, parseInt(c.itemQty, 10)]));

const TMR_MOOGLE = '904000103';
const PRISM = '904000115';
/** The NVA ids that do not end with 17, because another unit of the same character has that one: Fina and Delita. */
const OTHER_NVA: Record<string, string> = { '100000367': '100000302', '253000227': '253000205' };

/** What the importer knows about the game data, to turn the game ids into the ids of this site. */
export interface ImportContext {
  releasedUnits: readonly GameUnit[];
  /** every unit by id (to read the rarity of the one imported) */
  units: Readonly<Record<string, GameUnit>>;
  items: readonly Pick<TrustItem, 'id' | 'tmrUnit'>[];
}

export interface ImportResult {
  owned: OwnedUnits;
  /** problems to tell the user: a unit the game exports but the data does not know yet */
  messages: string[];
}

/** What a copy with an id of the game is on the site. */
export interface UnitCopy {
  base: string;
  kind: 'base' | 'sevenStar' | 'nv' | 'nvPlus';
}

/** Reads the ids of the game (each rarity of a unit has its own): undefined for an id the data does not know. */
export function unitIdReader({
  releasedUnits,
  units,
}: Omit<ImportContext, 'items'>): (id: string) => UnitCopy | undefined {
  const ownable = withVersionForms(units);
  const baseBySpecificId: Record<string, string> = {};
  for (const released of releasedUnits) {
    const unit = ownable[released.id] ?? released;
    const idBase = unit.id.substring(0, unit.id.length - 1);
    const min = isNV(unit) ? 7 : Number(unit.min_rarity);
    const max = unit.max_rarity === 'NV' ? 7 : Number(unit.max_rarity);
    for (let rarity = min; rarity <= max; rarity++) baseBySpecificId[idBase + rarity] = unit.id;
  }
  return (id) => {
    let base = baseBySpecificId[id];
    let nva = false;
    let nvPlus = false;
    if (!base) {
      const awakened = baseBySpecificId[id.substring(0, id.length - 2) + '07'];
      if (id.endsWith('17') && ownable[awakened]?.max_rarity === 'NV') {
        base = awakened;
        nva = true;
      } else if (id.endsWith('27') && awakened && isNV(units[awakened])) {
        base = awakened; // the NV+ copy of a unit born NV
        nvPlus = !!ownable[awakened].nvPlus;
      }
      if (ownable[OTHER_NVA[id]]) {
        base = OTHER_NVA[id];
        nva = true;
      }
      if (id === '100000327') {
        base = '100000315'; // the GL Dark Fina NVA does not follow the id standard
        nva = true;
      }
    }
    if (!base) return undefined;
    if (nva || isNV(units[base])) return { base, kind: nvPlus ? 'nvPlus' : 'nv' };
    return { base, kind: id.endsWith('7') ? 'sevenStar' : 'base' };
  };
}

/** What makes a copy stronger, the first that differs decides. */
const strength = ({ level, ex, overLevel, pots, lbLevel, enhanced }: UnitCopyStats): number[] => [
  level,
  ex,
  overLevel ?? 0,
  pots?.reduce((sum, value) => sum + value, 0) ?? 0,
  lbLevel ?? 0,
  Object.keys(enhanced ?? {}).length,
];

function keepBest(mine: OwnedUnit, rarity: string, copy: UnitCopyStats): void {
  const kept = mine.best?.[rarity];
  const before = kept && strength(kept);
  const after = strength(copy);
  const differs = before ? after.findIndex((value, i) => value !== before[i]) : 0;
  if (!before || (differs >= 0 && after[differs] > before[differs])) (mine.best ??= {})[rarity] = copy;
}

/** The unit collection of the file replaces the one of the user. */
export function importUnits(file: ImportedUnit[], context: ImportContext): ImportResult {
  const { items } = context;
  const read = unitIdReader(context);
  const baseByTmrId: Record<string, string> = {};
  for (const item of items) if (item.tmrUnit) baseByTmrId[item.id] = item.tmrUnit;

  const owned: OwnedUnits = {};
  const messages: string[] = [];
  const entry = (id: string) => (owned[id] ??= { number: 0, farmable: 0, sevenStar: 0, farmableStmr: 0 });

  for (const unit of file) {
    if (unit.id === PRISM && unit.tmr < 1000) {
      const base = unit.tmrId && baseByTmrId[unit.tmrId];
      if (base) entry(base).farmable++;
    } else if (unit.id === TMR_MOOGLE) {
      const base = unit.tmrId && baseByTmrId[unit.tmrId];
      if (base) (entry(base).tmrMoogles ??= []).push(unit.tmr / 10);
    } else if (!unit.id.startsWith('9')) {
      const { id } = unit;
      const copy = read(id);
      if (!copy) {
        messages.push(STRINGS.units.unknownUnit(unit.id));
        continue;
      }
      const { base, kind } = copy;
      const mine = entry(base);
      const ex = Math.min(3, Math.max(0, unit.exRank ?? 0)); // the EX level of each awakened copy
      const rarity = kind === 'nvPlus' ? 'NV+' : kind === 'nv' ? 'NV' : kind === 'sevenStar' ? '7' : id.slice(-1);
      keepBest(mine, rarity, {
        level: unit.level,
        ex,
        ...(unit.overLevel !== undefined ? { overLevel: unit.overLevel } : {}),
        ...(unit.lbLevel ? { lbLevel: unit.lbLevel } : {}),
        ...(unit.statPots ? { pots: unit.statPots } : {}),
        ...(unit.enhanced ? { enhanced: unit.enhanced } : {}),
      });
      mine.exRank ??= 0;
      if (unit.favourite === true) mine.favourite = true; // one favourite copy is enough
      if (unit.tmr < 1000) mine.farmable++;
      if (kind === 'nv' || kind === 'nvPlus') {
        mine.nv = (mine.nv ?? 0) + 1;
        if ((unit.stmr ?? 1000) < 1000) mine.farmableStmr!++;
        mine.exCopies ??= [0, 0, 0, 0];
        mine.exCopies[ex]++;
        if (kind === 'nvPlus') {
          mine.nvPlus = (mine.nvPlus ?? 0) + 1;
          mine.nvPlusEx ??= [0, 0, 0, 0];
          mine.nvPlusEx[ex]++;
        }
        mine.exRank = Math.max(mine.exRank, ex);
      } else if (kind === 'sevenStar') {
        mine.sevenStar!++;
        if ((unit.stmr ?? 1000) < 1000) mine.farmableStmr!++;
      } else {
        mine.number++;
        // the breakdown of the base copies
        mine.base ??= {};
        mine.base[rarity] = (mine.base[rarity] ?? 0) + 1;
      }
    }
  }
  return { owned, messages };
}
