import { chainFamilySkillName } from '../../../core/constants/game-ids';
import { elementList } from '../../../core/constants/base-lists';
import { typeList } from '../../../core/constants/item-types';
import type { SkillUnit } from './unit-search-model';
import type { Effect, SkillEntry, SkillId, SkillRef, Skill } from '../../../core/skill-data';
import { STRINGS } from '../../strings/en';

/** The items by id, to name the items a skill needs to be equipped. */
export type ItemsById = Readonly<Record<string, { name: string; icon?: string }>>;

/** The kinds of damage of a skill, as the equipment picture that stands for each one. */
export function damageIcons(effects: SkillEntry[]): string[] {
  const icons: string[] = [];
  for (const { effect } of effects) {
    if (!effect?.damage) continue;
    const DAMAGE_ICONS: Record<string, string> = { physical: 'sword', magical: 'rod', hybrid: 'hybrid' };
    const icon = DAMAGE_ICONS[effect.damage.mechanism];
    if (icon && !icons.includes(icon)) icons.push(icon);
  }
  return icons;
}

export function innateElements(effects: SkillEntry[]): string[] {
  const elements: string[] = [];
  for (const { effect } of effects) {
    for (const element of effect?.damage?.elements ?? []) if (!elements.includes(element)) elements.push(element);
  }
  return elements;
}

/** The chain family and the chain tag of a skill. */
export function chainFamilies(skill: Pick<Skill, 'chainFamily' | 'chainTag'>): { title: string; label: string }[] {
  const families: { title: string; label: string }[] = [];
  if (skill.chainFamily) {
    families.push({
      title: (chainFamilySkillName as Record<string, string>)[skill.chainFamily],
      label: skill.chainFamily,
    });
  }
  if (skill.chainTag) families.push({ title: STRINGS.unitSkillModel.chainTag, label: STRINGS.unitSkillModel.chainTag });
  return families;
}

/** The stat a damage skill uses when it is not the usual one, and the stat of the monster it damages when that is not the usual one. */
export function strangeStats(effects: SkillEntry[]): { stat: string; monsterStat?: string } | null {
  for (const { effect } of effects) {
    const damage = effect?.damage;
    if (!damage) continue;
    const use: string | undefined = damage.use?.stat;
    if (damage.mechanism === 'physical') {
      if (damage.damageType === 'mind') return { stat: use ?? 'MAG', monsterStat: 'SPR' };
      if (use) return { stat: use };
    } else if (damage.mechanism === 'magical') {
      if (damage.damageType === 'body') return { stat: use ?? 'ATK', monsterStat: 'DEF' };
      if (use) return { stat: use };
    }
  }
  return null;
}

const unlockedBySkill = (skillId: SkillId, effects: SkillEntry[], name: string): string[] => {
  const lines: string[] = [];
  for (const { effect } of effects) {
    const gain = effect?.gainSkills;
    if (!gain?.skills.map((s) => s.id).includes(skillId)) continue;
    lines.push(
      STRINGS.unitSkillModel.unlockedBy(
        name,
        gain.turns === 0 ? STRINGS.unitSkillModel.currentTurn : STRINGS.unitSkillModel.turnCount(gain.turns!),
      ),
    );
  }
  return lines;
};

/** What unlocks a skill: a limit burst or a skill that gives it for some turns, an auto cast, a replaced attack. */
export function unlockLines(skillId: SkillId, unlockers: SkillId[], unit: SkillUnit): string[] {
  const lines: string[] = [];
  for (const id of unlockers) {
    if (id === 'lb') {
      lines.push(...unlockedBySkill(skillId, unit.lb.maxEffects, 'LB'));
      continue;
    }
    for (const skill of unit.actives.filter((s) => s.id === id)) {
      lines.push(...unlockedBySkill(skillId, skill.effects, skill.name));
    }
    for (const skill of unit.actives.filter((s) => s.effects[0].effect?.cooldownSkill?.id === id)) {
      const cooldown = skill.effects[0].effect!.cooldownSkill!;
      lines.push(...unlockedBySkill(skillId, cooldown.effects, cooldown.name));
    }
    for (const skill of unit.passives.filter((s) => s.id === id)) {
      for (const { effect } of skill.effects) {
        if (effect?.autoCastedSkill?.id === skillId) lines.push(STRINGS.unitSkillModel.autocastedBy(skill.name));
        if (effect?.replaceNormalAttack?.id === skillId) lines.push(STRINGS.unitSkillModel.replaceNormalAttack);
      }
    }
  }
  return lines;
}

export function ifUsedAfter(skills: SkillRef[], unit: SkillUnit): string {
  const own = [...unit.actives, ...unit.magics];
  // the ids are numbers here and strings in the lists of the unit; a skill the unit does not list has the name of the reference
  const names = skills.map(({ id, name }) => own.find((skill) => skill.id === String(id))?.name ?? name);
  return STRINGS.unitSkillModel.ifUsedAfter([...new Set(names)].join(', '));
}

const TARGETS: Record<string, Record<string, string>> = {
  SELF: { '': STRINGS.unitSkillModel.toSelf },
  ENEMY: {
    ST: STRINGS.unitSkillModel.toOneEnemy,
    AOE: STRINGS.unitSkillModel.toAllEnemies,
    RND: STRINGS.unitSkillModel.toOneRandomEnemy,
  },
  ALLY: {
    ST: STRINGS.unitSkillModel.toOneAlly,
    AOE: STRINGS.unitSkillModel.toAllAllies,
    RND: STRINGS.unitSkillModel.toOneRandomAlly,
  },
  ALLY_BUT_SELF: {
    ST: STRINGS.unitSkillModel.toOneAllyButSelf,
    AOE: STRINGS.unitSkillModel.toAllAlliesButSelf,
    RND: STRINGS.unitSkillModel.toOneRandomAllyButSelf,
  },
  ANY: { ST: STRINGS.unitSkillModel.toOneTarget, AOE: STRINGS.unitSkillModel.toAllAlliesOrEnemies },
};

export function turnsAndTargets(effect: Effect): string {
  const target = TARGETS[effect.target ?? ''];
  return (
    (effect.turns ? STRINGS.unitSkillModel.forTurns(effect.turns) : '') +
    (target ? (effect.target === 'SELF' ? target[''] : (target[effect.area!] ?? '')) : '')
  );
}

/** The resistances an effect gives, grouped by value; each one is an element or an ailment. */
export function resistGroups(effect: Effect): { value: string; resists: { name: string; element: boolean }[] }[] {
  const byValue: Record<string, string[]> = {};
  for (const resist of effect.resist!) (byValue[resist.percent] ??= []).push(resist.name);
  return Object.keys(byValue)
    .sort()
    .map((value) => ({
      value,
      resists: byValue[value].map((name) => ({ name, element: elementList.includes(name) })),
    }));
}

export type ConditionPart = { type: string } | { element: string } | { items: { name: string; icon?: string }[] };

/** What a skill needs to be equipped: a type of equipment, an element, or one of some items. */
export function conditionParts(conditions: (string | string[])[], itemsById: ItemsById): ConditionPart[] {
  const item = (id: string): { name: string; icon?: string } => itemsById[`${id}-1`] ?? itemsById[id];
  return conditions.map((condition) => {
    if (Array.isArray(condition)) return { items: condition.map((id) => item(id)) };
    if (typeList.includes(condition)) return { type: condition };
    if (elementList.includes(condition)) return { element: condition };
    return { items: [itemsById[condition]] };
  });
}
