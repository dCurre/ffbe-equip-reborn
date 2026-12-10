import type { BuildItem, ItemStats } from '../build-types.js';
import type { EnemyStats } from '../enemy-stats.js';
import type { DataStorage } from '../data-storage.js';
import { includeAll, matches } from '../../array-utils.js';
import { jsonCopy } from '../../json-copy.js';
import { getElementCoef } from '../damage/damage-helpers.js';
import { getValue } from '../item-values.js';

export function itemCanBeOfUseForGoal(
  storage: DataStorage,
  item: BuildItem,
  enemyStats: EnemyStats,
  elementBuffs: Record<string, number> = {},
) {
  if (storage.currentBuild.formula!.type == 'condition' && storage.currentBuild.formula!.elements && item.element) {
    if (storage.currentBuild.formula!.elements.includes('none')) {
      return false;
    } else if (!includeAll(storage.currentBuild.formula!.elements, item.element)) {
      return false;
    } else {
      return true;
    }
  }

  var stats = storage.currentBuild.involvedStats;

  for (var index = 0, len = stats.length; index < len; index++) {
    if (stats[index] == 'weaponElement') {
      if (
        item.element &&
        (getElementCoef(item.element, enemyStats) < 0 ||
          item.element.map((e: string) => elementBuffs[e] || 0).reduce((acc: number, val: number) => acc + val, 0))
      )
        return true;
    } else if (stats[index] == 'physicalKiller') {
      if (getKillerCoef(item, 'physical', enemyStats) > 0) return true;
    } else if (stats[index] == 'magicalKiller') {
      if (getKillerCoef(item, 'magical', enemyStats) > 0) return true;
    } else if (stats[index] == 'lbPerTurn') {
      if (item.lbPerTurn || item.lbFillRate) return true;
    } else if (stats[index] == 'meanDamageVariance') {
      if (item.meanDamageVariance && item.meanDamageVariance > 1) return true;
    } else if (stats[index] == 'skillEnhancement') {
      if (item.skillEnhancement && Object.values<number>(item.skillEnhancement).some((value) => value > 0)) return true;
    } else if (stats[index] == 'chainMastery') {
      if (item.chainMastery && item.chainMastery > 0) {
        return true;
      }

      if (item.type == 'visionCard') {
        let vcLevels = item.levels;
        vcLevels!.forEach((levelNumber) => {
          if (levelNumber.chainMastery && (levelNumber.chainMastery as number) > 0) {
            return true;
          }
        });
      }
    } else {
      if (getValue(item, stats[index]) > 0) return true;
      if (item[`${stats[index]}%`] && item[`${stats[index]}%`]! > 0) return true;
      if (item.staticStats && item.staticStats[stats[index]]) return true;
      if (item.singleWielding && item.singleWielding[stats[index]]) return true;
      if (item.singleWieldingOneHanded && item.singleWieldingOneHanded[stats[index]]) return true;
      if (item.dualWielding && item.dualWielding[stats[index]]) return true;
      if (item.oneWeaponMastery && item.oneWeaponMastery[stats[index]]) return true;
      if (item.esperStatsBonus && item.esperStatsBonus.all && item.esperStatsBonus.all[stats[index]]) return true;
    }
  }
  if (storage.desirableElements.length != 0) {
    if (item.element && matches(item.element, storage.desirableElements)) return true;
  }
  if (storage.desiredEquipmentType.length != 0) {
    if (item.type && storage.desiredEquipmentType.includes(item.type)) return true;
  }
  if (storage.unitBuild.desirableItemIds.length != 0) {
    if (storage.unitBuild.desirableItemIds.includes(item.id!)) return true;
  }
  if (storage.skillIds.length > 0 && item.skillEnhancement) {
    if (storage.skillIds.some((id: string) => item.skillEnhancement![id])) return true;
  }
}

export function itemWithUnstackableSkillOnlyUsefulInOne(
  storage: DataStorage,
  item: BuildItem,
  enemyStats: EnemyStats,
  elementBuffs: Record<string, number>,
) {
  if (item.notStackableSkills) {
    var itemWithoutUnstackableSkills = jsonCopy(item);
    Object.keys(itemWithoutUnstackableSkills.notStackableSkills!).forEach((id) => {
      let skill = itemWithoutUnstackableSkills.notStackableSkills![id];
      Object.keys(skill).forEach((stat) => {
        storage.removeStat(itemWithoutUnstackableSkills, stat, skill[stat as keyof BuildItem]);
      });
    });
    return storage.itemCanBeOfUseForGoal(itemWithoutUnstackableSkills, enemyStats, elementBuffs);
  }
  return false;
}

export function removeStat(storage: DataStorage, item: BuildItem, stat: string, value: unknown) {
  if (typeof value === 'number') {
    const values = item as ItemStats;
    if (values[stat] == value) {
      delete values[stat];
    } else {
      values[stat]! -= value;
    }
  } else if (stat == 'evade') {
    const evade = value as NonNullable<BuildItem['evade']>;
    if (evade.physical) {
      storage.removeStat(item.evade!, 'physical', evade.physical);
    }
    if (evade.magical) {
      storage.removeStat(item.evade!, 'magical', evade.magical);
    }
    if (!item.evade!.physical && !item.evade!.magical) {
      delete item.evade;
    }
  }
}

function getKillerCoef(item: BuildItem, applicableKillerType: 'physical' | 'magical', enemyStats: EnemyStats) {
  var cumulatedKiller = 0;
  if (enemyStats.races.length > 0 && item.killers) {
    for (var killerIndex = item.killers.length; killerIndex--;) {
      if (
        enemyStats.races.includes(item.killers[killerIndex].name) &&
        item.killers[killerIndex][applicableKillerType]
      ) {
        cumulatedKiller += item.killers[killerIndex][applicableKillerType]!;
      }
    }
  }
  return cumulatedKiller / enemyStats.races.length;
}
