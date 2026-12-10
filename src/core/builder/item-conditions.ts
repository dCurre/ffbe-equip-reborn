import type { BuildItem, CoreEsper, ItemEnchantments, ItemStats, Slot } from './build-types.js';
import { applyEnhancements } from './item-combination.js';
import { withoutPlaceholders } from './item-values.js';
import { baseStats, elementList } from '../constants/base-lists.js';
import { percentValues } from '../constants/stat-values.js';
import { typeList, weaponList } from '../constants/item-types.js';

/** Is the unit one of the exclusive units of an item? A [JP] version (`variantOf`) counts as the unit it is a version of. */
export function isExclusiveUnit(ids: readonly string[], unit: { id: string; variantOf?: string }): boolean {
  return ids.includes(unit.id) || (!!unit.variantOf && ids.includes(unit.variantOf));
}

/**
 * Has the unit the roles of an item? One of them is enough; all of them for a version with the bonuses of two roles
 * (`allRoles`: Lord of Light's Helmet for a physical and magical attacker).
 */
export function hasItemRoles(
  item: { exclusiveRoles?: readonly string[]; allRoles?: boolean },
  roles: readonly (string | null)[] = [],
): boolean {
  const has = (role: string) => roles.includes(role);
  return !item.exclusiveRoles || (item.allRoles ? item.exclusiveRoles.every(has) : item.exclusiveRoles.some(has));
}

/** What the exclusive items ask of a unit. */
interface ExclusiveFields {
  id: string;
  variantOf?: string;
  sex?: string;
  roles?: readonly (string | null)[];
  max_rarity?: string;
}

export function isApplicable(item: BuildItem, unit: ExclusiveFields) {
  if (item.exclusiveSex && item.exclusiveSex != unit.sex) {
    return false;
  }
  if (!hasItemRoles(item, unit.roles)) {
    return false;
  }
  if (item.exclusiveUnits && !isExclusiveUnit(item.exclusiveUnits, unit)) {
    return false;
  }
  if (item.max7StarUnit && unit.max_rarity === 'NV') {
    return false;
  }
  return true;
}

export const elementSet = new Set(elementList);

export const typeSet = new Set(typeList);

export function areConditionOK(item: BuildItem, equiped: Slot[], level = 0, exLevel?: number) {
  equiped = withoutPlaceholders(equiped);
  if (level && item.levelCondition && item.levelCondition > level) {
    return false;
  }

  if (exLevel! > -1 && item.exLevelCondition) {
    if (item.exLevelCondition > exLevel!) {
      return false;
    }
  }
  if (item.equipedConditions) {
    if (!item.equipedAll && item.equipedConditions.every((condition) => weaponList.includes(condition as string))) {
      if (
        (equiped[0] && item.equipedConditions.includes(equiped[0].type!)) ||
        (equiped[1] && item.equipedConditions.includes(equiped[1].type!))
      ) {
        return true;
      }
      return false;
    } else {
      // Otherweise loop through the item.equippedConditions and see if any of them are met usng the isEquipedConditionOK function
      for (var conditionIndex = item.equipedConditions.length; conditionIndex--;) {
        if (!isEquipedConditionOK(equiped, item.equipedConditions[conditionIndex])) {
          return false;
        }
      }
    }
  }
  return true;
}

export function isEquipedConditionOK(equiped: Slot[], condition: string | string[]): boolean {
  if (Array.isArray(condition)) {
    return condition.some((c) => isEquipedConditionOK(equiped, c));
  } else {
    switch (true) {
      case elementSet.has(condition):
        return !!(
          (equiped[0] && equiped[0].element && equiped[0].element.includes(condition)) ||
          (equiped[1] && equiped[1].element && equiped[1].element.includes(condition))
        );
      case typeSet.has(condition):
        return equiped.some((equipment: Slot, index: number) => {
          if (equipment && equipment.type === condition) {
            return true;
          }
        });
      case condition === 'unarmed':
        return !equiped[0] && !equiped[1];
      default:
        return equiped.some((equipment: Slot, index: number) => {
          if (equipment && equipment.id) {
            if (equipment.id.toString().includes('-')) {
              let cardLevelId = equipment.id.split('-');
              return cardLevelId[0] === condition;
            } else {
              return equipment.id === condition;
            }
          }
        });
    }
  }
}

