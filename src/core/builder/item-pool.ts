import type { Comparison, Formula, ItemEntry } from './build-types.js';
import type { EnemyStats } from './enemy-stats.js';
import { getValue } from './item-values.js';
import { TreeComparator } from './tree-comparator.js';
import { isBaseStat } from '../constants/base-lists.js';
import { weaponList } from '../constants/item-types.js';

/** Equivalent entries of the pool, tried one after the other. */
export interface ItemGroup {
  id: number;
  equivalents: ItemEntry[];
  currentEquivalent: number;
  available: number;
  betterItems: number;
  /** the groups strictly better than this one: it is tried once they are all used */
  betterGroups: number[];
  active?: boolean;
}

export class ItemPool {
  maxDepth: number;
  involvedStats: string[];
  enemyStats: EnemyStats;
  desirableElements: string[] | null;
  desirableItemIds: string[] | null;
  includeSingleWielding: boolean;
  includeDualWielding: boolean;
  formula: Formula | false | null | undefined;
  keptItems: ItemGroup[];
  groupByIds: Record<number, ItemGroup>;
  /** `uniqueId` of an entry to the id of its group */
  groupByItemIds: Record<number, number>;
  currentGroupId: number;
  currentItemId: number;
  /** never read */
  workingArray: unknown[];
  /** never read */
  currentTopLevelItems: unknown[];
  lesserGroupsById: Record<number, number[]>;
  skillIds: string[];

  constructor(
    maxDepth: number,
    involvedStats: string[],
    enemyStats: EnemyStats,
    desirableElements: string[] | null,
    desirableItemIds: string[] | null,
    skillIds: string[],
    includeSingleWielding: boolean,
    includeDualWielding: boolean,
    formula: Formula | false | null | undefined,
  ) {
    this.maxDepth = maxDepth;
    this.involvedStats = involvedStats;
    this.enemyStats = enemyStats;
    this.desirableElements = desirableElements;
    this.desirableItemIds = desirableItemIds;
    this.includeSingleWielding = includeSingleWielding;
    this.includeDualWielding = includeDualWielding;
    this.formula = formula;
    this.keptItems = [];
    this.groupByIds = {};
    this.groupByItemIds = {};
    this.currentGroupId = 0;
    this.currentItemId = 0;
    this.workingArray = [];
    this.currentTopLevelItems = [];
    this.lesserGroupsById = {};
    this.skillIds = skillIds;
  }

  clone() {
    let clone = new ItemPool(
      this.maxDepth,
      this.involvedStats,
      this.enemyStats,
      this.desirableElements,
      this.desirableItemIds,
      this.skillIds,
      this.includeSingleWielding,
      this.includeDualWielding,
      this.formula,
    );
    clone.addItems(this.getEntries());
    return clone;
  }

  addItems(entries: ItemEntry[]) {
    for (var i = entries.length; i--;) {
      this.addItem(entries[i]);
    }
  }

  addItem(entry: ItemEntry, available = entry.available) {
    this.currentItemId++;
    entry.betterItems = 0;
    entry.currentAvailable = available;
    entry.fixedAvailable = available;
    entry.uniqueId = this.currentItemId;
    var betterGroups: number[] = [];
    var lesserGroups: number[] = [];
    var betterItemCount = 0;

    // Set the priority based on the rarity of the item
    if (entry.owned) {
      if (entry.item.stmrUnit) {
        entry.priority = 3;
      } else if (entry.item.tmr) {
        entry.priority = 2;
      } else {
        entry.priority = 1;
      }
    } else {
      entry.priority = 0;
    }

    for (var i = this.keptItems.length; i--;) {
      var comparison = ItemPool.getComparison(
        this.keptItems[i].equivalents[0],
        entry,
        this.involvedStats,
        this.enemyStats,
        this.desirableElements,
        this.desirableItemIds,
        this.skillIds,
        this.includeSingleWielding,
        this.includeDualWielding,
        undefined,
        this.formula,
      );
      switch (comparison) {
        case 'strictlyWorse':
          betterItemCount += this.keptItems[i].available;
          betterGroups.push(this.keptItems[i].id);
          break;
        case 'equivalent':
          this.keptItems[i].equivalents.push(entry);
          this.keptItems[i].available += available;
          return;
        case 'strictlyBetter':
          this.keptItems[i].betterItems += available;
          if (this.keptItems[i].betterItems >= this.maxDepth) {
            this.keptItems.splice(i, 1);
          } else {
            lesserGroups.push(this.keptItems[i].id);
          }
          break;
        case 'sameLevel':
          break;
      }
    }
    if (betterItemCount < this.maxDepth) {
      this.currentGroupId++;
      var newGroup = {
        id: this.currentGroupId,
        equivalents: [entry],
        currentEquivalent: 0,
        available: available,
        betterItems: betterItemCount,
        betterGroups: betterGroups,
      };
      for (var i = betterGroups.length; i--;) {
        if (!this.lesserGroupsById[betterGroups[i]]) {
          this.lesserGroupsById[betterGroups[i]] = [];
        }
        if (!this.lesserGroupsById[betterGroups[i]].includes(this.currentGroupId)) {
          this.lesserGroupsById[betterGroups[i]].push(this.currentGroupId);
        }
      }
      for (var i = lesserGroups.length; i--;) {
        if (!this.lesserGroupsById[this.currentGroupId]) {
          this.lesserGroupsById[this.currentGroupId] = [];
        }
        if (!this.lesserGroupsById[this.currentGroupId].includes(lesserGroups[i])) {
          this.lesserGroupsById[this.currentGroupId].push(lesserGroups[i]);
        }
        this.groupByIds[lesserGroups[i]].betterGroups.push(this.currentGroupId);
      }
      this.keptItems.push(newGroup);
      this.groupByIds[this.currentGroupId] = newGroup;
      this.groupByItemIds[entry.uniqueId!] = this.currentGroupId;
    }
  }

