import type { EnemyStats } from './enemy-stats.js';
import type { LimitBurst, Skill, SkillEntry } from '../skill-data.js';
import type { Rarity } from '../constants/unit-restrictions.js';
/* eslint-disable @typescript-eslint/no-explicit-any -- `Formula.value` and the values a calculation keeps take many shapes */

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
  /** the listed weapons must all be equipped (a list of weapons alone means any one of them) */
  equipedAll?: boolean;
  placeHolder?: boolean;
  /** an item: the abilities it gives to use in battle */
  skills?: Skill[];
  /** a materia that goes only in the EX ability slot of NV+ units */
  exAbility?: boolean;
  exLevelCondition?: number;
  icon?: string;
  jpname?: string;
  access?: string[];
  tmr?: string;
  tmrUnit?: string;
  stmrUnit?: string;
  /** a weapon: the spread of its damage; `avg` is set by `DataStorage.prepareAllItemsVersion` */
  damageVariance?: { min: number; max: number; avg?: number };
  meanDamageVariance?: number;
  max7StarUnit?: string;
  exclusiveUnits?: string[];
  exclusiveSex?: string;
  exclusiveRoles?: string[];
  allRoles?: boolean;
  /** the enhancements put on a weapon: ids of `itemEnchants.json` or names such as `special_1` */
  enhancements?: (string | number)[];
  hp?: number;
  mp?: number;
  atk?: number;
  def?: number;
  mag?: number;
  spr?: number;
  /** the stats in percent: `hp%` … `spr%` */
  [percent: `${string}%`]: number | undefined;
  element?: string[];
  /** set by the engine from `element` and the enemy */
  elementType?: 'element' | 'neutral';
  elementCoef?: number;
  killers?: { name: string; physical?: number; magical?: number }[];
  resist?: { name: string; percent: number }[];
  evade?: { physical?: number; magical?: number };
  chainMastery?: number;
  improvedDW?: boolean;
  improvedTDW?: boolean;
  lbFillRate?: number;
  lbPerTurn?: { min: number; max: number };
  staticStats?: StatValues;
  singleWielding?: StatValues;
  singleWieldingOneHanded?: StatValues;
  dualWielding?: StatValues;
  oneWeaponMastery?: StatValues;
  /** `all` or the name of an Esper */
  evokeDamageBoost?: StatValues;
  /** `all` or the name of an Esper, to its stat bonus */
  esperStatsBonus?: Record<string, StatValues>;
  /** skill id (or a group such as `allPhysicalAttacks`) to its boost */
  skillEnhancement?: StatValues;
  /** an enhanced copy (owned with its enhancements): the item it is made from */
  originalItem?: BuildItem;
  /** skill id to the bonuses that do not stack with the same skill on another item */
  notStackableSkills?: Record<string, BuildItem>;
  /** Esper only (`getEsperItem`): the Esper the entry is made from, and what it copies of it */
  originalEsper?: CoreEsper;
  maxLevel?: number;
  level?: number;
  rarity?: number;
  limitKillers?: CoreEsper['limitKillers'];
  lbDamage?: number;
  jumpDamage?: number;
  buildLink?: string;
  conditional?: EsperConditional[];
  /** `JP`: only in the Japan version */
  server?: string;
  /** the most copies a build can have */
  maxNumber?: number;
  /** the levels of a vision card: what each one adds */
  levels?: Record<string, unknown>[];
}

/** A bonus of an Esper that needs a type of equipment, such as `atk%` with a spear. */
export type EsperConditional = { equipedCondition: string; icon?: string } & Partial<Record<`${string}%`, number>>;

/**
 * An Esper as the builder gets it: from `defaultBuilderEspers.json`, from the Esper page (owned: `level`, `rarity`,
 * `selectedSkills`) or from a shared link. The base stats are 100 times the ones of the game.
 */
export interface CoreEsper {
  id?: string;
  name: string;
  hp: number;
  mp: number;
  atk: number;
  def: number;
  mag: number;
  spr: number;
  [percent: `${string}%`]: number | undefined;
  maxLevel?: number;
  level?: number;
  rarity?: number;
  selectedSkills?: string[];
  /** the damage abilities of its learned nodes (`esperSkills`): set by the Builder, never in a link */
  skills?: Skill[];
  killers?: { name: string; physical?: number; magical?: number }[];
  /** the killers of the Galvanite nodes, capped apart */
  limitKillers?: { name: string; physical?: number; magical?: number }[];
  resist?: { name: string; percent: number }[];
  /** `all` (or, in old saves, the stats themselves: the builder moves them under `all`) */
  esperStatsBonus?: Record<string, StatValues>;
  lbPerTurn?: { min: number; max: number };
  lbFillRate?: number;
  lbDamage?: number;
  jumpDamage?: number;
  evade?: { physical?: number; magical?: number };
  buildLink?: string;
  conditional?: EsperConditional[];
}

/** The numbers of an item read by a name only known at run time ('atk', 'hp%', 'total_atk', the dotted paths `getValue` keeps). */
export type ItemStats = Partial<Record<string, number>>;

export type StatValues = Record<string, number>;

