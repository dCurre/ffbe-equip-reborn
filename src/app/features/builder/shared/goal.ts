import { formulaFromSkill, getSkillFromId } from '../../../../core/formula/formula-parser';
import {
  getChainMultiplier,
  isSimpleFormula,
  makeSureFormulaHaveSimpleConditions,
  type SimpleConditions,
} from '../../../../core/formula/formula-conditions';
import {
  getMulticastSkillAbleToMulticast,
  hasMulticast,
  multicastsMagic,
} from '../../../../core/formula/formula-queries';
import type { Formula, FormulaSkill } from '../../../../core/builder/build-types';
import type { LimitBurst, OwnSkill } from '../../../../core/skill-data';
import { STRINGS } from '../../../strings/en';
import type { SkillUnit } from '../../unit-search/unit-search-model';

/** The goals of the page that are a formula written once (damage of 1x a mechanism, a stat, ...). */
export const formulaByGoal: Record<string, Formula> = {
  physicalDamage: skill('physicalDamage', STRINGS.goal.skills.physicalDamage, {
    mechanism: 'physical',
    damageType: 'body',
    coef: 1,
  }),
  magicalDamage: skill('magicalDamage', STRINGS.goal.skills.magicalDamage, {
    mechanism: 'magical',
    damageType: 'mind',
    coef: 1,
  }),
  hybridDamage: skill('hybridDamage', STRINGS.goal.skills.hybridDamage, { mechanism: 'hybrid', coef: 1 }),
  jumpDamage: skill('jumpDamage', STRINGS.goal.skills.jumpDamage, {
    mechanism: 'physical',
    damageType: 'body',
    coef: 1,
    jump: true,
  }),
  magDamageWithPhysicalMechanism: skill(
    'magDamageWithPhysicalMechanism',
    STRINGS.goal.skills.magDamageWithPhysicalMechanism,
    {
      mechanism: 'physical',
      damageType: 'mind',
      coef: 1,
    },
  ),
  sprDamageWithPhysicalMechanism: skill(
    'sprDamageWithPhysicalMechanism',
    STRINGS.goal.skills.sprDamageWithPhysicalMechanism,
    {
      mechanism: 'physical',
      damageType: 'mind',
      coef: 1,
      use: { stat: 'spr' },
    },
  ),
  defDamageWithPhysicalMechanism: skill(
    'defDamageWithPhysicalMechanism',
    STRINGS.goal.skills.defDamageWithPhysicalMechanism,
    {
      mechanism: 'physical',
      damageType: 'body',
      coef: 1,
      use: { stat: 'def' },
    },
  ),
  atkDamageWithMagicalMechanism: skill(
    'atkDamageWithMagicalMechanism',
    STRINGS.goal.skills.atkDamageWithMagicalMechanism,
    {
      mechanism: 'magical',
      damageType: 'body',
      coef: 1,
    },
  ),
  sprDamageWithMagicalMechanism: skill(
    'sprDamageWithMagicalMechanism',
    STRINGS.goal.skills.sprDamageWithMagicalMechanism,
    {
      mechanism: 'magical',
      damageType: 'mind',
      coef: 1,
      use: { stat: 'spr' },
    },
  ),
  mpDamageWithMagicalMechanism: skill(
    'mpDamageWithMagicalMechanism',
    STRINGS.goal.skills.mpDamageWithMagicalMechanism,
    {
      mechanism: 'magical',
      damageType: 'mind',
      coef: 1,
      use: { stat: 'mp' },
    },
  ),
  mpMagPhysicalDamage: skill('mpMagPhysicalDamage', STRINGS.goal.skills.mpMagPhysicalDamage, {
    mechanism: 'mpMagPhysicalDamage',
    damageType: 'body',
    coef: 1,
  }),
  mpMagMagicalDamage: skill('mpMagMagicalDamage', STRINGS.goal.skills.mpMagMagicalDamage, {
    mechanism: 'mpMagMagicalDamage',
    damageType: 'mind',
    coef: 1,
  }),
  mpSprPhysicalDamage: skill('mpSprPhysicalDamage', STRINGS.goal.skills.mpSprPhysicalDamage, {
    mechanism: 'mpSprPhysicalDamage',
    damageType: 'body',
    coef: 1,
  }),
  mpSprMagicalDamage: skill('mpSprMagicalDamage', STRINGS.goal.skills.mpSprMagicalDamage, {
    mechanism: 'mpSprMagicalDamage',
    damageType: 'mind',
    coef: 1,
  }),
  atkDamageWithFixedMechanism: value('atkDamageWithFixedMechanism'),
  physicalDamageMultiCast: value('physicalDamageMultiCast'),
  fixedDamageWithPhysicalMechanism: value('fixedDamageWithPhysicalMechanism'),
  'summonerSkillMAG/SPRMechanism': value('summonerSkillMAG/SPRMechanism'),
  summonerSkillMAGMechanism: value('summonerSkillMAGMechanism'),
  summonerSkillSPRMechanism: value('summonerSkillSPRMechanism'),
  atk: value('atk'),
  mag: value('mag'),
  def: value('def'),
  spr: value('spr'),
  hp: value('hp'),
  mp: value('mp'),
  physicaleHp: { type: '*', value1: value('hp'), value2: value('def') },
  magicaleHp: { type: '*', value1: value('hp'), value2: value('spr') },
  physicalEvasion: value('evade.physical'),
  magicalEvasion: value('evade.magical'),
  mpRefresh: { type: '*', value1: value('mp'), value2: value('mpRefresh') },
  heal: {
    type: '+',
    value1: { type: '/', value1: value('spr'), value2: { type: 'constant', value: 2 } },
    value2: { type: '/', value1: value('mag'), value2: { type: 'constant', value: 10 } },
  },
};

