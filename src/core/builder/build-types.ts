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
  [field: string]: any;
}

export type StatValues = Record<string, number>;

/** What the engine reads of a unit. */
export interface CoreUnit {
  id: string;
  equip: string[];
  skills: BuildItem[];
  stats: { maxStats: StatValues; minStats?: StatValues; pots: StatValues };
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
