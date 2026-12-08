import { ESPER_SLOT, ITEM_AND_VISION_CARD_SLOTS, ITEM_SLOTS } from '../slots.js';
import type { UnitBuild } from '../unit-build.js';
import type { DataStorage } from '../data-storage.js';
import { isStackable } from '../item-values.js';
import { adventurerIds } from '../../constants/game-ids.js';
import { trustUnitIds } from '../trust-units.js';

export const DATA_STORAGE_EASILY_OBTAINABLE_ITEMS = [
  'shop',
  'chest',
  'quest',
  'key',
  'colosseum',
  'recipe',
  'recipe-chest',
  'recipe-key',
  'recipe-quest',
  'recipe-shop',
  'recipe-colosseum',
];

export function getAvailableNumbers(storage: DataStorage, item: Record<string, any>) {
  if (storage.itemsToInclude && storage.itemsToInclude.includes(item.id)) {
    var numbers: any = storage.getOwnedNumber(item);
    if (!numbers.available) {
      numbers.available = 1;
      numbers.total = numbers.total + 1;
    }
    return numbers;
  } else if (storage.onlyUseOwnedItems) {
    var numbers: any = storage.getOwnedNumber(item);
    if (!isStackable(item)) {
      numbers.available = Math.min(numbers.available, 1);
    }
    return numbers;
  } else {
    var number: any;
    if (storage.onlyUseShopRecipeItems) {
      if (item.maxNumber || adventurerIds.includes(item.id)) {
        return { total: 0, available: 0, totalOwnedNumber: 0 };
      }
      var shopRecipe: any = false;
      for (var index: any = item.access.length; index--;) {
        var access: any = item.access[index];
        if (access.startsWith('recipe') || access == 'shop') {
          if (access.endsWith('event')) {
            return { total: 0, available: 0, totalOwnedNumber: 0 };
          }
          shopRecipe = true;
          if (!storage.exludeEventEquipment) {
            break;
          }
        }
      }
      if (shopRecipe) {
        return { total: 4, available: 4, totalOwnedNumber: 0 };
      } else {
        return { total: 0, available: 0, totalOwnedNumber: 0 };
      }
    } else {
      // the items that only the Japan version has (`server: 'JP'`)
      if (storage.excludeJapan && item.server === 'JP') {
        return { total: 0, available: 0, totalOwnedNumber: 0 };
      }
      if (
        storage.excludeTMR5 ||
        storage.exludeEventEquipment ||
        storage.excludePremium ||
        storage.excludeSTMR
      ) {
        for (var index: any = item.access.length; index--;) {
          var access: any = item.access[index];
          if (
            (storage.excludeTMR5 &&
              access.startsWith('TMR-5*') &&
              !trustUnitIds(storage.currentBuild.unit).own.includes(item.tmrUnit)) ||
            (storage.excludePremium && access == 'premium') ||
            (storage.excludeSTMR && (access == 'STMR' || access == 'stmrUpgrade'))
          ) {
            return { total: 0, available: 0, totalOwnedNumber: 0 };
          }
        }
        if (storage.exludeEventEquipment && item.access.every((a: string) => a.endsWith('event'))) {
          return { total: 0, available: 0, totalOwnedNumber: 0 };
        }
      }
      if (item.type === 'visionCard' && item.level != storage.defaultVisionCardLevel && item.levels.length != 1) {
        return { total: 0, available: 0, totalOwnedNumber: 0 };
      }
      number = 4;
      if (item.maxNumber) {
        if (storage.alreadyUsedItems[item.id]) {
          number = item.maxNumber - storage.alreadyUsedItems[item.id];
        } else {
          number = item.maxNumber;
        }
      }
      if (!isStackable(item)) {
        if (storage.unstackablePinnedItems.includes(item.id)) {
          number = 0;
        } else {
          number = 1;
        }
      }
    }
    if (!isStackable(item)) {
      number = Math.min(number, 1);
    }
    return { total: number, available: number, totalOwnedNumber: 0 };
  }
}