function skill(formulaName: string, name: string, damage: Record<string, unknown>): Formula {
  return { type: 'skill', id: '0', name, formulaName, value: { type: 'damage', value: damage } };
}

function value(name: string): Formula {
  return { type: 'value', name };
}

/** The goals offered first, with their names. */
export const goalQuickSelect: [string, string][] = [
  ['physicalDamage', STRINGS.goal.names.physicalDamage],
  ['magicalDamage', STRINGS.goal.names.magicalDamage],
  ['hybridDamage', STRINGS.goal.names.hybridDamage],
  ['jumpDamage', STRINGS.goal.names.jumpDamage],
  ['magDamageWithPhysicalMechanism', STRINGS.goal.names.magDamageWithPhysicalMechanism],
  ['sprDamageWithPhysicalMechanism', STRINGS.goal.names.sprDamageWithPhysicalMechanism],
  ['defDamageWithPhysicalMechanism', STRINGS.goal.names.defDamageWithPhysicalMechanism],
  ['atkDamageWithMagicalMechanism', STRINGS.goal.names.atkDamageWithMagicalMechanism],
  ['sprDamageWithMagicalMechanism', STRINGS.goal.names.sprDamageWithMagicalMechanism],
  ['mpDamageWithMagicalMechanism', STRINGS.goal.names.mpDamageWithMagicalMechanism],
  ['atkDamageWithFixedMechanism', STRINGS.goal.names.atkDamageWithFixedMechanism],
  ['physicalDamageMultiCast', STRINGS.goal.names.physicalDamageMultiCast],
  ['fixedDamageWithPhysicalMechanism', STRINGS.goal.names.fixedDamageWithPhysicalMechanism],
  ['summonerSkillMAG/SPRMechanism', STRINGS.goal.names.summonerSkillMAGSPRMechanism],
  ['summonerSkillMAGMechanism', STRINGS.goal.names.summonerSkillMAGMechanism],
  ['summonerSkillSPRMechanism', STRINGS.goal.names.summonerSkillSPRMechanism],
  ['mpMagPhysicalDamage', STRINGS.goal.names.mpMagPhysicalDamage],
  ['mpMagMagicalDamage', STRINGS.goal.names.mpMagMagicalDamage],
  ['mpSprPhysicalDamage', STRINGS.goal.names.mpSprPhysicalDamage],
  ['mpSprMagicalDamage', STRINGS.goal.names.mpSprMagicalDamage],
  ['physicaleHp', STRINGS.goal.names.physicaleHp],
  ['magicaleHp', STRINGS.goal.names.magicaleHp],
  ['atk', 'ATK'],
  ['mag', 'MAG'],
  ['def', 'DEF'],
  ['spr', 'SPR'],
  ['hp', 'HP'],
  ['mp', 'MP'],
  ['physicalEvasion', STRINGS.goal.names.physicalEvasion],
  ['magicalEvasion', STRINGS.goal.names.magicalEvasion],
  ['mpRefresh', STRINGS.goal.names.mpRefresh],
  ['heal', STRINGS.goal.names.heal],
];

/** The formula the monsters hit with, unless the user chooses another. */
export const defaultMonsterAttackFormula: Formula = {
  type: '*',
  value1: { type: 'constant', value: 1 },
  value2: formulaByGoal['physicalDamage'],
};

