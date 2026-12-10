import { CriteriaKey, SearchUnit, SkillType, TargetArea, UNIT_PROPERTY, UnitSearchState } from './unit-search-model';
import type { Amounts, SkillEntry } from '../../../core/skill-data';
import { STRINGS } from '../../strings/en';

/** The filters whose matches are an amount, in the order they are shown (tank abilities, imbues and racial mitigations are not). */
const WITH_AMOUNT = [
  'physicalKillers',
  'magicalKillers',
  'imperils',
  'physicalElementDamageBoosts',
  'magicalElementDamageBoosts',
  'weaponImperils',
  'breaks',
  'elements',
  'buffs',
  'ailments',
  'mitigation',
  'morale',
] as const satisfies readonly CriteriaKey[];

export type AmountKey = (typeof WITH_AMOUNT)[number];

const words = STRINGS.unitSearch;
/** the picture of a matched value, and the name of its filter */
const KINDS: Record<AmountKey, { icon: string; title: string }> = {
  physicalKillers: { icon: 'killer-physical-', title: words.killers },
  magicalKillers: { icon: 'killer-magical-', title: words.killers },
  imperils: { icon: 'element-', title: words.imperils },
  physicalElementDamageBoosts: { icon: 'element-', title: words.physicalDamageBoosts },
  magicalElementDamageBoosts: { icon: 'element-', title: words.magicDamageBoosts },
  weaponImperils: { icon: 'equipment-', title: words.weaponImperils },
  breaks: { icon: 'ailment-break_', title: words.breaks },
  elements: { icon: 'element-', title: words.elementalResistance },
  buffs: { icon: 'stat-', title: words.statBuffs },
  ailments: { icon: 'ailment-', title: words.ailmentResistance },
  mitigation: { icon: 'mitigation-', title: words.mitigation },
  morale: { icon: 'morale-', title: words.morale },
};

const SOURCES: Record<SkillType, string> = {
  actives: words.activeSkills,
  passives: words.passiveSkills,
  lb: 'LB',
  counter: words.counterSkills,
};

/** A value the filters ask an amount of: a column of the list of units. */
export interface AskedValue {
  /** unique among the asked values */
  id: string;
  key: AmountKey;
  /** the value asked: an element, a stat, a race... */
  value: string;
  icon: string;
  title: string;
}

export interface MatchedValue {
  key: AmountKey;
  value: string;
  amount: number;
  skillType: SkillType;
  /** not for a passive */
  area?: TargetArea;
}

export const valueId = ({ key, value }: { key: AmountKey; value: string }): string => `${key}:${value}`;

export function askedValues(state: UnitSearchState): AskedValue[] {
  return WITH_AMOUNT.flatMap((key) =>
    state.criteria[key].values.map((value) => ({
      id: valueId({ key, value }),
      key,
      value,
      icon: KINDS[key].icon + value,
      title: KINDS[key].title,
    })),
  );
}

/** Where an amount was found: the target and the kind of skill. */
export const whereFound = ({ area, skillType }: MatchedValue): string =>
  [area === 'SELF' ? words.self : area, SOURCES[skillType]].filter(Boolean).join(' · ');

/** For each value asked, the highest amount the unit gives it in the skills and targets the filter looks into. */
export function matchedValues(unit: SearchUnit, state: UnitSearchState): MatchedValue[] {
  const found: MatchedValue[] = [];
  for (const { key, value } of askedValues(state)) {
    const filter = state.criteria[key];
    const property = UNIT_PROPERTY[key];
    let best: MatchedValue | undefined;
    for (const skillType of filter.skillTypes as SkillType[]) {
      const areas = skillType === 'passives' ? [undefined] : (filter.targetAreaTypes as TargetArea[]);
      for (const area of areas) {
        const data = skillType === 'passives' ? unit.passives : unit[skillType][area!];
        const part = (property ? data?.[property] : data) as Record<string, unknown> | undefined;
        const amount = part?.[value];
        if (typeof amount === 'number' && amount > (best?.amount ?? 0)) {
          best = { key, value, amount, skillType, area };
        }
      }
    }
    if (best) found.push(best);
  }
  return found;
}

/** The amounts of the asked values that these lines give, the ones of the skills they cast too. */
export function effectAmounts(entries: readonly SkillEntry[], state: UnitSearchState): number[] {
  const asked = askedValues(state);
  const found = new Set<number>();
  const visit = (lines: readonly SkillEntry[]): void => {
    for (const { effect } of lines) {
      if (!effect) continue;
      for (const { key, value } of asked) {
        let amount: unknown;
        if (key === 'physicalKillers' || key === 'magicalKillers') {
          const kind = key === 'physicalKillers' ? 'physical' : 'magical';
          amount = effect.killers?.find((killer) => killer.name === value)?.[kind];
        } else if (key === 'elements' || key === 'ailments') {
          amount = effect.resist?.find((resist) => resist.name === value)?.percent;
        } else if (key === 'weaponImperils') {
          const imperil = effect.weaponImperil;
          if (imperil && [imperil.weaponType].flat().includes(value)) amount = imperil.value;
        } else if (key === 'mitigation' || key === 'morale') {
          amount = effect[value];
        } else {
          amount = (effect[UNIT_PROPERTY[key]!] as Amounts | undefined)?.[value];
        }
        if (typeof amount === 'number' && amount > 0) found.add(amount);
      }
      for (const skill of [effect.cooldownSkill, effect.counterSkill, effect.autoCastedSkill]) {
        if (skill) visit(skill.effects);
      }
      for (const random of effect.randomlyUse ?? []) visit(random.skill.effects);
    }
  };
  visit(entries);
  return [...found];
}
