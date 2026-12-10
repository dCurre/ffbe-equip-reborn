import { ESPER_SLOT, EX_ABILITY_SLOT, VISION_CARD_SLOT } from './slots.js';
import type { ItemStats, BuildItem, Slot, DamageContext, CalculatedStat } from './build-types.js';
import type { UnitBuild } from './unit-build.js';
import { getValue, isTwoHanded, withoutPlaceholders } from './item-values.js';
import { isBaseStat } from '../constants/base-lists.js';
import { percentValues } from '../constants/stat-values.js';
import { shieldList, weaponList } from '../constants/item-types.js';

export const valuesToNotRoundDown = ['lbPerTurn', 'chainMastery', 'evoMag', 'lbDamage'];

/** What an item (or a passive, an esper) brings to one stat, read from its fields. */
interface StatPart {
  /** `getValue(item, stat)`, 0 for the chain mastery of a not stackable skill */
  value: number;
  /** `item[stat%]` is set (truthy), and its value */
  hasPercent: boolean;
  percent: number;
  /** `staticStats[stat]`, 0 when a not stackable skill has it */
  staticValue: number;
  singleWielding: number | undefined;
  oneWeaponMastery: number | undefined;
  singleWieldingOneHanded: number | undefined;
  dualWielding: number | undefined;
  /** each not stackable skill, in `Object.keys` order: its static stat and chain mastery */
  notStackable: { staticStat: number | undefined; chainMastery: number | undefined }[] | null;
}

// The stat calculation runs millions of times on the same items, whose fields never change after they are made (a
// changed item is a new object): each item is read once per stat, the calculation keeps its order of operations.
const statParts = new WeakMap<object, Record<string, StatPart>>();

function statPart(item: BuildItem, stat: string): StatPart {
  let parts = statParts.get(item);
  if (!parts) statParts.set(item, (parts = {}));
  let part = parts[stat];
  if (part) return part;
  const notStackable = item.notStackableSkills
    ? (Object.keys(item.notStackableSkills) as string[]).map((key) => {
        const skill = item.notStackableSkills![key];
        return { staticStat: skill.staticStats?.[stat], chainMastery: skill.chainMastery };
      })
    : null;
  let value = getValue(item, stat);
  if (stat === 'chainMastery' && notStackable?.some((skill) => skill.chainMastery)) value = 0;
  const percentKey = percentValues[stat];
  const hasPercent = !!(item as ItemStats)[percentKey];
  part = {
    value,
    hasPercent,
    percent: hasPercent ? getValue(item, percentKey) : 0,
    staticValue: notStackable?.some((skill) => skill.staticStat) ? 0 : item.staticStats?.[stat] || 0,
    singleWielding: item.singleWielding?.[stat],
    oneWeaponMastery: item.oneWeaponMastery?.[stat],
    singleWieldingOneHanded: item.singleWieldingOneHanded?.[stat],
    dualWielding: item.dualWielding?.[stat],
    notStackable,
  };
  parts[stat] = part;
  return part;
}

export function getStatCalculatedValue(
  context: DamageContext,
  itemAndPassives: Slot[],
  stat: string,
  unitBuild: UnitBuild,
) {
  if (context.savedValues[stat]) {
    return context.savedValues[stat] as CalculatedStat;
  } else {
    var result = calculateStatValue(itemAndPassives, stat, unitBuild, context.berserk);
    context.savedValues[stat] = result;
    return result;
  }
}

export function getEquipmentStatBonus(itemAndPassives: Slot[], stat: string, doCap = true) {
  if (
    (isBaseStat(stat) || stat == 'accuracy') &&
    itemAndPassives[0] &&
    weaponList.includes(itemAndPassives[0].type!)
  ) {
    let normalStack = 0;
    let twoHanded = isTwoHanded(itemAndPassives[0]);
    let dualWield = itemAndPassives[1] && weaponList.includes(itemAndPassives[1].type!);
    let oneWeapon = !itemAndPassives[1] || shieldList.includes(itemAndPassives[1].type!);
    const singleWielding = !itemAndPassives[1];
    for (var index = itemAndPassives.length; index--;) {
      var item = itemAndPassives[index];
      if (item) {
        const part = statPart(item, stat);
        if (part.singleWielding && singleWielding) {
          normalStack += part.singleWielding / 100;
        }
        if (oneWeapon && part.oneWeaponMastery) {
          normalStack += part.oneWeaponMastery / 100;
        }
        if (!twoHanded && part.singleWieldingOneHanded && singleWielding) {
          normalStack += part.singleWieldingOneHanded / 100;
        }
        if (dualWield && part.dualWielding) {
          if (doCap) {
            normalStack = Math.min(normalStack + part.dualWielding / 100, getStatBonusCap('tdw') / 100);
          } else {
            normalStack += part.dualWielding / 100;
          }
        }
      }
    }
    if (doCap) {
      return 1 + Math.min(getStatBonusCap('tdh') / 100, normalStack);
    } else {
      return 1 + normalStack;
    }
  } else {
    return 1;
  }
}

