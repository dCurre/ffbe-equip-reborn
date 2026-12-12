import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import espers from '../../../../../public/ALL/espers.json';
import { calculateBuildValueWithFormula } from '../../../../core/builder/damage-calculation';
import type { CoreEsper, BuildItem } from '../../../../core/builder/build-types';
import type { DataStorage } from '../../../../core/builder/data-storage';
import { EnemyStats } from '../../../../core/builder/enemy-stats';
import { addInvolvedStats } from '../../../../core/builder/involved-stats';
import { formulaFromSkill } from '../../../../core/formula/formula-parser';
import type { ServerContext } from '../../../shared/services/server-context';
import type { StaticData } from '../../../shared/services/static-data';
import type { Toast } from '../../../shared/services/toast';
import { esperSkills, type EsperSummon } from '../../espers/esper-model';
import { BuilderState, type BuilderUnit } from './builder-state';
import { UnitLoader } from './unit-loader';

// The evocation damage measured in game (2026-12-11): Scorn of the Intangir, Esper level 60 with the 3 star evocation. The
// game shows one hit with a variance of a multiple of 0.01 (0.85 to 1.00), so the maximum times that variance is the hit. Two of
// the seven hits are 1 off (the game rounds a little differently): the tolerance is 2.
const UNIT = '401013807';
const SIREN = { name: 'Siren', hp: 5400, mp: 6240, atk: 4235, def: 4680, mag: 6175, spr: 6175, rarity: 3, level: 60 };
const IFRIT = { name: 'Ifrit', hp: 7000, mp: 4500, atk: 7480, def: 5430, mag: 3880, spr: 3995, rarity: 3, level: 60 };

async function build(esper: CoreEsper, items: BuildItem[]) {
  const all: Record<string, BuilderUnit> = JSON.parse(readFileSync(join(process.cwd(), 'public/ALL/unitsWithPassives.json'), 'utf8'));
  const s = new BuilderState({} as unknown as ServerContext);
  s.units.set({ [UNIT]: all[UNIT] });
  const staticData = { get: async () => ({ skills: [], actives: [], magics: [], passives: [], lb: { name: 'LB', effects: [] } }) } as unknown as StaticData;
  const loader = new UnitLoader(s, staticData, { show: () => undefined } as unknown as Toast, { setUnitBuild: () => undefined } as unknown as DataStorage);
  await loader.choose(UNIT);
  const unitBuild = s.build();
  const summon = esperSkills(esper, undefined, (espers.find((e) => e.id === esper.name)!.summon ?? []) as EsperSummon[])[0];
  unitBuild.formula = formulaFromSkill({ id: String(summon.id), name: summon.name, effects: summon.effects })!;
  unitBuild.involvedStats = [];
  addInvolvedStats(unitBuild.formula, unitBuild);
  items.forEach((item, slot) => (unitBuild.build[slot] = item));
  return unitBuild;
}

const enemy = (def: number, spr: number, races: string[] = ['beast'], fireImperil = 0) =>
  new EnemyStats(races, 100, 100, def, spr, { fire: 0, water: 0 }, { atk: 0, def: 0, mag: 0, spr: 0 }, { atk: 0, def: 0, mag: 0, spr: 0 }, { atk: 100, def: 100, mag: 100, spr: 100 }, { fire: fireImperil, water: 0 }, null);

async function hit(esper: CoreEsper, items: BuildItem[], target: EnemyStats, variance: number): Promise<number> {
  const unitBuild = await build(esper, items);
  const max = calculateBuildValueWithFormula(unitBuild.build, unitBuild, target, unitBuild.formula!, 'max').max;
  return Math.floor(max * variance + 1e-6);
}

const near = (value: number, observed: number, tolerance = 2): void => expect(Math.abs(value - observed)).toBeLessThanOrEqual(tolerance);

describe('the damage of an Esper summon, as the game shows it', () => {
  const intangirSpr = () => enemy(80, 35);

  it('a magical summon: the power is rounded down, the boosts of the unit are added', async () => {
    near(await hit(SIREN as CoreEsper, [{ evokeDamageBoost: { all: 60 } } as BuildItem], intangirSpr(), 0.89), 385833);
    near(await hit(SIREN as CoreEsper, [{ evokeDamageBoost: { all: 110 } } as BuildItem], intangirSpr(), 0.88), 500716);
    near(await hit(SIREN as CoreEsper, [], intangirSpr(), 0.85), 230307);
  });

  it('EVO MAG is inside the square', async () => {
    near(await hit(SIREN as CoreEsper, [{ evoMag: 50 } as BuildItem], intangirSpr(), 0.99), 603541);
  });

  it('the killers of the equipment do nothing', async () => {
    const killer = { killers: [{ name: 'beast', physical: 50, magical: 50 }] } as BuildItem;
    near(await hit(SIREN as CoreEsper, [killer], intangirSpr(), 0.96), 260112);
  });

  // the engine rounds the power down for both kinds (owner's choice): the physical hits of the game are 0.6% higher, they are not rounded
  it('a physical summon: the Esper killers do nothing, the weakness counts (within 1%)', async () => {
    near(await hit({ ...IFRIT, limitKillers: [{ name: 'beast', physical: 20, magical: 20 }] } as CoreEsper, [], enemy(80, 35), 0.89), 118729, 1200);
    near(await hit(IFRIT as CoreEsper, [], enemy(80, 35, ['beast'], 120), 0.87), 255334, 2600);
  });
});
