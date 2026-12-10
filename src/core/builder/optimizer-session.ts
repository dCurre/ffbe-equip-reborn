import type {
  BaseValues,
  BuildItem,
  BuildValue,
  CoreUnit,
  Formula,
  GoalVariance,
  ItemEnchantments,
  ItemEntry,
  Slot,
  TypeCombination,
} from './build-types.js';
import type { EnemyStats } from './enemy-stats.js';
import { BuildOptimizer } from './build-optimizer.js';
import { UnitBuild } from './unit-build.js';

/** Messages the page sends to an optimizer worker. They are sent as JSON strings, so everything in them is plain data. */
export type OptimizerRequest =
  | { type: 'init'; allItemVersions: Record<string, BuildItem[]>; number: number; itemEnchantments?: ItemEnchantments | null }
  | {
      type: 'setData';
      unit: CoreUnit | null;
      fixedItems: Slot[];
      baseValues: BaseValues;
      level: number;
      overLevel?: number;
      leaderBoost?: Record<string, number>;
      exAwakeningLevel: number;
      innateElements: string[];
      monsterAttackFormula: Formula | null;
      formula: Formula | null;
      dataByType: Record<string, ItemEntry[]>;
      dataWithCondition: ItemEntry[];
      dualWieldSources?: unknown /* sent by the page, not used by the optimizer */;
      enemyStats: EnemyStats;
      useEspers: boolean;
      espers: Record<string, BuildItem>;
      alreadyUsedEspers: (string | undefined)[];
      goalVariation: GoalVariance;
      desirableElements: string[];
    }
  /**
   * `part` of `parts` (default 0 of 1: the whole combinations): see `BuildOptimizer.findSplitSlot`. `valueToBeat`: the
   * best value found so far by any worker (`BuildOptimizer.upperBound` skips the branches below it).
   */
  | { type: 'optimize'; typeCombinations: TypeCombination[]; part?: number; parts?: number; valueToBeat?: number }
  /** The best value each combination can reach (`BuildOptimizer.optimizeFor` with `bounds`), to start with the best ones. */
  | { type: 'bounds'; typeCombinations: TypeCombination[] };

/** What a worker answers. */
export type OptimizerResponse =
  | { type: 'buildCounterUpdate'; counter: number }
  | { type: 'betterBuildFound'; build: Slot[]; value: BuildValue; freeSlots: number }
  | { type: 'finished'; number: number }
  | { type: 'bounds'; number: number; bounds: number[] };

/**
 * The conversation of one optimizer worker, without the Worker API (so it can be tested): `init`, then `setData`, then
 * `optimize` (which answers with `betterBuildFound` messages and one `finished`).
 */
export class OptimizerSession {
  private optimizer: BuildOptimizer | null = null;
  private number = 0;
  private post: (response: OptimizerResponse) => void;

  constructor(post: (response: OptimizerResponse) => void) {
    this.post = post;
  }

  handle(message: OptimizerRequest): void {
    switch (message.type) {
      case 'init':
        this.optimizer = new BuildOptimizer(
          message.allItemVersions,
          (counter: number) => this.post({ type: 'buildCounterUpdate', counter }),
          message.itemEnchantments ?? null,
        );
        this.number = message.number;
        break;
      case 'setData': {
        const optimizer = this.initialized();
        const unitBuild = new UnitBuild(message.unit, message.fixedItems, message.baseValues);
        unitBuild.level = message.level;
        unitBuild.overLevel = message.overLevel ?? 0;
        unitBuild.leaderBoost = message.leaderBoost ?? {};
        unitBuild.setExAwakeningLevel(message.exAwakeningLevel);
        unitBuild.innateElements = message.innateElements;
        unitBuild.monsterAttackFormula = message.monsterAttackFormula;
        unitBuild.formula = message.formula;
        optimizer.unitBuild = unitBuild;
        optimizer.dataByType = message.dataByType;
        optimizer.dataWithCondition = message.dataWithCondition;
        optimizer.enemyStats = message.enemyStats;
        optimizer.useEspers = message.useEspers;
        optimizer.espers = message.espers;
        optimizer.alreadyUsedEspers = message.alreadyUsedEspers;
        optimizer.goalVariation = message.goalVariation;
        optimizer.desirableElements = message.desirableElements;
        break;
      }
      case 'optimize':
        this.initialized().optimizeFor(
          message.typeCombinations,
          (build: Slot[], value: BuildValue, freeSlots: number) => {
            this.post({ type: 'betterBuildFound', build, value, freeSlots });
          },
          message.part,
          message.parts,
          message.valueToBeat,
        );
        this.post({ type: 'finished', number: this.number });
        break;
      case 'bounds': {
        const bounds: number[] = [];
        this.initialized().optimizeFor(message.typeCombinations, () => {}, 0, 1, -Infinity, bounds);
        this.post({ type: 'bounds', number: this.number, bounds });
        break;
      }
    }
  }

  private initialized(): BuildOptimizer {
    if (!this.optimizer) {
      throw new Error('The optimizer worker received a message before "init"');
    }
    return this.optimizer;
  }
}