/** What the engine reads of a unit. */
export interface CoreUnit {
  id: string;
  name: string;
  equip: string[];
  skills: BuildItem[];
  /** `plus`: the minimum and maximum stats of the NV+ form (`nvPlus` units, shown awakened) */
  stats: { maxStats: StatValues; minStats?: StatValues; pots: StatValues; plus?: { maxStats: StatValues; minStats: StatValues } };
  /** the stats each EX awakening level adds */
  exAwakening?: StatValues[];
  max_rarity: Rarity;
  /** the growth curve of the stats up to 6★ (1 when missing) */
  stats_pattern?: number;
  nvPlus?: boolean;
  /** the 6★ form of a unit that also has a 7★ one */
  sixStarForm?: boolean;
  sevenStarForm?: boolean;
  /** the chosen level of each enhancement of the unit, kept by the builder page */
  enhancementLevels?: number[];
  mitigation?: { physical: number; magical: number };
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
  /** `skill`: the id of the skill */
  id?: string;
  /** `skill`: the skill stacks (each use raises the next one) */
  stack?: boolean;
  /** `skill`: the skill is not read by the parser */
  notSupported?: boolean;
  preventDualCastWithDualWield?: boolean;
  /** `value` of a LB: the LB that another skill replaces */
  replacedLb?: boolean;
  /** `elementCondition`: the element asked */
  element?: string;
  /** `damage`: the elements the conditions force on it */
  elements?: string[];
  /** `berserk`: the turns */
  duration?: number;
}

/** The value of the goal for a build, for each damage variation. */
export type GoalValues = Record<'min' | 'avg' | 'max', number>;

/** 0 on an emptied build. */
export type BuildValue = 0 | GoalValues;

/** A value the calculation gives a build; `switchWeapons`: it is reached with the weapons swapped. */
export type CalculatedValue = GoalValues & { switchWeapons?: boolean };

/** The value of a stat: `total`, and the part of each hand (`right`, `left`) when it holds a weapon. */
export type CalculatedStat = { right: number; left: number; total: number; bonusPercent: number; overcap: number };

/** The goal can be read for the lowest, the mean or the highest damage. */
export type GoalVariance = keyof GoalValues;

/** What a calculation of a formula remembers from one part to the next. */
export interface DamageContext {
  /** the berserk of the unit, in percent */
  berserk?: number;
  alreadyCalculatedValues: Record<string, CalculatedValue>;
  remainingLeftHandAttacks: Formula[];
  treatingLeftHandAttacks?: boolean;
  skillEnhancement: Record<string, number>;
  imbues: string[];
  /** the stats already calculated (by name) and the factors of an attack that do not change */
  savedValues: {
    killerMultiplicator: Record<string, number>;
    resistModifier?: number;
    weaponImperilCoef?: number;
    elementBoostModifier?: number;
    [stat: string]: CalculatedStat | Record<string, number> | number | undefined;
  };
  stack: { currentStack: number; lastStackingSkillId: string | null | undefined };
  killerBuff: Partial<Record<string, Record<string, number>>>;
  damageMultiplier: { min: number; avg: number; max: number };
  multicast?: boolean;
  currentSkill?: string | null;
  isLb?: boolean;
}

/** The copies of each item that builds use, by item id, and under `enhancements` the enhancements of those copies. */
export interface UsedItems {
  enhancements: Record<string, (string | number)[][]>;
  [itemId: string]: number | Record<string, (string | number)[][]>;
}

/** An enhancement of `itemEnchants.json`: what it adds to the weapon. */
export interface ItemEnchantment {
  id: number;
  name: string;
  effects: string;
  enchant: StatValues;
}

export type ItemEnchantments = Record<string, ItemEnchantment>;

/** An item with the number of copies that a build can use. The item pool adds its own counters. */
export interface ItemEntry {
  item: BuildItem;
  available: number;
  owned?: boolean;
  name?: string;
  /** set by `getItemEntry` (not on the placeholder of a closed slot) */
  ownedNumber?: number;
  /** to sort equivalent entries: the defensive stats and the MP the item gives */
  defenseValue?: number;
  mpValue?: number;
  /** `getItemEntry`: the enhanced copies of an owned weapon */
  id?: string;
  enhanced?: boolean;
  enhancementPos?: number;
  /** a farmable STMR (`computeFarmableStmr`): how the user gets it */
  stmrAccess?: { base: string; sevenStar: number; sixStar: number; stmrMoogle: number };
  /** set by `ItemPool.addItem` */
  betterItems?: number;
  currentAvailable?: number;
  fixedAvailable?: number;
  uniqueId?: number;
  /** STMR 3, TMR 2, other owned 1, not owned 0 */
  priority?: number;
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
  effects: SkillEntry[];
  maxEffects?: SkillEntry[];
  preventDualCastWithDualWield?: boolean;
}

/** The skills of the unit whose formula is read. */
export interface FormulaUnit {
  actives: FormulaSkill[];
  passives: FormulaSkill[];
  magics: FormulaSkill[];
  lb: LimitBurst;
}

/** A node of the trees that keep the best entries: each node is better than the ones under it. */
export interface TreeNode {
  parent: TreeNode | null;
  children: TreeNode[];
  /** the top of a tree: no entry of its own */
  root?: boolean;
  available?: number;
  /** the Esper of a node of the Esper tree */
  esper?: BuildItem;
  /** the entries as good as the node */
  equivalents?: ItemEntry[];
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
