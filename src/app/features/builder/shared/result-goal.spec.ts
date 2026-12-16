import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculateBuildValueWithFormula } from '../../../../core/builder/damage-calculation';
import type { DataStorage } from '../../../../core/builder/data-storage';
import { EnemyStats } from '../../../../core/builder/enemy-stats';
import type { UnitBuild } from '../../../../core/builder/unit-build';
import type { ServerContext } from '../../../shared/services/server-context';
import type { StaticData } from '../../../shared/services/static-data';
import type { Toast } from '../../../shared/services/toast';
import { BuilderState, type BuilderUnit } from './builder-state';
import { defaultMonsterAttackFormula, formulaByGoal } from './goal';
import { damageModifier, resultStats } from './result-stats';
import { UnitLoader } from './unit-loader';

const UNIT = '401013807';
const enemy = () =>
  new EnemyStats(['bird'], 100, 100, 100, 100, {}, { atk: 0, def: 0, mag: 0, spr: 0 }, { atk: 0, def: 0, mag: 0, spr: 0 }, { atk: 100, def: 100, mag: 100, spr: 100 }, {}, defaultMonsterAttackFormula);

async function setup(): Promise<UnitBuild> {
  const all: Record<string, BuilderUnit> = JSON.parse(readFileSync(join(process.cwd(), 'public/ALL/unitsWithPassives.json'), 'utf8'));
  const s = new BuilderState({} as unknown as ServerContext);
  s.units.set({ [UNIT]: all[UNIT] });
  const staticData = { get: async () => ({ skills: [], actives: [], magics: [], passives: [], lb: { name: 'LB', effects: [] } }) } as unknown as StaticData;
  const loader = new UnitLoader(s, staticData, { show: () => undefined } as unknown as Toast, { setUnitBuild: () => undefined } as unknown as DataStorage);
  await loader.choose(UNIT);
  const build = s.build();
  build.involvedStats = ['atk', 'physicalKiller'];
  build.formula = formulaByGoal['physicalDamage'];
  build.build[0] = { id: 'w', name: 'Sword', type: 'sword', atk: 300, damageVariance: { min: 1, max: 1 } };
  return build;
}

describe('the value of the goal in the result', () => {
  it('is the one the search would find, and follows the items of the build', async () => {
    const build = await setup();
    // a value left by an old search must not be shown
    build.buildValue = { min: 1, avg: 1, max: 1 };
    const goalOf = (): number => resultStats(build, enemy(), 'max').damage.find((line) => line.kind === 'build' || line.kind === 'physical')!.value.max;

    const expected = calculateBuildValueWithFormula(build.build, build, enemy(), build.formula!, 'max').max;
    expect(goalOf()).toBe(expected);
    expect(expected).toBeGreaterThan(1);

    build.build[0] = null;
    const without = calculateBuildValueWithFormula(build.build, build, enemy(), build.formula!, 'max').max;
    expect(goalOf()).toBe(without);
    expect(without).toBeLessThan(expected);
  });

  it('takes off the damage resistance of the enemy', async () => {
    const build = await setup();
    const value = (physical: number, magical: number): number => {
      const foe = enemy();
      foe.damageResists = { physical, magical };
      return calculateBuildValueWithFormula(build.build, build, foe, build.formula!, 'max').max;
    };
    expect(value(25, 0)).toBeCloseTo(value(0, 0) * 0.75);
    expect(value(0, 25)).toBe(value(0, 0));
  });
});

describe('the modifier of the skill in the result', () => {
  const attack = (coef: number, mechanism = 'physical', more = {}) => ({ type: 'damage', value: { mechanism, coef, ...more } });
  const skill = (id: string, value: unknown) => ({ type: 'skill', id, name: id, value });

  it('is the one of each attack, with what the equipment and the stacks add', () => {
    const items = [{ skillEnhancement: { a: 1.5, allPhysicalAttacks: 0.5, allMagicalAttacks: 9 } }, null] as never;
    expect(damageModifier(skill('a', attack(5)) as never, items)).toEqual([{ text: '7x Physical', note: '2x from passives and equipment' }]);
    const both = { type: 'multicast', skills: [skill('b', attack(1.8, 'magical', { stack: 1 })), skill('c', attack(3, 'hybrid'))] };
    expect(damageModifier(both as never, [])).toEqual([
      { text: '1.8x Magical', note: '+1x per stack' },
      { text: '3x Hybrid', note: '' },
    ]);
    expect(damageModifier(attack(1) as never, [])).toEqual([]);
  });
});
