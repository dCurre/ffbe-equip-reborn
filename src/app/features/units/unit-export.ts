import type { OwnedUnit, OwnedUnits } from '../../shared/services/inventory';
import { GameUnit, sortByRarity, unlockedTrust } from './unit-model';
import { STRINGS } from '../../strings/en';

/** A unit of a shared collection: what the owner owned, and how many TMR / STMR were farmed. */
export interface LinkedUnit extends OwnedUnit {
  farmed?: number;
  farmedStmr?: number;
}

const CSV_HEADER =
  'Unit Id; Unit Name;Min Rarity;Max Rarity;Number Owned (not 7*); 7* Number owned;Number of TMR unlocked;Number of STMR unlocked;Number of TMR still farmable;Number of STMR still obtainable\n';

/** The owned units as CSV, the highest rarity first. */
export function collectionCsv(units: readonly GameUnit[], owned: OwnedUnits): string {
  let csv = CSV_HEADER;
  for (const unit of sortByRarity(units)) {
    const mine = owned[unit.id];
    if (!mine) continue;
    const { tmr, stmr } = unlockedTrust(mine);
    csv +=
      `"${unit.id}";"${unit.name}";${unit.min_rarity};${unit.max_rarity};${mine.number};${mine.sevenStar ?? 0};` +
      `${tmr.unlocked};${stmr.unlocked};${mine.farmable};${mine.farmableStmr ?? 0}\n`;
  }
  return csv;
}

/** The names of the owned units, one block for each base rarity. */
export function collectionText(units: readonly GameUnit[], owned: OwnedUnits): string {
  const byBase = [...units].sort((a, b) =>
    a.min_rarity === b.min_rarity ? a.name.localeCompare(b.name) : Number(b.min_rarity) - Number(a.min_rarity),
  );
  const sections = new Map<string, string[]>();
  for (const unit of byBase) {
    const mine = owned[unit.id];
    if (!mine) continue;
    const names = sections.get(unit.min_rarity) ?? [];
    names.push(unit.name + (mine.number > 1 ? ` x${mine.number}` : ''));
    sections.set(unit.min_rarity, names);
  }
  return [...sections]
    .map(([rarity, names]) => STRINGS.units.baseRarityList(rarity, names.join(', ')))
    .join('\n\n');
}

/** What a shared link keeps of the collection: the copies and the TMR / STMR unlocked, nothing still to farm. */
export function sharedCollection(units: readonly GameUnit[], owned: OwnedUnits): Record<string, LinkedUnit> {
  const shared: Record<string, LinkedUnit> = {};
  for (const unit of units) {
    const mine = owned[unit.id];
    if (!mine) continue;
    const { tmr, stmr } = unlockedTrust(mine);
    const copy: LinkedUnit = { number: mine.number, farmable: 0, farmed: tmr.unlocked };
    if (mine.sevenStar) {
      copy.sevenStar = mine.sevenStar;
      copy.farmedStmr = stmr.unlocked;
    }
    if (mine.nv) {
      copy.nv = mine.nv;
      if (mine.exRank) copy.exRank = mine.exRank;
      // the grade and the EX level of each copy
      if (mine.exCopies) copy.exCopies = mine.exCopies;
      if (mine.nvPlus) copy.nvPlus = mine.nvPlus;
      if (mine.nvPlusEx) copy.nvPlusEx = mine.nvPlusEx;
      copy.farmedStmr = stmr.unlocked;
    }
    shared[unit.id] = copy;
  }
  return shared;
}
