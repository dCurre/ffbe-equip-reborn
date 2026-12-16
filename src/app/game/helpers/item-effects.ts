import { baseStats } from '../../../core/constants/base-lists';
import { typeList } from '../../../core/constants/item-types';
import { KillerEntry } from '../components/killer-list/killer-list';
import { ResistEntry } from '../components/resist-list/resist-list';
import type { Skill } from '../../../core/skill-data';
import { iconSrc } from './icon-src';
import { Item } from './item';
import { STRINGS } from '../../strings/en';

/** A piece of one effect line: plain text, an equipment picture, a skill, a text of the data with `[name|icon]` links... */
export type EffectPart =
  | { type: 'text'; text: string }
  | { type: 'equipment'; name: string }
  | { type: 'upper'; text: string }
  | { type: 'gameText'; text: string }
  | { type: 'skill'; icon: string; name: string; description: string };

/** One special effect of an item, ready to be drawn by `ItemSpecial`. */
export type ItemEffect =
  | { kind: 'elements'; elements: string[] }
  | { kind: 'inflict'; entries: ResistEntry[] }
  | { kind: 'resist'; entries: ResistEntry[] }
  | { kind: 'killers'; killers: KillerEntry[] }
  | { kind: 'conditional'; icon: string; stats: string; equipment: string }
  | { kind: 'line'; parts: EffectPart[]; skill: boolean };


const text = (value: string): EffectPart => ({ type: 'text', text: value });
const line = (...parts: (EffectPart | string)[]): ItemEffect => ({
  kind: 'line',
  parts: parts.map((part) => (typeof part === 'string' ? text(part) : part)),
  skill: false,
});
const skillPart = (skill: Skill): EffectPart => ({
  type: 'skill',
  icon: iconSrc(skill.icon),
  name: skill.name,
  description: skill.effects.map((effect) => effect.desc).join(', '),
});

function wielding(
  item: Item,
  key: 'singleWielding' | 'singleWieldingOneHanded' | 'dualWielding' | 'oneWeaponMastery',
  suffix: string,
): ItemEffect[] {
  const values = item[key];
  if (!values) return [];
  return baseStats
    .filter((stat) => values[stat])
    .map((stat) => line(STRINGS.itemEffects.increaseEquipment(stat.toUpperCase(), values[stat], suffix)));
}

function conditionals(item: Item): ItemEffect[] {
  const conditions: Record<string, unknown>[] = item['conditional'] ?? [];
  return conditions
    .filter((c) => c['equipedCondition'] && typeList.includes(c['equipedCondition'] as string))
    .map((c): ItemEffect => ({
      kind: 'conditional',
      icon: c['icon'] as string,
      stats: baseStats
        .filter((s) => c[s + '%'])
        .map((s) => `${s.toUpperCase()}+${c[s + '%']}%`)
        .join(', '),
      equipment: c['equipedCondition'] as string,
    }));
}