// --- The choices of the goal select of a unit ---

export type GoalKind = 'damage' | 'stat' | 'lb' | 'skill' | 'equip' | 'materia' | 'esper' | 'summon' | 'magic' | 'multicast' | '';

/** An ability given by an item of the build: the goal can be it. */
export interface ItemSkill {
  skill: OwnSkill;
  kind: 'equip' | 'materia' | 'esper' | 'summon';
}

export interface GoalOption {
  value: string;
  label: string;
  disabled: boolean;
  kind: GoalKind;
  icon?: string;
  /** "☆": a skill that needs another one used the turn before, or the upgraded limit burst */
  upgraded?: string;
  /** why a disabled option cannot be chosen, in place of its tag */
  note?: string;
}

const GOAL_KIND: Record<string, GoalKind> = {
  physicalDamage: 'damage',
  magicalDamage: 'damage',
  hybridDamage: 'damage',
  jumpDamage: 'damage',
  magDamageWithPhysicalMechanism: 'damage',
  sprDamageWithPhysicalMechanism: 'damage',
  defDamageWithPhysicalMechanism: 'damage',
  atkDamageWithMagicalMechanism: 'damage',
  sprDamageWithMagicalMechanism: 'damage',
  atkDamageWithFixedMechanism: 'damage',
  physicalDamageMultiCast: 'damage',
  fixedDamageWithPhysicalMechanism: 'damage',
  'summonerSkillMAG/SPR': 'damage',
  summonerSkillMAG: 'damage',
  summonerSkillSPR: 'damage',
  physicaleHp: 'stat',
  magicaleHp: 'stat',
  atk: 'stat',
  mag: 'stat',
  def: 'stat',
  spr: 'stat',
  hp: 'stat',
  mp: 'stat',
  physicalEvasion: 'stat',
  magicalEvasion: 'stat',
  mpRefresh: 'stat',
  heal: 'stat',
};

const notSupported = (formula: Formula): string => (formula.notSupported ? STRINGS.goal.notSupportedYet : '');

/** The upgraded limit burst of a unit (a passive that replaces it), if it has one. */
export function replacedLb(unit: SkillUnit): LimitBurst | undefined {
  for (let i = unit.passives.length; i--;) {
    for (let j = unit.passives[i].effects.length; j--;) {
      const effect = unit.passives[i].effects[j].effect;
      if (effect?.replaceLb) return effect.replaceLb;
    }
  }
  return undefined;
}

/**
 * A passive of the unit that replaces its LB is learned at this level: the passives of a form are already the learned ones
 * (`learnedSkills`), a 7★ or NV one comes at its level (e.g. 7★ level 101).
 */
const learnedAt = (passive: OwnSkill, level: number): boolean =>
  Number(passive.rarity) < 7 || !passive.level || level >= passive.level;

/**
 * What the goal select offers for a unit: the default goals, its limit burst, its skills and its multicasts, then the
 * abilities its items give. One LB only: the one a learned passive puts in place of the base one (the game no longer has
 * the base one), else the base one.
 */
/** The unit with the abilities of its items: their magics with its magics, as a multicast casts them. */
export function withItemSkills<T extends SkillUnit>(unit: T, itemSkills: readonly ItemSkill[]): T {
  if (!itemSkills.length) return unit;
  const skills = itemSkills.map((entry) => entry.skill);
  return {
    ...unit,
    actives: [...unit.actives, ...skills.filter((skill) => !skill.magic)],
    magics: [...unit.magics, ...skills.filter((skill) => skill.magic)],
  };
}