function conditionsNotMetItem(item: BuildItem): BuildItem {
  var result: BuildItem = {
    id: item.id,
    name: item.name,
    jpname: item.jpname,
    icon: item.icon,
    type: item.type,
    access: ['Conditions not met'],
    enhancements: item.enhancements,
  };
  if (item.special && item.special.includes('notStackable')) {
    result.special = ['notStackable'];
  }
  return result;
}

function countVersionConditions(item: BuildItem): number {
  let count = item.equipedConditions ? item.equipedConditions.length : 0;
  if (item.exclusiveUnits) count++;
  if (item.exclusiveSex) count++;
  if (item.exclusiveRoles) count += item.allRoles ? item.exclusiveRoles.length : 1;
  return count;
}

export function findBestItemVersion(
  build: Slot[],
  item: BuildItem,
  itemWithVariation: Record<string, BuildItem[]>,
  unit: ExclusiveFields,
  itemEnchantments?: ItemEnchantments | null,
) {
  var itemVersions = itemWithVariation[item.id!];
  if (!itemVersions) {
    if (isApplicable(item, unit) && (!item.equipedConditions || areConditionOK(item, build))) {
      return item;
    } else {
      return conditionsNotMetItem(item);
    }
  } else {
    itemVersions.sort(function (item1: BuildItem, item2: BuildItem) {
      var conditionNumber1 = countVersionConditions(item1);
      var conditionNumber2 = countVersionConditions(item2);
      let result = conditionNumber2 - conditionNumber1;
      if (result != 0) {
        return result;
      } else {
        return Object.keys(item2).length - Object.keys(item1).length;
      }
    });
    for (var index in itemVersions) {
      if (isApplicable(itemVersions[index], unit) && areConditionOK(itemVersions[index], build)) {
        if (item.enhancements) {
          return applyEnhancements(itemVersions[index], item.enhancements, itemEnchantments);
        } else {
          return itemVersions[index];
        }
      }
    }
    var item = itemVersions[0];
    return conditionsNotMetItem(item);
  }
}

export function getEsperItem(esper: CoreEsper): BuildItem {
  var item: BuildItem = {};
  item.name = esper.name;
  item.id = esper.name;
  item.type = 'esper';
  item.hp = Math.floor(esper.hp / 100);
  item.mp = Math.floor(esper.mp / 100);
  item.atk = Math.floor(esper.atk / 100);
  item.def = Math.floor(esper.def / 100);
  item.mag = Math.floor(esper.mag / 100);
  item.spr = Math.floor(esper.spr / 100);
  item.access = ['story'];
  item.maxLevel = esper.maxLevel;
  if (esper.killers) {
    item.killers = esper.killers;
  }
  if (esper.limitKillers) {
    item.limitKillers = esper.limitKillers;
  }
  if (esper.resist) {
    item.resist = esper.resist;
  }
  if (esper.esperStatsBonus) {
    item.esperStatsBonus = esper.esperStatsBonus;
  }
  if (esper.level) {
    item.level = esper.level;
  }
  if (esper.rarity) {
    item.rarity = esper.rarity;
  }
  if (esper.lbPerTurn) {
    item.lbPerTurn = esper.lbPerTurn;
  }
  if (esper.lbFillRate) {
    item.lbFillRate = esper.lbFillRate;
  }
  if (esper.lbDamage) {
    item.lbDamage = esper.lbDamage;
  }
  if (esper.evade) {
    item.evade = esper.evade;
  }
  if (esper.buildLink) {
    // the Esper saved by the old site has its link to `espers.html`, a page that does not exist anymore
    item.buildLink = esper.buildLink.replace(/^espers\.html/, 'espers');
  }
  if (esper.conditional) {
    item.conditional = esper.conditional;
  }
  if (esper.jumpDamage) {
    item.jumpDamage = esper.jumpDamage;
  }
  for (var i = baseStats.length; i--;) {
    if (esper[percentValues[baseStats[i]]]) {
      (item as ItemStats)[percentValues[baseStats[i]]] = esper[percentValues[baseStats[i]]];
    }
  }
  if (esper.skills?.length) {
    item.skills = esper.skills;
  }
  item.originalEsper = esper;
  return item;
}