export function getEsperStatBonus(itemAndPassives: Slot[], stat: string, esper: BuildItem) {
  var statsBonus = 100;
  if (isBaseStat(stat)) {
    for (var index = itemAndPassives.length; index--;) {
      var item = itemAndPassives[index];
      if (item && item.esperStatsBonus) {
        if (item.esperStatsBonus.all && item.esperStatsBonus.all[stat]) {
          statsBonus += item.esperStatsBonus.all[stat];
        }
        if (esper && item.esperStatsBonus[esper.id!] && item.esperStatsBonus[esper.id!][stat]) {
          statsBonus += item.esperStatsBonus[esper.id!][stat];
        }
      }
    }
  }
  return Math.min(3, statsBonus / 100);
}

export function calculateStatValue(
  itemAndPassives: Slot[],
  stat: string,
  unitBuild: UnitBuild,
  berserk = 0,
  ignoreBuffs = false,
) {
  itemAndPassives = withoutPlaceholders(itemAndPassives, 2);
  var equipmentStatBonus = getEquipmentStatBonus(itemAndPassives, stat, true);
  var esperStatBonus = 1;
  if (itemAndPassives[ESPER_SLOT]) {
    esperStatBonus = getEsperStatBonus(itemAndPassives, stat, itemAndPassives[ESPER_SLOT]);
  }
  var currentPercentIncrease = { value: 0 };
  var baseValue = 0;
  var buffValue = 0;
  if (isBaseStat(stat)) {
    baseValue = unitBuild.baseValues[stat]!.total!;
    if (itemAndPassives[VISION_CARD_SLOT] && (itemAndPassives[VISION_CARD_SLOT] as ItemStats)[stat]) {
      baseValue += (itemAndPassives[VISION_CARD_SLOT] as ItemStats)[stat]!;
    }
    if (!ignoreBuffs) {
      if (stat === 'hp') {
        buffValue = unitBuild.baseValues[stat]!.buff!;
      } else if (stat === 'atk' && berserk) {
        buffValue = ((unitBuild.baseValues[stat]!.buff! + berserk) * baseValue) / 100;
      } else {
        buffValue = (unitBuild.baseValues[stat]!.buff! * baseValue) / 100;
      }
    }
  } else if (stat == 'lbPerTurn') {
    baseValue = unitBuild.baseValues['lbFillRate']!.total;
    buffValue = (unitBuild.baseValues['lbFillRate']!.buff * baseValue) / 100;
  }

  var calculatedValue = baseValue + buffValue + (baseValue * (unitBuild.leaderBoost[stat] ?? 0)) / 100;

  if (stat == 'accuracy') {
    calculatedValue += (equipmentStatBonus - 1) * 100;
    equipmentStatBonus = 1;
  }

  for (var equipedIndex = itemAndPassives.length; equipedIndex--;) {
    if (itemAndPassives[equipedIndex]) {
      var equipmentStatBonusToApply = 1;
      if (equipedIndex < ESPER_SLOT || equipedIndex === EX_ABILITY_SLOT) {
        equipmentStatBonusToApply = equipmentStatBonus;
      }
      if (equipedIndex == ESPER_SLOT) {
        equipmentStatBonusToApply = esperStatBonus;
      }
      if ('evade.magical' == stat) {
        calculatedValue = Math.max(
          calculatedValue,
          calculateStateValueForIndex(
            itemAndPassives,
            equipedIndex,
            baseValue,
            currentPercentIncrease,
            equipmentStatBonusToApply,
            stat,
            unitBuild,
          ),
        );
      } else if (equipedIndex < 2 && 'atk' == stat) {
        calculatedValue += calculatePercentStateValueForIndex(
          itemAndPassives[equipedIndex]!,
          baseValue,
          currentPercentIncrease,
          stat,
          unitBuild,
        );
        calculatedValue += calculateFlatStateValueForIndex(itemAndPassives, equipedIndex, equipmentStatBonus - 1, stat);
      } else {
        calculatedValue += calculateStateValueForIndex(
          itemAndPassives,
          equipedIndex,
          baseValue,
          currentPercentIncrease,
          equipmentStatBonusToApply,
          stat,
          unitBuild,
        );
      }
    }
  }

  if (stat == 'chainMastery') {
    calculatedValue = calculatedValue / 100 + 4;
    // the build being valued, not the one kept in the unit build (the best found so far in the optimizer)
    const build = itemAndPassives;
    // two weapons: a shield in the left hand is not dual wielding
    if (build[0] && build[1] && weaponList.includes(build[1].type!)) {
      // the passives of the unit carry the flag too (Flaring Aether Rain), as the game shows: 700% with two weapons, 500% with one
      if (hasShiftItemWith(build, 'improvedDW')) {
        calculatedValue = calculatedValue + 2;
      }
      // the passives of the unit count too (Protruding Horns of Ibara), not only the items (a Vision Card)
      if (itemAndPassives.some((item: Slot) => item?.improvedTDW)) {
        calculatedValue = calculatedValue + 2;
      }
    }
  }

  // check if the itemAndPassives have a not stackable skill
  calculatedValue = checkForNotStackableSkills(itemAndPassives, stat, unitBuild, calculatedValue);

  if (stat === 'atk') {
    let realCap = calculatedValue;
    var result: CalculatedStat = { right: 0, left: 0, total: 0, bonusPercent: currentPercentIncrease.value, overcap: realCap };
    var right = calculateFlatStateValueForIndex(itemAndPassives, 0, 1, stat);
    var left = calculateFlatStateValueForIndex(itemAndPassives, 1, 1, stat);
    if (itemAndPassives[1] && weaponList.includes(itemAndPassives[1].type!)) {
      result.right = Math.floor(calculatedValue + right);
      result.left = Math.floor(calculatedValue + left);
      result.total = Math.floor(calculatedValue + right + left);
    } else {
      result.right = Math.floor(calculatedValue + right + left);
      result.left = 0;
      result.total = result.right;
    }
  } else {
    let realCap = calculatedValue;
    if (
      stat === 'lbDamage' ||
      stat === 'jumpDamage' ||
      stat === 'evoMag' ||
      stat === 'evokeDamageBoost.all' ||
      stat.includes('%')
    ) {
      calculatedValue = Math.min(getStatBonusCap(stat), calculatedValue);
      if (stat === 'lbDamage') {
        calculatedValue = calculatedValue + unitBuild.baseValues['lbDamage']!;
      }
    }
    if (!valuesToNotRoundDown.includes(stat)) {
      calculatedValue = Math.floor(calculatedValue);
    }
    var result: CalculatedStat = {
      right: 0,
      left: 0,
      total: calculatedValue,
      bonusPercent: currentPercentIncrease.value,
      overcap: realCap,
    };
    if (itemAndPassives[0] && weaponList.includes(itemAndPassives[0].type!)) {
      result.right = result.total;
    }
    if (itemAndPassives[1] && weaponList.includes(itemAndPassives[1].type!)) {
      result.left = result.total;
    }
  }

  return result;
}