export function goalOptions(unit: SkillUnit, level = Infinity, itemSkills: readonly ItemSkill[] = []): GoalOption[] {
  const options: GoalOption[] = [];
  for (let i = goalQuickSelect.length - 1; i >= 0; i--) {
    const [id, label] = goalQuickSelect[i];
    options.push({ value: id, label, disabled: false, kind: GOAL_KIND[id] ?? '' });
  }
  const replaced = unit.passives.some(
    (passive) => learnedAt(passive, level) && passive.effects.some((entry) => entry.effect?.replaceLb),
  );
  const lbFormula = replaced ? null : formulaFromSkill(unit.lb);
  if (lbFormula) {
    options.push({
      value: 'LB',
      label: `${unit.lb.name}${STRINGS.goal.limitBurstSuffix}${notSupported(lbFormula)}`,
      disabled: !!lbFormula.notSupported,
      kind: 'lb',
      icon: 'img/icons/lb.png',
    });
  }
  // a multicast with nothing of the unit to cast (Dualcast on a unit without magic) is shown, not chosen
  const caster = withItemSkills(unit, itemSkills);
  const multicastOption = (skill: OwnSkill, kind: GoalKind): GoalOption => {
    const nothing = !multicastChoices(caster, skill.id).length;
    // what it casts says what is missing: magic, abilities (`skills`, `allSkills`) or both (skills)
    const types = [multicastEffect(skill)!.type].flat();
    const abilities = types.some((type) => type === 'skills' || type === 'allSkills');
    const magic = types.some((type) => type === 'magic' || type.endsWith('Magic'));
    const missing = !abilities
      ? STRINGS.goalPanel.noMagicToCast
      : magic
        ? STRINGS.goalPanel.noSkillToCast
        : STRINGS.goalPanel.noAbilityToCast;
    return {
      value: `MULTICAST_${skill.id}`,
      label: skill.name,
      disabled: nothing,
      kind,
      icon: skill.icon?.startsWith('img/') ? skill.icon : `img/items/${skill.icon}`,
      note: nothing ? missing : undefined,
    };
  };
  for (let i = unit.passives.length; i--;) {
    const passive = unit.passives[i];
    for (let j = passive.effects.length; j--;) {
      const effect = passive.effects[j].effect;
      if (effect?.replaceLb && learnedAt(passive, level)) {
        const formula = formulaFromSkill(effect.replaceLb);
        if (formula) {
          options.push({
            value: 'LB_REPLACED',
            label: `${effect.replaceLb.name}${STRINGS.goal.limitBurstSuffix}${notSupported(formula)}`,
            disabled: !!formula.notSupported,
            kind: 'lb',
            icon: 'img/icons/lb.png',
            upgraded: STRINGS.goal.upgradedLb,
          });
        }
      }
      if (effect?.multicast) options.push(multicastOption(passive, 'multicast'));
    }
  }
  const skillOption = (skill: OwnSkill, formula: Formula, kind: GoalKind): GoalOption => ({
    value: `SKILL_${skill.id}`,
    label: skill.name + notSupported(formula),
    disabled: !!formula.notSupported,
    kind: formula.notSupported ? '' : kind,
    icon: skill.icon?.startsWith('img/') ? skill.icon : `img/items/${skill.icon}`,
    upgraded: skill.ifUsedLastTurn
      ? STRINGS.goal.usedLastTurn([...new Set<string>(skill.ifUsedLastTurn.map((x) => x.name))].sort().join(','))
      : undefined,
  });
  for (let i = unit.actives.length; i--;) {
    const active = unit.actives[i];
    const formula = formulaFromSkill(active);
    if (formula) {
      options.push(skillOption(active, formula, 'skill'));
    } else {
      for (let j = active.effects.length; j--;) {
        if (active.effects[j].effect?.multicast) options.push(multicastOption(active, 'multicast'));
      }
    }
  }
  for (let i = unit.magics.length; i--;) {
    const magic = unit.magics[i];
    const formula = formulaFromSkill(magic);
    if (formula) options.push(skillOption(magic, formula, 'magic'));
  }
  for (const { skill, kind } of itemSkills) {
    const formula = formulaFromSkill(skill);
    if (formula) options.push(skillOption(skill, formula, kind));
    else if (multicastEffect(skill)) options.push(multicastOption(skill, kind));
  }
  return options;
}

/** The multicast effect of a skill. */
export function multicastEffect(skill: FormulaSkill) {
  let found;
  for (let i = skill.effects.length; i--;)
    if (skill.effects[i].effect?.multicast) found = skill.effects[i].effect!.multicast;
  return found;
}

/** The skills the choices of a multicast can be: the ones the goal can compute, as in the goal select (no Dispel). */
export function multicastChoices(unit: SkillUnit, skillId: string): OwnSkill[] {
  const multicast = multicastEffect(getSkillFromId(skillId, unit)!)!;
  const types = [multicast.type].flat();
  let skills = unit.magics.filter((magic) => multicastsMagic(types, magic.magic));
  if (types.includes('allSkills')) {
    skills = skills.concat(unit.actives.filter((s) => !multicast.excludedSkills?.some((x) => x.id === s.id)));
  }
  if (types.includes('skills')) {
    skills = skills.concat(unit.actives.filter((s) => multicast.skills!.some((x) => x.id === s.id)));
  }
  // the same test as the goal select, damage only: no Imperil or Faith (they count only inside a multicast)
  return skills.filter((skill) => {
    const formula = formulaFromSkill(skill);
    return formula && !formula.notSupported;
  });
}

// --- From the choice to the formula, and back ---

