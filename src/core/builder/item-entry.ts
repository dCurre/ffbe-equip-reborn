import type { BuildItem, ItemEntry, ItemStats } from './build-types.js';
import type { ItemInventory, OwnedUnits } from '../inventory-data.js';
import { baseStats } from '../constants/base-lists.js';

export function computeFarmableStmr(
  data: readonly BuildItem[],
  ownedUnits: OwnedUnits | null,
  itemInventory: ItemInventory | null,
) {
  let result: Record<string, ItemEntry> = {};
  if (ownedUnits) {
    const stmrs = data
      .filter((item) => {
        return (
          item.stmrUnit &&
          ownedUnits[item.stmrUnit] &&
          (ownedUnits[item.stmrUnit].farmableStmr! > 0 || ownedUnits[item.stmrUnit].number >= 2)
        );
      })
      .map((item) => getItemEntry(item.originalItem || item, (itemInventory?.[item.id!] as number | undefined) || 0));
    stmrs.forEach((stmr) => {
      const owned = ownedUnits[stmr.item.stmrUnit!];
      const access = (stmr.stmrAccess = {
        base: '',
        sevenStar: 0,
        sixStar: 0,
        stmrMoogle: 100,
      });
      if (owned.farmableStmr) {
        access.base = 'sevenStar';
      } else {
        access.base = 'sixStar';
      }
      if (owned.farmableStmr! > 1) {
        access.sevenStar = 1;
        access.stmrMoogle = 0;
      } else {
        let sixStarNumber = access.base == 'sixStar' ? owned.number - 2 : owned.number;
        if (sixStarNumber >= 2) {
          access.sixStar = 2;
          access.stmrMoogle = 0;
        } else if (sixStarNumber == 1) {
          access.sixStar = 1;
          access.stmrMoogle = 50;
        }
      }
    });
    stmrs.forEach((stmr) => (result[stmr.item.id!] = stmr));
  }
  return result;
}

let itemEntryId = 0;

export function getItemEntry(item: BuildItem, number: number, enhanced = false, enhancementPos = 0): ItemEntry {
  let itemEntry: ItemEntry = {
    item: item,
    name: item.name,
    defenseValue: 0,
    mpValue: 0,
    available: number,
    owned: number > 0,
    ownedNumber: number,
    id: itemEntryId++ + '',
    enhanced: enhanced,
    enhancementPos: enhancementPos,
  };
  for (var index = 0, len = baseStats.length; index < len; index++) {
    (item as ItemStats)['total_' + baseStats[index]] = (item as ItemStats)[baseStats[index] + '%'] || 0;
  }
  return itemEntry;
}

export function getPlaceHolder(type: string) {
  return { name: 'Any ' + type, type: type, placeHolder: true };
}
