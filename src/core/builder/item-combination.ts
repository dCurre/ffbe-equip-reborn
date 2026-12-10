import type { ItemStats, BuildItem, ItemEnchantments, StatValues } from './build-types.js';
import { baseStats } from '../constants/base-lists.js';
import { jsonCopy } from '../json-copy.js';
import { itemEnhancementAbilities } from '../constants/item-enhancement-abilities.js';

export const simpleAddCombineProperties = [
  'hp',
  'hp%',
  'mp',
  'mp%',
  'atk',
  'atk%',
  'def',
  'def%',
  'mag',
  'mag%',
  'spr',
  'spr%',
  'evoMag',
  'accuracy',
  'jumpDamage',
  'lbFillRate',
  'mpRefresh',
  'lbDamage',
];

export function combineTwoItems(item1: BuildItem, item2: BuildItem) {
  var sum = jsonCopy(item1);
  for (var index = simpleAddCombineProperties.length; index--;) {
    var stat = simpleAddCombineProperties[index];
    if ((item2 as ItemStats)[stat]) {
      addToStat(sum, stat, (item2 as ItemStats)[stat]!);
    }
  }
  if (item2.evade) {
    addEvade(sum, item2.evade);
  }
  if (item2.singleWielding) {
    addEqStatBonus(sum, 'singleWielding', item2.singleWielding);
  }
  if (item2.singleWieldingOneHanded) {
    addEqStatBonus(sum, 'singleWieldingOneHanded', item2.singleWieldingOneHanded);
  }
  if (item2.dualWielding) {
    addEqStatBonus(sum, 'dualWielding', item2.dualWielding);
  }
  if (item2.oneWeaponMastery) {
    addEqStatBonus(sum, 'oneWeaponMastery', item2.oneWeaponMastery);
  }
  if (item2.resist) {
    addResist(sum, item2.resist);
  }
  if (item2.lbPerTurn) {
    addLbPerTurn(sum, item2.lbPerTurn);
  }
  if (item2.killers) {
    for (let index = item2.killers.length; index--;) {
      addKiller(sum, item2.killers[index].name, item2.killers[index].physical, item2.killers[index].magical);
    }
  }
  if (item2.staticStats) {
    if (!sum.staticStats) sum.staticStats = {};
    baseStats.forEach((stat) => {
      if (item2.staticStats![stat]) {
        addToStat(sum.staticStats!, stat, item2.staticStats![stat]);
      }
    });
  }
  if (item2.evokeDamageBoost) {
    if (!sum.evokeDamageBoost) {
      sum.evokeDamageBoost = {};
    }
    Object.keys(item2.evokeDamageBoost).forEach((esperName) => {
      addToStat(sum.evokeDamageBoost!, esperName, item2.evokeDamageBoost![esperName]);
    });
  }
  if (item2.special) {
    if (!sum.special) {
      sum.special = [];
    }
    sum.special = sum.special.concat(item2.special);
  }
  return sum;
}

/** Adds to a number field of an item, an Esper or a group of stats (`staticStats`, `dualWielding`...). */
export function addToStat(skill: object, stat: string, value: number) {
  const values = skill as ItemStats;
  if (!values[stat]) {
    values[stat] = value;
  } else {
    values[stat] += value;
  }
}

export function addKiller(skill: BuildItem, race: string, physicalPercent: number | undefined, magicalPercent: number | undefined) {
  if (!skill.killers) {
    skill.killers = [];
  }
  var killerData;
  for (var index in skill.killers) {
    if (skill.killers[index].name == race) {
      killerData = skill.killers[index];
      break;
    }
  }

  if (!killerData) {
    killerData = { name: race };
    skill.killers.push(killerData);
  }
  if (physicalPercent != 0) {
    if (killerData.physical) {
      killerData.physical += physicalPercent!;
    } else {
      killerData.physical = physicalPercent;
    }
  }
  if (magicalPercent != 0) {
    if (killerData.magical) {
      killerData.magical += magicalPercent!;
    } else {
      killerData.magical = magicalPercent;
    }
  }
}

export function addResist(item: BuildItem, values: NonNullable<BuildItem['resist']>) {
  if (!item.resist) {
    item.resist = [];
  }
  for (var index = values.length; index--;) {
    item.resist.push(values[index]);
  }
}

export function addEvade(item: BuildItem, evade: NonNullable<BuildItem['evade']>) {
  if (!item.evade) {
    item.evade = {};
  }
  if (evade.physical) {
    if (item.evade.physical) {
      item.evade.physical = item.evade.physical + evade.physical;
    } else {
      item.evade.physical = evade.physical;
    }
  }
  if (evade.magical) {
    if (item.evade.magical) {
      item.evade.magical = item.evade.magical + evade.magical;
    } else {
      item.evade.magical = evade.magical;
    }
  }
}

export function addEqStatBonus(
  item: BuildItem,
  doubleHandType: 'singleWielding' | 'singleWieldingOneHanded' | 'dualWielding' | 'oneWeaponMastery',
  values: StatValues,
) {
  if (!item[doubleHandType]) {
    item[doubleHandType] = {};
  }
  var stats = Object.keys(values);
  for (var index = stats.length; index--;) {
    var stat = stats[index];
    addToStat(item[doubleHandType]!, stat, values[stat]);
  }
}

export function addLbPerTurn(item: BuildItem, lbPerTurn: NonNullable<BuildItem['lbPerTurn']>) {
  if (!item.lbPerTurn) {
    item.lbPerTurn = { min: 0, max: 0 };
  }
  item.lbPerTurn.min += lbPerTurn.min;
  item.lbPerTurn.max += lbPerTurn.max;
}

export function applyEnhancements(
  item: BuildItem,
  enhancements: (string | number)[] | undefined,
  itemEnchantments: ItemEnchantments | null | undefined,
): BuildItem {
  if (enhancements) {
    var result = jsonCopy(item);
    result.enhancements = enhancements.slice();
    for (var i = enhancements.length; i--;) {
      var enhancement = enhancements[i];
      var enhancementValue: BuildItem | undefined;
      // if enhancement is a number, look it up in the itemEnchantments
      if (typeof enhancement === 'number') {
        if (itemEnchantments![enhancement]) {
          enhancementValue = itemEnchantments![enhancement].enchant;
        }
      } else if (enhancement === 'special_1') {
        enhancementValue = (itemEnhancementAbilities.special_1 as Record<string, BuildItem>)[item.id!];
      } else {
        enhancementValue = (itemEnhancementAbilities as Record<string, BuildItem>)[enhancement];
      }
      if (enhancementValue) {
        result = combineTwoItems(result, enhancementValue);
      }
    }
    result.originalItem = item;
    return result;
  } else {
    return item;
  }
}
