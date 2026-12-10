import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DataStorage } from '../../../../core/builder/data-storage';
import type { ServerContext } from '../../../shared/services/server-context';
import type { StaticData } from '../../../shared/services/static-data';
import type { Toast } from '../../../shared/services/toast';
import { BuilderState, type BuilderUnit } from './builder-state';
import { UnitLoader } from './unit-loader';

const BASE = '401013807';
const SHIFTED = '401013817';

/** 2B -Neo Vision- as the game data has it: the base form and its Brave Shift form (`public/ALL/unitsWithPassives.json`). */
function setup(ids: string[] = [BASE, SHIFTED]) {
  const all: Record<string, BuilderUnit> = JSON.parse(readFileSync(join(process.cwd(), 'public/ALL/unitsWithPassives.json'), 'utf8'));
  const s = new BuilderState({} as unknown as ServerContext);
  s.units.set(Object.fromEntries(ids.map((id) => [id, all[id]])));
  // the skills are not part of this test: a unit without any
  const staticData = { get: async () => ({ skills: [], actives: [], magics: [], passives: [], lb: { name: 'LB', effects: [] } }) } as unknown as StaticData;
  const toast = { show: () => undefined } as unknown as Toast;
  const dataStorage = { setUnitBuild: () => undefined } as unknown as DataStorage;
  return { s, loader: new UnitLoader(s, staticData, toast, dataStorage) };
}

describe('UnitLoader.braveShift', () => {
  it('shows the other form: the unit, the list selection and the stats at the default level, over level and EX', async () => {
    const { s, loader } = setup();
    await loader.choose(BASE);
    expect(s.unit()?.name).toBe('2B -Neo Vision-');
    expect(s.hasBraveShift()).toBe(true);
    expect(s.build().getStat('hp')).toBe(7023);
    // starts from the highest over level (10% of the maximum stats) and EX awakening of the unit, as the old page did
    expect(s.build().exAwakeningLevel).toBe(3);
    expect(s.exLevel()).toBe('3');

    loader.braveShift();

    expect(s.unit()?.name).toBe('2B -Neo Vision- BS');
    expect(s.unitId()).toBe(SHIFTED);
    expect(s.build().level).toBe(120);
    expect(s.level()).toBe('120');
    expect(s.exLevel()).toBe('3');
    expect(s.build().getStat('hp')).toBe(7445);
  });

  it('comes back to the first form with its stats', async () => {
    const { s, loader } = setup();
    await loader.choose(BASE);
    loader.braveShift();
    loader.braveShift();

    expect(s.unit()?.name).toBe('2B -Neo Vision-');
    expect(s.unitId()).toBe(BASE);
    expect(s.build().getStat('hp')).toBe(7023);
  });

  // what the EX awakening select does (UnitPanel.setExLevel)
  const setEx = (s: BuilderState, level: number) => {
    s.exLevel.set(String(level));
    s.build().setExAwakeningLevel(level);
    s.refresh();
  };

  it('changes the stats with the EX awakening, from EX+0 to the highest', async () => {
    const { s, loader } = setup();
    await loader.choose(BASE);
    const hp = [0, 1, 2, 3].map((level) => {
      setEx(s, level);
      return s.build().getStat('hp');
    });
    expect(hp).toEqual([5518, 6170, 6672, 7023]);
  });

  it('keeps the EX awakening chosen when the form is switched, in both forms', async () => {
    const { s, loader } = setup();
    await loader.choose(BASE);
    setEx(s, 1);
    loader.braveShift();
    expect(s.exLevel()).toBe('1');
    expect(s.build().getStat('hp')).toBe(5400 + 540 + 652);
    setEx(s, 2);
    loader.braveShift();
    expect(s.exLevel()).toBe('2');
    expect(s.build().getStat('hp')).toBe(5017 + 501 + 652 + 502);
  });

  it('applies the level chosen for an enhancement of the unit', async () => {
    const { s, loader } = setup(['100000102']); // Rain
    await loader.choose('100000102');
    expect(s.unit()?.enhancementLevels).toEqual([2]);
    await loader.setEnhancement(0, 0);
    expect(s.unit()?.enhancementLevels).toEqual([0]);
    await loader.setEnhancement(0, 1);
    expect(s.unit()?.enhancementLevels).toEqual([1]);
  });

  it('gives a 6★ or 7★ form its own rarity, not the NV the data writes on it', async () => {
    const { s, loader } = setup(['100005905', '100005927']); // Aileen and its Brave Shift form
    s.forceTmrAbility.set(true);
    await loader.choose('100005905-7');
    expect(s.unit()?.max_rarity).toBe('7');
    expect(s.showLevel()).toBe(true);
    expect(s.forceTmrAbility()).toBe(true);
    await loader.choose('100005905-6');
    expect(s.unit()?.max_rarity).toBe('6');
    expect(s.level()).toBe('100'); // the top of 6★
    expect(s.forceTmrAbility()).toBe(false);
  });

  it('loads a unit at a rarity under its max: the stats and passives of that rarity', async () => {
    const { s, loader } = setup(['100004604']); // Chizuru, 4★ to 6★
    s.unitsWithSkills.set('100004604', JSON.parse(readFileSync(join(process.cwd(), 'public/ALL/unit/100004604.json'), 'utf8')));
    await loader.choose('100004604-4');
    expect(s.unit()?.max_rarity).toBe('4');
    expect(s.unit()?.stats.maxStats.atk).toBe(92);
    expect(s.unit()?.skills).toEqual([{ 'atk%': 20, levelCondition: 6 }]);
    expect(s.level()).toBe('60');
    expect(s.unitWithSkills()!.lb.name).toBe('Skysplitter'); // the 4★ LB, not Phantom Blade
    expect(s.unitWithSkills()!.lb.maxEffects[0].effect!.damage!.coef).toBe(3.3);
    const names = s.unitWithSkills()!.actives.map((a) => a.name);
    expect(names).toContain('Light Shell'); // 4★, level 31
    expect(names).not.toContain('Nonpareil'); // 5★
    expect(names).not.toContain('Phantom Shadow'); // 6★
    // at level 20: the stats of the game curve (30 + (92 - 30) × 32%), and no skill learned after it
    s.build().level = 20;
    s.tick.update((n) => n + 1);
    expect(s.build().stats.atk).toBe(49);
    expect(s.unitWithSkills()!.actives.map((a) => a.name)).not.toContain('Light Shell');
    await loader.choose('100004604-5');
    expect(s.unit()?.stats.maxStats.atk).toBe(120);
    expect(s.unit()?.enhancementLevels).toEqual([2]); // High Tide is a 5★ passive
  });

  it('loads an NV unit at its base rarity, without the NV passives', async () => {
    const { s, loader } = setup(['100000315', '100000337']); // Dark Fina and its Brave Shift form
    await loader.choose('100000315-5');
    expect(s.unit()?.max_rarity).toBe('5');
    expect(s.unit()?.stats.maxStats.atk).toBe(88);
    expect(s.level()).toBe('80'); // the top of 5★
  });

  it('does not add the skills of the enhancements of the other form again at each choice', async () => {
    const { s, loader } = setup(['100000315', '100000337']); // Dark Fina and its Brave Shift form
    await loader.choose('100000315');
    const skills = s.build().getBraveshift()!.unit!.skills.length;
    await loader.choose('100000315');
    await loader.choose('100000315');
    expect(s.build().getBraveshift()!.unit!.skills.length).toBe(skills);
  });
});