// Whether any of the equipped items has the given flag (improvedDW / improvedTDW)
function hasShiftItemWith(items: Slot[], flag: 'improvedDW' | 'improvedTDW'): boolean {
  return items.some((item) => item?.[flag]);
}

// How many copies of the item are equipped
function countEquipped(itemsAndPassives: Slot[], item: BuildItem): number {
  return itemsAndPassives.filter((other: Slot) => other && other.id == item.id).length;
}

export function checkForNotStackableSkills(
  itemsAndPassives: Slot[],
  stat: string,
  unitBuild: UnitBuild,
  calculatedValue: number,
) {
  // check if the itemAndPassives have a not stackable skill
  for (var equipedIndex = itemsAndPassives.length; equipedIndex--;) {
    if (itemsAndPassives[equipedIndex]) {
      var item = itemsAndPassives[equipedIndex]!;
      // each not stackable skill of the item, read once per stat (`statPart`)
      const notStackable = item.notStackableSkills && statPart(item, stat).notStackable;
      if (notStackable) {
        for (const skillValue of notStackable) {
          var skillStatValue = skillValue.staticStat;
          if (skillStatValue) {
            var count = countEquipped(itemsAndPassives, item);
            // and then add the value to the calculatedValue
            if (count == 1 && stat != 'atk') {
              calculatedValue += skillStatValue;
              // But if more than one of the item is equipped, then only add half of the value
            } else if (count > 1 && stat != 'atk') {
              calculatedValue += skillStatValue / 2;
            } else if (count > 1 && stat == 'atk') {
              calculatedValue -= skillStatValue / 2;
            }

            if (stat == 'atk') {
              if (equipedIndex >= 2) {
                calculatedValue += skillStatValue;
              }
            }
          }

          if (stat === 'chainMastery' && skillValue.chainMastery) {
            var chainMastery = skillValue.chainMastery;
            var count = countEquipped(itemsAndPassives, item);

            // and then add the value to the calculatedValue
            if (count == 1) {
              calculatedValue += chainMastery / 100;
              // But if more than one of the item is equipped, then only add half of the value
            } else if (count > 1) {
              calculatedValue += chainMastery / 100 / 2;
            }
          }
        }
      }
    }
  }

  return calculatedValue;
}

