import type { BuildItem, Comparison, TreeNode } from './build-types.js';
import type { EnemyStats } from './enemy-stats.js';
import { TreeComparator } from './tree-comparator.js';
import { isBaseStat } from '../constants/base-lists.js';
import { percentValues } from '../constants/stat-values.js';

export class EsperTreeComparator {
  static sort(
    espers: Record<string, BuildItem>,
    alreadyUsedEspers: (string | undefined)[],
    involvedStats: string[],
    enemyStats: EnemyStats,
  ) {
    var keptEsperRoot = { parent: null, children: [], root: true };
    for (var index in espers) {
      if (!alreadyUsedEspers.includes(espers[index].id!)) {
        var newTreeEsper = { esper: espers[index], parent: null, children: [], equivalents: [] };
        TreeComparator.insertItemIntoTree(
          keptEsperRoot,
          newTreeEsper,
          involvedStats,
          enemyStats,
          null,
          null,
          1,
          EsperTreeComparator.getComparison,
          EsperTreeComparator.getDepth,
        );
      }
    }
    return keptEsperRoot;
  }

  static getComparison(treeNode1: TreeNode, treeNode2: TreeNode, stats: string[], enemyStats: EnemyStats) {
    if (treeNode1.root) {
      return 'strictlyWorse';
    }
    var comparisionStatus: Comparison[] = [];
    for (var index = stats.length; index--;) {
      if (isBaseStat(stats[index])) {
        var coef1 = 1;
        var coef2 = 1;
        if (treeNode1.esper!.esperStatsBonus && treeNode1.esper!.esperStatsBonus.all[stats[index]]) {
          coef1 += treeNode1.esper!.esperStatsBonus.all[stats[index]] / 100;
        }
        if (treeNode2.esper!.esperStatsBonus && treeNode2.esper!.esperStatsBonus.all[stats[index]]) {
          coef2 += treeNode2.esper!.esperStatsBonus.all[stats[index]] / 100;
        }
        comparisionStatus.push(
          TreeComparator.compareByValue(treeNode1.esper!, treeNode2.esper!, stats[index], coef1, coef2),
        );
        comparisionStatus.push(
          TreeComparator.compareByValue(treeNode1.esper!, treeNode2.esper!, percentValues[stats[index]]),
        );
      } else if (stats[index] == 'physicalKiller') {
        comparisionStatus.push(
          TreeComparator.compareByKillers(treeNode1.esper!, treeNode2.esper!, 'physical', enemyStats.races),
        );
      } else if (stats[index] == 'magicalKiller') {
        comparisionStatus.push(
          TreeComparator.compareByKillers(treeNode1.esper!, treeNode2.esper!, 'magical', enemyStats.races),
        );
      } else if (stats[index].startsWith('resist')) {
        comparisionStatus.push(TreeComparator.compareByValue(treeNode1.esper!, treeNode2.esper!, stats[index]));
      } else if (stats[index] == 'lbPerTurn') {
        comparisionStatus.push(TreeComparator.compareByValue(treeNode1.esper!, treeNode2.esper!, 'lbPerTurn.min'));
        comparisionStatus.push(TreeComparator.compareByValue(treeNode1.esper!, treeNode2.esper!, 'lbFillRate'));
      } else if (stats[index] == 'lbDamage') {
        comparisionStatus.push(TreeComparator.compareByValue(treeNode1.esper!, treeNode2.esper!, 'lbDamage'));
      } else if (stats[index] == 'evade.physical' || stats[index] == 'evade.magical') {
        comparisionStatus.push(TreeComparator.compareByValue(treeNode1.esper!, treeNode2.esper!, stats[index]));
      }
    }
    return TreeComparator.combineComparison(comparisionStatus);
  }

  static getDepth(treeItem: TreeNode, currentDepth: number) {
    return currentDepth + 1;
  }
}