export function getOwnedNumber(storage: DataStorage, item: Record<string, any>) {
  var totalNumber: any = 0;
  var totalOwnedNumber: any = 0;
  var availableNumber: any = 0;
  if (item.type == 'visionCard') {
    let indexOfDash = item.id.indexOf('-');
    let baseId = item.id.substr(0, indexOfDash);
    let level = item.id.substr(indexOfDash + 1);
    if (storage.itemInventory.visionCardsLevels[baseId]) {
      totalNumber = storage.itemInventory.visionCardsLevels[baseId].filter((l: number | null) => l == level).length;
    } else if (storage.itemInventory[baseId]) {
      totalNumber = storage.itemInventory[baseId];
    }
  } else {
    if (storage.itemInventory[item.id]) {
      totalNumber = storage.itemInventory[item.id];
    }
  }

  totalOwnedNumber = totalNumber;
  if (storage.includeTMROfOwnedUnits) {
    if (item.tmrUnit && storage.ownedUnits[item.tmrUnit]) {
      totalNumber += storage.ownedUnits[item.tmrUnit].farmable;
    }
  }
  if (storage.includeTmrMoogles) {
    if (item.tmrUnit && storage.ownedUnits[item.tmrUnit] && storage.ownedUnits[item.tmrUnit].tmrMoogles) {
      totalNumber += storage.ownedUnits[item.tmrUnit].tmrMoogles.length;
    }
  }
  if (
    storage.includeTrialRewards &&
    totalNumber == 0 &&
    item.access.includes('trial')
  ) {
    totalNumber += 1;
  }
  if (
    storage.includeEasilyObtainableItems &&
    totalNumber == 0 &&
    item.access.some((type: string) => DATA_STORAGE_EASILY_OBTAINABLE_ITEMS.includes(type))
  ) {
    totalNumber += item.maxNumber ? item.maxNumber : 4;
  }
  if (storage.includeChocoboItems && totalNumber == 0 && item.access.includes('chocobo')) {
    totalNumber += item.maxNumber ? item.maxNumber : 4;
  }
  if (storage.includeFarmableStmr && totalNumber === 0 && storage.farmableStmrs[item.id]) {
    totalNumber += 1;
  }

  if (storage.alreadyUsedItems[item.id]) {
    availableNumber = Math.max(0, totalNumber - storage.alreadyUsedItems[item.id]);
    if (!isStackable(item)) {
      if (storage.unstackablePinnedItems.includes(item.id)) {
        availableNumber = 0;
      } else {
        availableNumber = Math.min(1, availableNumber);
      }
    }
  } else {
    availableNumber = totalNumber;
  }
  return { total: totalNumber, available: availableNumber, totalOwnedNumber: totalOwnedNumber };
}

/** What is owned of a vision card (`cardId` without the level) at any level: the copies of every level it is owned at. */
export function getOwnedCardNumber(storage: DataStorage, cardId: string) {
  const inventory = storage.itemInventory;
  // like the inventory page: copies without a level are at level 1
  const levels: (number | null)[] = inventory.visionCardsLevels?.[cardId] ?? (inventory[cardId] ? [1] : []);
  let total = 0;
  let available = 0;
  for (const level of new Set(levels.map((l) => l ?? 1))) {
    const numbers = getOwnedNumber(storage, { id: `${cardId}-${level}`, type: 'visionCard', access: [] });
    total += numbers.total;
    available += numbers.available;
  }
  return { total, available };
}

