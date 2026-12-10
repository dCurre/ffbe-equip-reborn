import { describe, expect, it } from 'vitest';
import { oldLinkToData, sharedEsper, shortLinkToData, stateData, type SharedUnit } from './state-hash';
import type { CoreEsper } from '../../../../core/builder/build-types';
import type { BuilderUnit } from './builder-state';

describe('state hash', () => {
  const units = {
    '206000121': { id: '206000121', max_rarity: '5' },
    '206000125': { id: '206000125', max_rarity: '7' },
  } as unknown as Record<string, BuilderUnit>;

  it('reads the short link format', () => {
    const { data, error } = shortLinkToData(
      [
        [206000127, 120, [540, 90, 0, 40, 65, 40]],
        [13, 2],
        [310001700, 0, 403044500],
      ],
      units,
    );
    expect(error).toBeUndefined();
    const unit = data!.units![0];
    expect(unit.id).toBe('206000125');
    expect(unit.level).toBe(120);
    expect(unit.pots).toEqual({ hp: 540, mp: 90, atk: 0, def: 40, mag: 65, spr: 40 });
    expect(unit.items).toEqual([
      { id: '310001700', slot: 0, pinned: false },
      { id: '403044500', slot: 2, pinned: false },
    ]);
    expect(data!.itemSelector!.additionalFilters).toEqual([]);
  });

  it('refuses an unknown unit', () => {
    expect(shortLinkToData([[999999927, 120, [0, 0, 0, 0, 0, 0]], [1, 1], []], units).error).toBe('Unknown unit id');
  });

  it('reads the oldest link format', () => {
    const data = oldLinkToData(
      {
        unit: '2060001',
        rarity: 7,
        goal: 'physicalDamage',
        enemyRaces: ['beast'],
        equipmentToUse: 'all',
        excludePremium: true,
      },
      (goal) => `goal:${goal}`,
    );
    expect(data.units![0].goal).toBe('goal:physicalDamage');
    expect(data.monster!.races).toEqual(['beast']);
    expect(data.itemSelector).toEqual({ mainSelector: 'all', additionalFilters: ['excludePremium'] });
  });

  it('writes the version 2 data', () => {
    const data = stateData([{ id: '1' } as SharedUnit], { races: [] }, 'all', ['excludePremium']);
    expect(data).toEqual({
      version: 2,
      units: [{ id: '1' }],
      monster: { races: [] },
      itemSelector: { mainSelector: 'all', additionalFilters: ['excludePremium'] },
    });
  });

  it('keeps an owned Esper and one from a link in the link, not a game Esper', () => {
    const stats = { hp: 7000, mp: 4500, atk: 7480, def: 5430, mag: 3880, spr: 3995 };
    const owned = { name: 'Ifrit', id: 'Ifrit', rarity: 3, level: 60, selectedSkills: ['1_0'], ...stats } as CoreEsper;
    const fromOwned = sharedEsper(owned)!;
    expect(fromOwned.selectedSkills).toBeUndefined();
    expect(fromOwned.buildLink).toMatch(/espers\?o#Ifrit\|3\|60\|/);
    // reopened from that link or a saved team: no nodes, the same board link
    const reopened = sharedEsper({ ...fromOwned, maxLevel: 3 })!;
    expect(reopened).toEqual({ ...fromOwned, resist: [] });
    expect(sharedEsper({ name: 'Ifrit', id: 'Ifrit', maxLevel: 3, buildLink: 'espers#Ifrit|3|60|ff', ...stats })).toBeUndefined();
    expect(sharedEsper(undefined)).toBeUndefined();
  });
});