export function calculateStateValueForIndex(
  items: Slot[],
  index: number,
  baseValue: number,
  currentPercentIncrease: { value: number },
  equipmentStatBonus: number,
  stat: string,
  unitBuild?: UnitBuild,
) {
  let item = items[index];
  if (item) {
    if (stat == 'lbPerTurn') {
      var value = 0;
      if (item.lbPerTurn) {
        var lbPerTurn = getValue(item, 'lbPerTurn');
        value += lbPerTurn;
      }
      if (item.lbFillRate) {
        value += (item.lbFillRate * baseValue) / 100;
      }
      return value;
    } else {
      const part = statPart(item, stat);
      // the static value is 0 when a not stackable skill of the item has the stat (`checkForNotStackableSkills` adds it)
      // Vision Card flat stats are added to the base value directly earlier in the calculation
      const value = index === VISION_CARD_SLOT && isBaseStat(stat) ? 0 : part.value;
      if (part.hasPercent) {
        var percentTakenIntoAccount = Math.min(
          part.percent,
          Math.max(getStatBonusCap(stat, unitBuild) - currentPercentIncrease.value, 0),
        );
        currentPercentIncrease.value += part.percent;
        return value * equipmentStatBonus + (percentTakenIntoAccount * baseValue) / 100 + part.staticValue;
      } else {
        return value * equipmentStatBonus + part.staticValue;
      }
    }
  }
  return 0;
}

export function getStatBonusCap(stat: string, unitBuild?: UnitBuild) {
  switch (stat) {
    case 'lbDamage':
      return 300;
    case 'lbPerTurn':
      return 12;
    case 'lbFillRate':
      return 1000;
    case 'tdh':
      return 400;
    case 'tdw':
      return 400;
    case 'jumpDamage':
      return 800;
    case 'evoMag':
      return 300;
    case 'evokeDamageBoost.all':
      return 300;
    case 'chainMastery':
      if (unitBuild) {
        // the cap grows to 8 with improved dual wield, and only with two weapons equipped
        const build = unitBuild.build;
        if (build[0] && build[1] && hasShiftItemWith(build, 'improvedDW')) {
          return 8;
        }
      }
      return 6;
    case 'drawAttacks':
      return 100;
    case 'accuracy':
      return 100;
    case 'evade.physical':
      return 100;
    default:
      // the Builder always shows an NV+ unit awakened with Azure Pearls: 600% of the base stats from its equipment, at any level
      return unitBuild?.unit?.nvPlus && isBaseStat(stat) ? 600 : 400;
  }
}

export function calculateFlatStateValueForIndex(
  items: Slot[],
  index: number,
  equipmentStatBonus: number,
  stat: string,
) {
  if (index === VISION_CARD_SLOT) {
    return 0; // Vision Card flat stats are added to the base value directly earlier in the calculation
  }
  if (items[index] && (items[index] as ItemStats)[stat]) {
    return (items[index] as ItemStats)[stat]! * equipmentStatBonus;
  }
  return 0;
}

export function calculatePercentStateValueForIndex(
  item: BuildItem,
  baseValue: number,
  currentPercentIncrease: { value: number },
  stat: string,
  unitBuild?: UnitBuild,
) {
  let result = 0;
  if (item && (item as ItemStats)[percentValues[stat]]) {
    var itemPercentValue = (item as ItemStats)[percentValues[stat]]!;
    var percentTakenIntoAccount = Math.min(
      itemPercentValue,
      Math.max(getStatBonusCap(stat, unitBuild) - currentPercentIncrease.value, 0),
    );
    currentPercentIncrease.value += itemPercentValue;
    result = (percentTakenIntoAccount * baseValue) / 100;
  }
  if (item && item.staticStats && item.staticStats[stat]) {
    result += item.staticStats[stat];
  }
  return result;
}