export function calculateAlreadyUsedItems(storage: DataStorage, builds: UnitBuild[], currentUnitIndex: number) {
  storage.alreadyUsedItems = { enhancements: {} };
  storage.unstackablePinnedItems = [];
  storage.alreadyUsedEspers = [];
  for (var i: any = 0, len = builds.length; i < len; i++) {
    if (i != currentUnitIndex) {
      let unitItems = getUnitItems(builds[i]);

      Object.keys(unitItems).forEach((id) => {
        if (id !== 'enhancements') {
          if (storage.alreadyUsedItems[id]) {
            storage.alreadyUsedItems[id] += unitItems[id];
          } else {
            storage.alreadyUsedItems[id] = unitItems[id];
          }
        }
      });
      Object.keys(unitItems.enhancements).forEach((id) => {
        if (!storage.alreadyUsedItems.enhancements[id]) {
          storage.alreadyUsedItems.enhancements[id] = [];
        }
        storage.alreadyUsedItems.enhancements[id] = storage.alreadyUsedItems.enhancements[id].concat(
          unitItems.enhancements[id],
        );
      });

      if (builds[i].build[ESPER_SLOT]) {
        storage.alreadyUsedEspers.push(builds[i].build[ESPER_SLOT]!.id);
      }
    } else {
      for (const index of ITEM_SLOTS) {
        if (builds[i].fixedItems[index]) {
          var item: any = builds[i].fixedItems[index];
          if (item) {
            if (storage.alreadyUsedItems[item.id]) {
              storage.alreadyUsedItems[item.id]++;
            } else {
              storage.alreadyUsedItems[item.id] = 1;
            }
            if (item.enhancements) {
              if (!storage.alreadyUsedItems.enhancements[item.id]) {
                storage.alreadyUsedItems.enhancements[item.id] = [];
              }
              storage.alreadyUsedItems.enhancements[item.id].push(item.enhancements);
            }
            if (!isStackable(item)) {
              storage.unstackablePinnedItems.push(item.id);
            }
          }
        }
      }
      if (builds[i].fixedItems[ESPER_SLOT]) {
        storage.alreadyUsedEspers.push(builds[i].build[ESPER_SLOT]!.id);
      }
    }
  }
}

function getUnitItems(unitBuild: UnitBuild) {
  let usedItems: any = { enhancements: {} };
  for (const i of ITEM_AND_VISION_CARD_SLOTS) {
    if (unitBuild.build[i]) {
      let item = unitBuild.build[i];
      if (usedItems[item!.id!]) {
        usedItems[item!.id!]++;
      } else {
        usedItems[item!.id!] = 1;
      }
      if (item!.enhancements) {
        if (!usedItems.enhancements[item!.id!]) {
          usedItems.enhancements[item!.id!] = [];
        }
        usedItems.enhancements[item!.id!].push(item!.enhancements);
      }
    }
  }
  if (unitBuild.hasBraveShift()) {
    let build = unitBuild.getBraveshift()!.build;
    let braveShiftUsedItems: Record<string, any> = {};
    let braveShiftUsedItemsEnhancements: Record<string, any> = {};
    for (const i of ITEM_AND_VISION_CARD_SLOTS) {
      if (build[i]) {
        let item = build[i];

        if (braveShiftUsedItems[item!.id!]) {
          braveShiftUsedItems[item!.id!]++;
        } else {
          braveShiftUsedItems[item!.id!] = 1;
        }
        if (item!.enhancements) {
          if (!braveShiftUsedItemsEnhancements[item!.id!]) {
            braveShiftUsedItemsEnhancements[item!.id!] = [];
          }
          braveShiftUsedItemsEnhancements[item!.id!].push(item!.enhancements);
        }
      }
    }
    Object.keys(braveShiftUsedItems).forEach((k) => {
      usedItems[k] = Math.max(usedItems[k] | 0, braveShiftUsedItems[k] | 0);
    });
    Object.keys(braveShiftUsedItemsEnhancements).forEach((k) => {
      if (!usedItems.enhancements[k]) {
        usedItems.enhancements[k] = [];
      }
      let temp = usedItems.enhancements[k].map((e: any) => JSON.stringify(e));
      braveShiftUsedItemsEnhancements[k].forEach((e: any) => {
        let foundIndex = temp.indexOf(JSON.stringify(e));
        if (foundIndex >= 0) {
          temp.splice(foundIndex, 1);
        } else {
          usedItems.enhancements[k].push(e);
        }
      });
    });
  }
  return usedItems;
}
