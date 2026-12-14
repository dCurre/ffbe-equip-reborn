import { describe, expect, it } from 'vitest';
import { leaderBoost, type LeaderSkill } from './leader-skill.js';

// the skills as the game screens showed them (Lasswell NV, Fundamental Force NV+)
const spearsoul: LeaderSkill = {
  name: 'Spearsoul from the Past',
  effects: [
    { categories: ['Royal Arms'], atk: 1250, def: 200, mag: 1250, spr: 200 },
    { categories: ['Ice'], atk: 750, def: 200, mag: 750, spr: 200 },
  ],
};
const horizon: LeaderSkill = {
  name: 'Boundless Horizon',
  effects: [
    {
      categories: ['Clash of Wills'],
      atk: 900,
      def: 200,
      mag: 900,
      spr: 200,
      morale: { categories: ['Clash of Wills'], atk: 1000, def: 750, mag: 1000, spr: 750 },
    },
  ],
};

describe('leaderBoost', () => {
  it('gives the first effect that fits: a unit of two categories gets the highest', () => {
    expect(leaderBoost(spearsoul, ['Ice', 'Royal Arms'], false).atk).toBe(1250);
    expect(leaderBoost(spearsoul, ['Ice'], false).atk).toBe(750);
  });

  it('gives nothing to a unit outside the categories, or without a leader skill', () => {
    expect(leaderBoost(spearsoul, ['Fire'], false)).toEqual({});
    expect(leaderBoost(undefined, ['Ice'], false)).toEqual({});
  });

  it('asks for the required category too', () => {
    const both: LeaderSkill = {
      name: 'King of Destruction and Rebirth',
      effects: [
        { categories: ['Elite Soldiers'], requires: 'Fire', atk: 1700 },
        { categories: ['Elite Soldiers'], atk: 1500 },
      ],
    };
    expect(leaderBoost(both, ['Fire', 'Elite Soldiers'], false).atk).toBe(1700);
    expect(leaderBoost(both, ['Elite Soldiers'], false).atk).toBe(1500);
    expect(leaderBoost(both, ['Fire'], false)).toEqual({});
  });

  it('uses the morale boosts in a battle with morale', () => {
    expect(leaderBoost(horizon, ['Clash of Wills'], false)).toEqual({ atk: 900, def: 200, mag: 900, spr: 200 });
    expect(leaderBoost(horizon, ['Clash of Wills'], true)).toEqual({ atk: 1000, def: 750, mag: 1000, spr: 750 });
  });
});