/** Every special effect of the item, in the order the old site showed them: elements, resists, killers, skills, masteries... */
export function itemEffects(item: Item): ItemEffect[] {
  const effects: ItemEffect[] = [];
  if (item['element']) effects.push({ kind: 'elements', elements: item['element'] });
  if (item['ailments']) effects.push({ kind: 'inflict', entries: item['ailments'] });
  if (item['resist']) effects.push({ kind: 'resist', entries: item['resist'] });
  if (item['killers']) effects.push({ kind: 'killers', killers: item['killers'] });
  if (item['special']?.includes('dualWield')) {
    effects.push({
      kind: 'line',
      parts: [{ type: 'gameText', text: STRINGS.itemEffects.dualWieldAbility72 }],
      skill: true,
    });
  }
  if (item['partialDualWield']) {
    effects.push({
      kind: 'line',
      parts: [
        { type: 'gameText', text: STRINGS.itemEffects.dualWieldAbility722 },
        ...item['partialDualWield'].map((name: string): EffectPart => ({ type: 'equipment', name })),
      ],
      skill: true,
    });
  }
  if (item['allowUseOf']) {
    const types: string[] = Array.isArray(item['allowUseOf']) ? item['allowUseOf'] : [item['allowUseOf']];
    effects.push(
      line(
        STRINGS.itemEffects.allowUseOf,
        ...types.flatMap((name, i): EffectPart[] => [...(i ? [text(', ')] : []), { type: 'equipment', name }]),
      ),
    );
  }
  effects.push(...conditionals(item));
  if (item['evade']?.physical) effects.push(line(STRINGS.itemEffects.evadePhysical(item['evade'].physical)));
  if (item['evade']?.magical) effects.push(line(STRINGS.itemEffects.evadeMagical(item['evade'].magical)));
  effects.push(...wielding(item, 'singleWielding', STRINGS.itemEffects.whenSingleWielding));
  effects.push(...wielding(item, 'singleWieldingOneHanded', STRINGS.itemEffects.whenSingleWieldingOneHanded));
  effects.push(...wielding(item, 'dualWielding', STRINGS.itemEffects.whenDualWielding));
  effects.push(...wielding(item, 'oneWeaponMastery', STRINGS.itemEffects.whenOneWeapon));
  if (item['chainMastery']) effects.push(line(STRINGS.itemEffects.chainCap(item['chainMastery'])));
  if (item['accuracy']) effects.push(line(STRINGS.itemEffects.accuracy(item['accuracy'])));
  if (item['singleWielding']?.accuracy) {
    effects.push(line(STRINGS.itemEffects.accuracySingle(item['singleWielding'].accuracy)));
  }
  if (item['singleWieldingOneHanded']?.accuracy) {
    effects.push(line(STRINGS.itemEffects.accuracySingleOneHanded(item['singleWieldingOneHanded'].accuracy)));
  }
  if (item['damageVariance']) {
    const { min, max } = item['damageVariance'];
    effects.push(line(STRINGS.itemEffects.damageVariance(min, max, (min + max) / 2)));
  }
  if (item['mpRefresh']) effects.push(line(STRINGS.itemEffects.recoverMp(item['mpRefresh'])));
  if (item['jumpDamage']) effects.push(line(STRINGS.itemEffects.jumpDamage(item['jumpDamage'])));
  if (item['lbFillRate']) effects.push(line(STRINGS.itemEffects.lbFillRate(item['lbFillRate'])));
  if (item['lbDamage']) effects.push(line(STRINGS.itemEffects.lbDamage(item['lbDamage'])));
  if (item['lbPerTurn']) {
    const { min, max } = item['lbPerTurn'];
    effects.push(line(STRINGS.itemEffects.lbPerTurn(min === max ? `${min}` : `${min}-${max}`)));
  }
  if (item['evoMag']) effects.push(line(STRINGS.itemEffects.evoMag(item['evoMag'])));
  for (const esper of Object.keys(item['esperStatsBonus'] ?? {})) {
    const hp = item['esperStatsBonus']![esper].hp;
    effects.push(
      line(esper === 'all' ? STRINGS.itemEffects.espersBonus(hp) : STRINGS.itemEffects.esperBonus(esper, hp)),
    );
  }
  if (item['drawAttacks']) effects.push(line(STRINGS.itemEffects.drawAttacks(item['drawAttacks'])));
  const breakability = item['breakability'];
  if (breakability && (breakability.atk || breakability.def || breakability.mag || breakability.spr)) {
    effects.push(
      line(
        STRINGS.itemEffects.vulnerableTo,
        { type: 'upper', text: baseStats.filter((s) => breakability[s]).join('/') },
        STRINGS.itemEffects.breaks,
      ),
    );
  }
  if (item['guts']) {
    const { chance, ifHpOver, time } = item['guts'];
    effects.push(line(STRINGS.itemEffects.guts(chance, ifHpOver, time)));
  }
  for (const key of Object.keys(item['evokeDamageBoost'] ?? {})) {
    const value = item['evokeDamageBoost']![key];
    effects.push(
      line(key === 'all' ? STRINGS.itemEffects.allSummonDamage(value) : STRINGS.itemEffects.summonDamage(value, key)),
    );
  }
  for (const counter of item['counterSkills'] ?? []) {
    effects.push(
      line(
        STRINGS.itemEffects.counterWith(counter.counter),
        skillPart(counter.skill),
        counter.maxTime ? STRINGS.itemEffects.maxPerTurn(counter.maxTime) : '',
      ),
    );
  }
  for (const skill of item['skills'] ?? []) effects.push({ kind: 'line', parts: [skillPart(skill)], skill: true });
  for (const skill of item['autoCastedSkills'] ?? []) {
    effects.push(line(STRINGS.itemEffects.castAtStartOfBattle, skillPart(skill)));
  }
  for (const entry of item['startOfTurnSkills'] ?? []) {
    effects.push(line(STRINGS.itemEffects.castAtStartOfTurn, skillPart(entry.skill)));
  }
  for (const value of item['special'] ?? []) {
    if (!['twoHanded', 'notStackable', 'dualWield'].includes(value)) {
      effects.push({ kind: 'line', parts: [{ type: 'gameText', text: value }], skill: false });
    }
  }
  return effects;
}