  prepare() {
    for (var i = this.keptItems.length; i--;) {
      if (this.keptItems[i].equivalents.length > 1) {
        this.keptItems[i].equivalents.sort(ItemPool.equivalentSort);

        var number = 0;
        var numberNeeded = this.maxDepth; // todo take better items into consideration
        for (var j = 0, lenj = this.keptItems[i].equivalents.length; j < lenj; j++) {
          number += this.keptItems[i].equivalents[j].currentAvailable!;
          if (number >= numberNeeded) {
            this.keptItems[i].equivalents = this.keptItems[i].equivalents.slice(0, j + 1);
            this.keptItems[i].available = number;
            break;
          }
        }
      }
      this.keptItems[i].active = this.keptItems[i].betterGroups.length == 0;
    }
  }

  getEntries() {
    var entries: ItemEntry[] = [];
    for (var i = this.keptItems.length; i--;) {
      entries = entries.concat(this.keptItems[i].equivalents);
    }
    return entries;
  }

  take(index: number) {
    var group = this.keptItems[index];
    var item = group.equivalents[group.currentEquivalent].item;
    if (!--group.equivalents[group.currentEquivalent].currentAvailable!) {
      // We used all instance of the current equivalent in this groups
      group.currentEquivalent++;
      if (group.currentEquivalent == group.equivalents.length) {
        // This group is empty, awaken lesser groups
        group.active = false;
        var lesserGroups = this.lesserGroupsById[group.id];
        if (lesserGroups) {
          for (var i = lesserGroups.length; i--;) {
            var betterGroups = this.groupByIds[lesserGroups[i]].betterGroups;
            var allUsed = true;
            for (var j = betterGroups.length; j--;) {
              if (
                this.groupByIds[betterGroups[j]].currentEquivalent !=
                this.groupByIds[betterGroups[j]].equivalents.length
              ) {
                allUsed = false;
                break;
              }
            }
            if (allUsed) {
              // This group have all it's better group already used, so it can become active.
              this.groupByIds[lesserGroups[i]].active = true;
            }
          }
        }
      }
    }
    return item;
  }

  putBack(index: number) {
    var group = this.keptItems[index];
    if (!group.active) {
      // the group was inactive.
      group.currentEquivalent--;
      group.active = true;

      // Deactivate lesser groups
      var lesserGroups = this.lesserGroupsById[group.id];
      if (lesserGroups) {
        for (var i = this.lesserGroupsById[group.id].length; i--;) {
          this.groupByIds[this.lesserGroupsById[group.id][i]].active = false;
        }
      }
    }
    if (
      group.equivalents[group.currentEquivalent].currentAvailable ==
      group.equivalents[group.currentEquivalent].fixedAvailable
    ) {
      // This equivalent is full, go to the previous one
      group.currentEquivalent--;
    }
    group.equivalents[group.currentEquivalent].currentAvailable!++;
  }

