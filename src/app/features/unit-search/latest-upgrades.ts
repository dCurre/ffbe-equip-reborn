import type { Choice } from '../../shared/components/choice-group/choice-group';
import type { SkillEntry } from '../../../core/skill-data';

// an upgrade is one digit: "ATK +500" is a skill of its own
const UPGRADE = / \+(\d)$/;
const level = (skill: { name: string }): number => Number(UPGRADE.exec(skill.name)?.[1] ?? 0);

/** Of a skill and its upgrades (`+1`, `+2`...) only the highest one stays, with all its levels from the base up. */
export function latestUpgrades<T extends { name: string }>(skills: readonly T[]): { skill: T; levels: T[] }[] {
  const name = (skill: T): string => skill.name.replace(UPGRADE, '');
  const highest = new Map<string, number>();
  for (const skill of skills) highest.set(name(skill), Math.max(level(skill), highest.get(name(skill)) ?? 0));
  return skills
    .filter((skill) => level(skill) === highest.get(name(skill)))
    .map((skill) => ({
      skill,
      levels:
        level(skill) === 0
          ? [skill]
          : skills.filter((other) => name(other) === name(skill)).sort((a, b) => level(a) - level(b)),
    }));
}

/** One level of an upgraded skill, with the effects a search keeps of it (all of them when there is no search). */
export interface UpgradeLevel<T> {
  skill: T;
  only?: (entry: SkillEntry) => boolean;
}

/**
 * The buttons to pick a level (`Base`, `+1`...), value = its index: a level with no effect the search keeps is disabled.
 * `start` is the highest level that is not.
 */
export function levelChoices<T extends { name: string; effects: SkillEntry[] }>(
  levels: readonly UpgradeLevel<T>[],
  base: string,
  noMatch: string,
): { choices: Choice[]; start: number } {
  const matches = levels.map(({ skill, only }) => !only || skill.effects.some(only));
  // no level with an effect the search keeps (the skill is shown whole): none is disabled
  const any = matches.includes(true);
  const choices = levels.map(({ skill }, index): Choice => {
    const disabled = any && !matches[index];
    const label = level(skill) ? `+${level(skill)}` : base;
    return { value: `${index}`, label, disabled, tooltip: disabled ? noMatch : label };
  });
  return { choices, start: choices.map((choice) => !choice.disabled).lastIndexOf(true) };
}
