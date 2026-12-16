import type { Choice } from '../../shared/components/choice-group/choice-group';
import type { SkillEntry } from '../../../core/skill-data';

// an upgrade is one digit ("ATK +500" is a skill of its own); some passives number it in the name too: "X I +1", "X II +2"
const UPGRADE = /(?: I(?= \+1$)| II(?= \+2$)| III(?= \+3$))? \+(\d)$/;
export const upgradeLevel = (skill: { name: string }): number => Number(UPGRADE.exec(skill.name)?.[1] ?? 0);
/** The name an upgrade shares with the skill it is a level of. */
export const baseName = (skill: { name: string }): string => skill.name.replace(UPGRADE, '');

/** Of a skill and its upgrades (`+1`, `+2`...) only the highest one stays, with all its levels from the base up. */
export function latestUpgrades<T extends { name: string }>(skills: readonly T[]): { skill: T; levels: T[] }[] {
  const highest = new Map<string, number>();
  for (const skill of skills) highest.set(baseName(skill), Math.max(upgradeLevel(skill), highest.get(baseName(skill)) ?? 0));
  return skills
    .filter((skill) => upgradeLevel(skill) === highest.get(baseName(skill)))
    .map((skill) => ({
      skill,
      levels:
        upgradeLevel(skill) === 0
          ? [skill]
          : skills.filter((other) => baseName(other) === baseName(skill)).sort((a, b) => upgradeLevel(a) - upgradeLevel(b)),
    }));
}

/** One level of an upgraded skill, with the effects a search keeps of it (all of them when there is no search). */
export interface UpgradeLevel<T> {
  skill: T;
  only?: (entry: SkillEntry) => boolean;
  /** the user does not have it: it cannot be picked */
  locked?: boolean;
}

/**
 * The buttons to pick a level (`Base`, `+1`...), value = its index: a level with no effect the search keeps is disabled.
 * `start` is the highest level that is not.
 */
export function levelChoices<T extends { name: string; effects: SkillEntry[] }>(
  levels: readonly UpgradeLevel<T>[],
  base: string,
  noMatch: string,
  notOwned = noMatch,
): { choices: Choice[]; start: number } {
  const matches = levels.map(({ skill, only, locked }) => !locked && (!only || skill.effects.some(only)));
  // no level with an effect the search keeps (the skill is shown whole): none is disabled
  const any = matches.includes(true);
  const choices = levels.map(({ skill, locked }, index): Choice => {
    const disabled = !!locked || (any && !matches[index]);
    const label = upgradeLevel(skill) ? `+${upgradeLevel(skill)}` : base;
    return { value: `${index}`, label, disabled, tooltip: locked ? notOwned : disabled ? noMatch : label };
  });
  return { choices, start: choices.map((choice) => !choice.disabled).lastIndexOf(true) };
}