  static getComparison(
    entry1: ItemEntry,
    entry2: ItemEntry,
    stats: string[],
    enemyStats: EnemyStats,
    desirableElements: string[] | null,
    desirableItemIds: string[] | null,
    skillIds: string[],
    includeSingleWielding = true,
    includeDualWielding = true,
    simplifiedAilments: Record<string, number> | undefined,
    formula: Formula | false | null | undefined,
  ) {
    var comparisionStatus: Comparison[] = [];
    let ailmentsToSimplify;
    for (var index = stats.length; index--;) {
      let stat = stats[index];
      if (stat == 'physicalKiller') {
        comparisionStatus.push(TreeComparator.compareByKillers(entry1.item, entry2.item, 'physical', enemyStats.races));
      } else if (stat == 'magicalKiller') {
        comparisionStatus.push(TreeComparator.compareByKillers(entry1.item, entry2.item, 'magical', enemyStats.races));
      } else if (stat == 'weaponElement') {
        comparisionStatus.push(TreeComparator.compareByElementCoef(entry1.item, entry2.item));
      } else if (
        stat == 'meanDamageVariance' ||
        stat == 'evade.physical' ||
        stat == 'evade.magical' ||
        stat == 'mpRefresh'
      ) {
        comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, stat));
      } else if (stat == 'lbPerTurn') {
        comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'lbFillRate'));
        comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'lbPerTurn.min'));
      } else if (stat == 'lbDamage') {
        comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'lbDamage'));
      } else if (stat == 'accuracy') {
        comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'accuracy'));
        if (includeSingleWielding) {
          comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'singleWielding.accuracy'));
          comparisionStatus.push(
            TreeComparator.compareByValue(entry1.item, entry2.item, 'singleWieldingOneHanded.accuracy'),
          );
        }
      } else if (stat == 'chainMastery') {
        comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'chainMastery'));
      } else if (stat === 'newDamageFormula' && weaponList.includes(entry1.item.type!)) {
        comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'atk'));
      } else if (
        stat == 'skillEnhancement.jumpDamage' ||
        stat == 'skillEnhancement.allPhysicalAttacks' ||
        stat == 'skillEnhancement.allMagicalAttacks'
      ) {
        if (formula && formula?.formulaName === 'jumpDamage') {
          if (
            getValue(entry1.item, 'skillEnhancement.jumpDamage') ||
            getValue(entry2.item, 'skillEnhancement.jumpDamage')
          ) {
            comparisionStatus.push(
              TreeComparator.compareByValue(entry1.item, entry2.item, 'skillEnhancement.jumpDamage'),
            );
          } else if (
            getValue(entry1.item, 'skillEnhancement.allPhysicalAttacks') ||
            getValue(entry2.item, 'skillEnhancement.allPhysicalAttacks')
          ) {
            comparisionStatus.push(
              TreeComparator.compareByValue(entry1.item, entry2.item, 'skillEnhancement.allPhysicalAttacks'),
            );
          }
        } else {
          if (
            getValue(entry1.item, 'skillEnhancement.allPhysicalAttacks') ||
            getValue(entry2.item, 'skillEnhancement.allPhysicalAttacks')
          ) {
            comparisionStatus.push(
              TreeComparator.compareByValue(entry1.item, entry2.item, 'skillEnhancement.allPhysicalAttacks'),
            );
          } else if (
            getValue(entry1.item, 'skillEnhancement.allMagicalAttacks') ||
            getValue(entry2.item, 'skillEnhancement.allMagicalAttacks')
          ) {
            comparisionStatus.push(
              TreeComparator.compareByValue(entry1.item, entry2.item, 'skillEnhancement.allMagicalAttacks'),
            );
          }
        }
      } else {
        if (!isBaseStat(stat) || getValue(entry1.item, stat) >= 5 || getValue(entry2.item, stat) >= 5) {
          if (!simplifiedAilments) {
            comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, stat));
          }
        }
        if (isBaseStat(stat)) {
          comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'total_' + stat));
          comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'staticStats.' + stat));
          comparisionStatus.push(
            TreeComparator.compareByValue(entry1.item, entry2.item, 'esperStatsBonus.all.' + stat),
          );
          if (includeSingleWielding) {
            comparisionStatus.push(TreeComparator.compareByDoublehand(entry1.item, entry2.item, stat));
          }
          comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'oneWeaponMastery.' + stat));
          if (includeDualWielding) {
            comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'dualWielding.' + stat));
            if (stat == 'atk') {
              comparisionStatus.push(TreeComparator.compareByValue(entry1.item, entry2.item, 'atk%'));
            }
          }
        }
      }
    }
    if (desirableElements && desirableElements.length != 0) {
      comparisionStatus.push(
        TreeComparator.compareByEquipedElementCondition(entry1.item, entry2.item, desirableElements),
      );
    }
    if (desirableItemIds && desirableItemIds.length != 0) {
      comparisionStatus.push(
        TreeComparator.compareByDesirableItemIdsCondition(entry1.item, entry2.item, desirableItemIds),
      );
    }
    if (skillIds.length > 0) {
      skillIds.forEach((skillId: string) =>
        comparisionStatus.push(TreeComparator.compareBySkillEnhancement(entry1.item, entry2.item, skillId)),
      );
    }
    comparisionStatus.push(TreeComparator.compareByNumberOfHandsNeeded(entry1.item, entry2.item));
    if (simplifiedAilments) {
      comparisionStatus.push(TreeComparator.compareByAllAilments(entry1.item, entry2.item, simplifiedAilments));
    }

    return TreeComparator.combineComparison(comparisionStatus);
  }

  static equivalentSort(entry1: ItemEntry, entry2: ItemEntry) {
    return (
      TreeComparator.compareOwnedThenDefense(entry1, entry2) ||
      (entry1.mpValue == entry2.mpValue ? entry2.ownedNumber! - entry1.ownedNumber! : entry2.mpValue! - entry1.mpValue!)
    );
  }
}
