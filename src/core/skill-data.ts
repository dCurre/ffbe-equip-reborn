/** The data of the skills, as `unitsWithSkill.json` and `unitSearch.json` write it. */

/** The values by name: of stats, elements, races, weapon types. */
export type Amounts = Record<string, number>;

/** A number for the skills a counter or a random choice casts, and for the ones of `ifUsedLastTurn`. */
export type SkillId = string | number;

export interface SkillRef {
  id: SkillId;
  name: string;
}

/** The mitigations against some races, in the same order. */
export interface RacialMitigations {
  race: string[];
  mitigation: number[];
  type: string;
}

export interface Damage {
  mechanism: string;
  damageType?: string;
  elements?: string[];
  coef?: number;
  use?: { stat: string };
  /** the Fixed attack type: no killers, dual wield or weapon elements (set by the formula parser) */
  fixedAttack?: boolean;
  /** `esperSummon`: the Esper's stats (hundreds) combined for the damage type, and its level */
  esper?: { power: number; level: number };
}

/** What an effect of a skill does: only what the search reads is typed. */
export interface Effect {
  area?: string;
  target?: string;
  turns?: number;
  damage?: Damage;
  resist?: { name: string; percent: number }[];
  killers?: { name: string; physical?: number; magical?: number }[];
  statsBuff?: Amounts;
  break?: Amounts;
  imperil?: Amounts;
  physicalElementDamageBoost?: Amounts;
  magicalElementDamageBoost?: Amounts;
  weaponImperil?: { weaponType: string | string[]; value: number };
  imbue?: string[];
  racialMitigations?: RacialMitigations;
  aoeCover?: { type: string };
  equipedConditions?: (string | string[])[];
  allowUseOf?: string[];
  /** `type`: a list, or one word in some items (`magic` for Dualcast) */
  multicast?: { time: number; type: string[] | string; skills?: SkillRef[]; excludedSkills?: SkillRef[] };
  /** a skill available after some turns */
  cooldownSkill?: Skill;
  startTurn?: number;
  cooldownTurns?: number;
  counterSkill?: Skill;
  counterType?: string;
  /** the chance to counter */
  percent?: number;
  autoCastedSkill?: Skill;
  replaceNormalAttack?: Skill;
  randomlyUse?: { skill: Skill; percent: number }[];
  gainSkills?: { turns?: number; skills: SkillRef[] };
  berserk?: { percent: number; duration: number };
  /** a passive that upgrades the limit burst */
  replaceLb?: LimitBurst;
  /** the other values of the effect: mitigations, covers... */
  [other: string]: unknown;
}

/** One line of a skill. */
export interface SkillEntry {
  effect: Effect | null;
  desc?: string;
}

export interface Skill {
  id: SkillId;
  name: string;
  /** the Japanese name, on the skills of the Japanese units */
  jpname?: string;
  icon?: string;
  effects: SkillEntry[];
  magic?: string;
  chainFamily?: string;
  chainTag?: boolean;
  unlockedBy?: SkillId[];
  ifUsedLastTurn?: SkillRef[];
  equipedConditions?: (string | string[])[];
  mpCost?: number;
  lbCost?: number;
  rarity?: number | string;
  level?: number;
  exLevel?: number;
  maxCastPerBattle?: number;
  noMulticast?: boolean;
}

/** A skill of the lists of a unit. */
export interface OwnSkill extends Skill {
  id: string;
}

export interface LimitBurst {
  /** key in `limitBursts.json` */
  id?: string;
  name: string;
  minEffects: SkillEntry[];
  maxEffects: SkillEntry[];
  chainFamily?: string;
  chainTag?: boolean;
}

/** What the skills of one kind (and one target area) of a unit give, put together. */
export interface SearchData {
  elementalResist?: Amounts;
  ailmentResist?: Amounts;
  physicalKillers?: Amounts;
  magicalKillers?: Amounts;
  racialMitigations?: RacialMitigations;
  /** the chain families */
  chain?: string[];
  /** the other values (stats, imperils, covers...): an amount, amounts by name or a list of names */
  [other: string]: unknown;
}