export type { SimpleConditions };

/** The goal chosen: a name (or `custom`), and its formula. */
export interface Goal {
  goal: string;
  formula: Formula | null | undefined;
}

/**
 * The formula of the choice of the goal select. `multicastSkillIds` are the skills chosen for each cast of a multicast
 * (`SKILL_<id>` values).
 */
export function resolveGoal(choice: string, unit: SkillUnit, multicastSkillIds: string[] = []): Goal | null {
  if (!choice) return null;
  if (choice === 'LB') return { goal: 'custom', formula: formulaFromSkill(unit.lb) };
  if (choice === 'LB_REPLACED') {
    const lb = replacedLb(unit);
    if (!lb) return null;
    const formula = formulaFromSkill(lb)!;
    formula.lb = true;
    formula.replacedLb = true;
    return { goal: 'custom', formula };
  }
  if (choice.startsWith('SKILL_')) {
    return { goal: 'custom', formula: formulaFromSkill(getSkillFromId(choice.substring(6), unit)!) };
  }
  if (choice.startsWith('MULTICAST_')) {
    const multicast = multicastEffect(getSkillFromId(choice.substring(10), unit)!)!;
    const skills: Formula[] = [];
    for (let i = 0; i < multicast.time; i++) {
      const skill = getSkillFromId(multicastSkillIds[i].substring(6), unit);
      skills.push(formulaFromSkill(skill!, true)!);
    }
    return { goal: 'custom', formula: { type: 'multicast', skills } };
  }
  return { goal: choice, formula: formulaByGoal[choice] };
}

/** The goal formula with the chain multiplier and the simple conditions (resistances, immunities, ...) of the page. */
export function withConditions(
  formula: Formula | null | undefined,
  conditions: SimpleConditions,
  chainMultiplier: number | 'MAX',
): Formula | null | undefined {
  if (!formula) return formula;
  if (chainMultiplier !== 1) {
    formula = { type: '*', value1: { type: 'chainMultiplier', value: chainMultiplier }, value2: formula };
  }
  return makeSureFormulaHaveSimpleConditions(formula, conditions);
}

/** `1,5` or `max`: the value of the chain multiplier input. */
export function parseChainMultiplier(text: string): number | 'MAX' {
  const trimmed = text.trim().replace(',', '.');
  if (!trimmed) return 1;
  if (trimmed.toUpperCase() === 'MAX') return 'MAX';
  return parseFloat(trimmed) || 1;
}

/** The choice of the goal select that gives a formula (the page opened from a link or a saved team has the formula only). */
export function choiceFromFormula(
  goal: string | null,
  formula: Formula | null | undefined,
  unit: SkillUnit,
  pots: { atk: number; mag: number },
): { choice: string; multicastSkills?: FormulaSkill[]; chainMultiplier?: number | 'MAX'; custom: boolean } {
  if (goal === 'custom' && formula && isSimpleFormula(formula)) {
    let base = formula;
    if (base.type === 'condition') base = base.formula!;
    if (base.type === '*') base = base.value2!;
    const chainMultiplier = getChainMultiplier(formula);
    if (base.type === 'skill') {
      if (base.lb) return { choice: base.replacedLb ? 'LB_REPLACED' : 'LB', chainMultiplier, custom: false };
      if (base.id && base.id !== '0') return { choice: `SKILL_${base.id}`, chainMultiplier, custom: false };
      return { choice: base.formulaName!, chainMultiplier, custom: false };
    }
    if (base.type === 'multicast') {
      const skills = base.skills!.map((s) => getSkillFromId(s.id!, unit)!);
      const caster = getMulticastSkillAbleToMulticast(skills, unit);
      return {
        choice: caster ? `MULTICAST_${caster.id}` : 'physicalDamage',
        multicastSkills: skills,
        chainMultiplier,
        custom: false,
      };
    }
  }
  if (!goal) {
    if (pots.mag > pots.atk) return { choice: 'magicalDamage', custom: false };
    return { choice: hasMulticast(unit) ? 'physicalDamageMultiCast' : 'physicalDamage', custom: false };
  }
  if (goal !== 'custom') return { choice: goal, custom: false };
  let inner = formula;
  if (inner?.type === 'condition') inner = inner.formula;
  const known = Object.keys(formulaByGoal).find((key) => JSON.stringify(formulaByGoal[key]) === JSON.stringify(inner));
  if (formula && !isSimpleFormula(formula)) return { choice: known ?? 'physicalDamage', custom: true };
  return { choice: known ?? 'physicalDamage', custom: false };
}
