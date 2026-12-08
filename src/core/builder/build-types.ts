import type { EnemyStats } from './enemy-stats.js';
/* eslint-disable @typescript-eslint/no-explicit-any -- the game data is open: only what the engine reads is typed */

/** An entry of a build: an item, an esper, a vision card, a skill of the unit or the placeholder of a closed slot. */
export interface BuildItem {
  id?: string;
  name?: string;
  type?: string;
  special?: string[];
  allowUseOf?: string | string[];
  partialDualWield?: string[];
  levelCondition?: number;
  /** types, elements and item ids; a list of ids stands for any one of them */
  equipedConditions?: (string | string[])[];
  placeHolder?: boolean;
  /** a materia that goes only in the EX ability slot of NV+ units */
  exAbility?: boolean;
  [field: string]: any;
}

export type StatValues = Record<string, number>;

/** What the engine reads of a unit. */
export interface CoreUnit {
  id: string;
  equip: string[];
  skills: BuildItem[];
  /** `plus`: the minimum and maximum stats of the NV+ form (`nvPlus` units, shown awakened) */
  stats: { maxStats: StatValues; minStats?: StatValues; pots: StatValues; plus?: { maxStats: StatValues; minStats: StatValues } };
  /** the stats each EX awakening level adds */
  exAwakening?: StatValues[];
  [field: string]: any;
}

/** A slot of a build: empty or taken. */
export type Slot = BuildItem | null;

/** The inputs of one stat of the unit. */
export interface StatInput {
  base?: number;
  pots?: number;
  total?: number;
  buff?: number;
}

/** What the player sets on the unit. The stats are there once the form has a unit. */
export interface BaseValues {
  hp?: StatInput;
  mp?: StatInput;
  atk?: StatInput;
  def?: StatInput;
  mag?: StatInput;
  spr?: StatInput;
  mitigation?: { physical: number; magical: number; global: number };
  lbFillRate?: { total: number; buff: number };
  drawAttacks?: number;
  lbDamage?: number;
  currentStack?: number;
  killerBuffs?: { name: string; physical?: number; magical?: number }[];
  elementBuffs?: Record<string, number>;
  [field: string]: any;
}

/** A node of the formula of a goal: its `type` says which of the other fields it has. */
export interface Formula {
  type: string;
  name?: string;
  value?: any;
  value1?: Formula;
  value2?: Formula;
  condition?: Formula;
  formula?: Formula;
  skills?: Formula[];
  lb?: boolean;
  formulaName?: string;
  [field: string]: any;
}

/** The value of the goal for a build, for each damage variation. */
export type GoalValues = Record<'min' | 'avg' | 'max', number>;

/** 0 on an emptied build. */
export type BuildValue = 0 | GoalValues;

/** The goal can be read for the lowest, the mean or the highest damage. */
export type GoalVariance = keyof GoalValues;

/** What a calculation of a formula remembers from one part to the next. */
export interface DamageContext {
  /** the berserk of the unit, in percent */
  berserk?: number;
  alreadyCalculatedValues: Record<string, any>;
  remainingLeftHandAttacks: Formula[];
  treatingLeftHandAttacks?: boolean;
  skillEnhancement: Record<string, number>;
  imbues: string[];
  savedValues: Record<string, any>;
  stack: { currentStack: number; lastStackingSkillId: string | null | undefined };
  killerBuff: Partial<Record<string, Record<string, number>>>;
  damageMultiplier: { min: number; avg: number; max: number };
  multicast?: boolean;
  currentSkill?: string | null;
  isLb?: boolean;
}

/** An item with the number of copies that a build can use. The item pool adds its own counters. */
export interface ItemEntry {
  item: BuildItem;
  available: number;
  owned?: boolean;
  [field: string]: any;
}

/** The types of the slots 0 to 10 of a build to try, with the items that are in them (the EX ability slot is tried apart, `BuildOptimizer.exAbilitiesToTry`). */
export interface TypeCombination {
  combination: (string | null)[];
  fixedItems: Slot[];
  forcedItems: (string | undefined)[];
}

/** How the second of two items (or tree entries) compares with the first. */
export type Comparison = 'strictlyWorse' | 'equivalent' | 'strictlyBetter' | 'sameLevel';

/** A skill as the formulas read it: an ability, a magic, a passive or a limit burst. */
export interface FormulaSkill {
  id: string;
  name: string;
  magic?: string;
  effects: any[];
  /** limit bursts only */
  maxEffects?: any[];
  preventDualCastWithDualWield?: boolean;
}

/** The skills of the unit whose formula is read. */
export interface FormulaUnit {
  actives: FormulaSkill[];
  passives: FormulaSkill[];
  magics: FormulaSkill[];
  lb: FormulaSkill;
}

/** A node of the trees that keep the best entries: each node is better than the ones under it. */
export interface TreeNode {
  parent: TreeNode | null;
  children: TreeNode[];
  [field: string]: any;
}

export type DepthFunction = (node: TreeNode, depth: number) => number;

export type NodeComparison = (
  a: TreeNode,
  b: TreeNode,
  stats: string[],
  enemyStats: EnemyStats,
  desirableElements: string[] | null,
  desirableItemIds: string[] | null,
  includeSingleWielding: boolean,
  includeDualWielding: boolean,
) => string;
