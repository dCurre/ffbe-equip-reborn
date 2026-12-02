const UPGRADE = / \+(\d+)$/;

/** Of a skill and its upgrades (`+1`, `+2`...) only the highest one stays, with the lower ones it stands for. */
export function latestUpgrades<T extends { name: string }>(skills: readonly T[]): { skill: T; lower: T[] }[] {
  const name = (skill: T): string => skill.name.replace(UPGRADE, '');
  const level = (skill: T): number => Number(UPGRADE.exec(skill.name)?.[1] ?? 0);
  const highest = new Map<string, number>();
  for (const skill of skills) highest.set(name(skill), Math.max(level(skill), highest.get(name(skill)) ?? 0));
  return skills
    .filter((skill) => level(skill) === highest.get(name(skill)))
    .map((skill) => ({
      skill,
      lower: skills.filter((other) => name(other) === name(skill) && level(other) < level(skill)),
    }));
}
