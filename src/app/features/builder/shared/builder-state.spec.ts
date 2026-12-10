import { describe, expect, it } from 'vitest';
import { learnedSkills } from './builder-state';
import type { OwnSkill } from '../../../../core/skill-data';

const skill = (id: string, fields: Partial<OwnSkill>): OwnSkill => ({ id, name: id, effects: [], ...fields }) as OwnSkill;

describe('learnedSkills', () => {
  // Lightning: Double Gestalt comes from Lightning Fast (6★ level 1), Triple Gestalt from a 7★ level 120 passive
  const lightningFast = skill('800411', { rarity: 6, level: 1 });
  const doubleGestalt = skill('unlocked1', { unlockedBy: ['800411'] });
  const tripleGestaltPassive = skill('239095', { rarity: 7, level: 120 });
  const tripleGestalt = skill('unlocked2', { unlockedBy: ['239095'] });
  const fromUnknown = skill('unlocked3', { unlockedBy: ['999'] });
  const chained = skill('unlocked4', { unlockedBy: ['unlocked1'] });
  const skills = {
    actives: [lightningFast, doubleGestalt, tripleGestalt, fromUnknown, chained],
    magics: [],
    passives: [tripleGestaltPassive],
  };

  it('keeps a skill given by a learned skill, follows chains, leaves out the rest', () => {
    const at6 = learnedSkills(skills, 6, 100);
    expect(at6.actives.map((s) => s.name)).toEqual(['800411', 'unlocked1', 'unlocked4']);
    expect(at6.passives).toEqual([]);
  });

  it('keeps the skill of a 7★ passive at 7★ level 120', () => {
    expect(learnedSkills(skills, 7, 120).actives.map((s) => s.name)).toContain('unlocked2');
  });

  it('does not loop on skills that give each other', () => {
    const a = skill('a', { unlockedBy: ['b'] });
    const b = skill('b', { unlockedBy: ['a'] });
    expect(learnedSkills({ actives: [a, b], magics: [], passives: [] }, 6, 100).actives).toEqual([]);
  });
});
