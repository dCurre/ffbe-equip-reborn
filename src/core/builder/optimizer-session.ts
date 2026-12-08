import type { Slot, BuildValue } from './build-types.js';
import { BuildOptimizer } from './build-optimizer.js';
import { UnitBuild } from './unit-build.js';

/** Messages the page sends to an optimizer worker. They are sent as JSON strings, so everything in them is plain data. */
export type OptimizerRequest =
  | { type: 'init'; allItemVersions: any; number: number; itemEnchantments?: any }
  | {
      type: 'setData';
      unit: any;
      fixedItems: any;
      baseValues: any;
      level: number;
      overLevel?: number;
      leaderBoost?: Record<string, number>;
      exAwakeningLevel: number;
      innateElements: string[];
      monsterAttackFormula: any;
      formula: any;
      dataByType: any;
      dataWithCondition: any;
      dualWieldSources?: any /* sent by the page, not used by the optimizer */;
      enemyStats: any;
      useEspers: boolean;
      espers: any;
      alreadyUsedEspers: any;
      goalVariation: string;
      desirableElements: string[];
      server?: string;
    }
  /**
   * `part` of `parts` (default 0 of 1: the whole combinations): see `BuildOptimizer.findSplitSlot`. `valueToBeat`: the
   * best value found so far by any worker (`BuildOptimizer.upperBound` skips the branches below it).
   */
  | { type: 'optimize'; typeCombinations: any[]; part?: number; parts?: number; valueToBeat?: number }
  /** The best value each combination can reach (`BuildOptimizer.optimizeFor` with `bounds`), to start with the best ones. */
  | { type: 'bounds'; typeCombinations: any[] };

/** What a worker answers. */
export type OptimizerResponse =
  | { type: 'buildCounterUpdate'; counter: number }
  | { type: 'betterBuildFound'; build: any; value: any; freeSlots: number }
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
