import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { StaticData } from '../../shared/services/static-data';
import type { SkillEntry } from '../../../core/skill-data';
import { latestUpgrades, levelChoices } from './latest-upgrades';
import { effectAmounts, matchedValues } from './matched-values';
import { UnitSearch } from './unit-search';
import { defaultState, matchesEffect, SearchUnit } from './unit-search-model';

const unit = {
  id: '1',
  passives: { elementalResist: { fire: 30 } },
  actives: { AOE: { imperil: { fire: 120 } }, ST: { imperil: { fire: 150 } } },
  lb: { AOE: { imperil: { fire: 140 }, statsBuff: { atk: 0 } } },
  counter: {},
} as unknown as SearchUnit;

describe('matchedValues', () => {
  it('takes the highest amount of each value in the skills and targets looked into', () => {
    const state = defaultState();
    state.criteria.imperils.values = ['fire', 'ice'];
    state.criteria.elements.values = ['fire'];
    expect(matchedValues(unit, state)).toEqual([
      { key: 'imperils', value: 'fire', amount: 150, skillType: 'actives', area: 'ST' },
      { key: 'elements', value: 'fire', amount: 30, skillType: 'passives', area: undefined },
    ]);
    state.criteria.imperils.targetAreaTypes = ['AOE'];
    expect(matchedValues(unit, state)[0]).toMatchObject({ amount: 140, skillType: 'lb', area: 'AOE' });
  });
});

describe('effectAmounts', () => {
  it('takes the amounts of the asked values, the ones of the skills cast too', () => {
    const state = defaultState();
    state.criteria.imperils.values = ['fire'];
    state.criteria.physicalKillers.values = ['demon'];
    const cast = { id: '2', name: 'Cast', effects: [{ effect: { imperil: { fire: 80, ice: 90 } } }] };
    const lines = [
      { effect: { killers: [{ name: 'demon', physical: 100, magical: 50 }] } },
      { effect: { autoCastedSkill: cast } },
      { effect: null },
    ];
    expect(effectAmounts(lines, state)).toEqual([100, 80]);
  });
});

describe('latestUpgrades', () => {
  it('keeps the highest upgrade of a skill with its levels from the base, and every skill with no upgrade', () => {
    const skills = ['Blade +1', 'Blade', 'Blade +2', 'Fire', 'Fire'].map((name) => ({ name }));
    expect(latestUpgrades(skills).map(({ skill, levels }) => [skill.name, levels.map((l) => l.name)])).toEqual([
      ['Blade +2', ['Blade', 'Blade +1', 'Blade +2']],
      ['Fire', ['Fire']],
      ['Fire', ['Fire']],
    ]);
  });
});

describe('levelChoices', () => {
  const entry = (desc: string) => ({ desc, effect: {} }) as SkillEntry;
  const skill = (name: string, ...descs: string[]) => ({ name, effects: descs.map(entry) });
  // Blazing Soul of Rain: the fire resistance comes with the +1
  const soul = [
    skill('Blazing Soul', 'LB fill rate'),
    skill('Blazing Soul +1', 'LB fill rate', 'Fire resistance'),
    skill('Blazing Soul +2', 'LB fill rate', 'Fire resistance', 'MP regen'),
  ];

  it('enables every level and starts on the highest when nothing is searched', () => {
    const { choices, start } = levelChoices(
      soul.map((s) => ({ skill: s })),
      'Base',
      'none',
    );
    expect(choices.map((c) => [c.label, !!c.disabled])).toEqual([
      ['Base', false],
      ['+1', false],
      ['+2', false],
    ]);
    expect(start).toBe(2);
  });

  it('disables the levels with no effect the search keeps', () => {
    const only = (e: SkillEntry) => e.desc === 'Fire resistance';
    const { choices, start } = levelChoices(
      soul.map((s) => ({ skill: s, only })),
      'Base',
      'none',
    );
    expect(choices.map((c) => [c.disabled, c.tooltip])).toEqual([
      [true, 'none'],
      [false, '+1'],
      [false, '+2'],
    ]);
    expect(start).toBe(2);
  });

  it('starts on the highest level that matches, even when it is not the last one', () => {
    const only = (e: SkillEntry) => e.desc === 'LB fill rate';
    const levels = [skill('Old', 'LB fill rate'), skill('Old +1', 'MP regen')].map((s) => ({ skill: s, only }));
    expect(levelChoices(levels, 'Base', 'none').start).toBe(0);
  });

  it('disables nothing when no level matches (the skill is shown whole)', () => {
    const only = () => false;
    const { choices, start } = levelChoices(
      soul.map((s) => ({ skill: s, only })),
      'Base',
      'none',
    );
    expect(choices.some((c) => c.disabled)).toBe(false);
    expect(start).toBe(2);
  });
});

describe('matchesEffect', () => {
  it('keeps the lines of a skill that match the filters', () => {
    const state = defaultState();
    state.criteria.imperils.values = ['fire'];
    const imperil = { effect: { area: 'AOE', imperil: { fire: 100 } } };
    expect(matchesEffect(state, {}, imperil, 'actives')).toBe(true);
    expect(matchesEffect(state, {}, { effect: { area: 'AOE', break: { atk: 50 } } }, 'actives')).toBe(false);
  });
});

describe('UnitSearch', () => {
  it('says that the download failed, loads again, and puts the options of a filter under its choices', async () => {
    let fail = true;
    const get = (name: string): Promise<unknown> =>
      fail ? Promise.reject(new Error('offline')) : Promise.resolve(name === 'data' || name === 'unitSearch' ? [] : {});
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: StaticData, useValue: { get } }] });
    const fixture = TestBed.createComponent(UnitSearch);
    const page = fixture.nativeElement as HTMLElement;
    const click = async (selector: string): Promise<void> => {
      page.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    };
    await fixture.whenStable();
    expect(page.textContent).toContain('could not be downloaded');

    fail = false;
    await click('.retry');
    expect(page.querySelector('app-search-box')).not.toBeNull();

    // chaining follows rarity and role on the first tab
    expect(page.querySelector('.tab-content > :nth-child(3)')?.tagName).toBe('APP-CHAINING-PANEL');
    await click('[role="tab"]:nth-child(2)');
    await click('.tab-content > app-panel app-choice-group button');
    const panel = page.querySelector('.tab-content > app-panel')!;
    expect(panel.querySelector('.heading .options')).toBeNull();
    expect(panel.querySelector('.body > app-choice-group + .options')).not.toBeNull();
    expect(page.textContent).toContain('No unit matches these filters.');
    expect(page.querySelector('app-results-bar')?.textContent?.trim()).toBe('Show results (0)');
  });
  it('searches with the filters in their own column, the first panel of a tab open', async () => {
    const get = (name: string): Promise<unknown> => Promise.resolve(name === 'data' || name === 'unitSearch' ? [] : {});
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: StaticData, useValue: { get } }] });
    const fixture = TestBed.createComponent(UnitSearch);
    const page = fixture.nativeElement as HTMLElement;
    const click = async (selector: string): Promise<void> => {
      page.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    };
    await fixture.whenStable();
    expect(page.querySelector('app-search-bar app-search-box')).not.toBeNull();
    expect(page.querySelector<HTMLButtonElement>('.copy')!.disabled).toBe(true);

    // only the first panel of a tab is open at first
    const open = (): (string | null)[] =>
      [...page.querySelectorAll('.tab-content .fold')].map((button) => button.getAttribute('aria-expanded'));
    expect(open()).toEqual(['true', 'false', 'false', 'false', 'false', 'false']);
    await click('.tab-content .heading:not(:has(app-rarity-filter)) .fold[aria-expanded="false"]');
    expect(open()).toEqual(['true', 'true', 'false', 'false', 'false', 'false']);

    await click('[role="tab"]:nth-child(2)');
    await click('.tab-content > app-panel app-choice-group button');
    expect(page.querySelector('.options .row app-choice-group')).not.toBeNull();
    expect(page.querySelector<HTMLButtonElement>('.copy')!.disabled).toBe(false);
    expect(page.textContent).toContain('No unit matches these filters.');
  });

  it('shows the detail of the unit picked in the list, which a column sorts', async () => {
    const searchUnit = (id: string, fire: number, ice: number): unknown => ({
      id,
      maxRarity: 'NV',
      minRarity: 'NV',
      equip: [],
      passives: {},
      actives: { SELF: {}, ST: {}, AOE: { imperil: { fire, ice } } },
      lb: { SELF: {}, ST: {}, AOE: {} },
      counter: { SELF: {}, ST: {}, AOE: {} },
    });
    const skillUnit = (id: string, name: string): unknown => ({
      id,
      name,
      max_rarity: 'NV',
      roles: [],
      actives: [],
      passives: [],
      magics: [],
      lb: { name: 'LB', minEffects: [], maxEffects: [] },
    });
    const data: Record<string, unknown> = {
      data: [],
      unitSearch: [searchUnit('1', 100, 50), searchUnit('2', 60, 90)],
      unitsWithSkill: { 1: skillUnit('1', 'Ann'), 2: skillUnit('2', 'Bea') },
      releasedUnits: { 1: {}, 2: {} },
    };
    const get = (name: string): Promise<unknown> => Promise.resolve(data[name] ?? {});
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: StaticData, useValue: { get } }] });
    const fixture = TestBed.createComponent(UnitSearch);
    const page = fixture.nativeElement as HTMLElement;
    const click = async (selector: string): Promise<void> => {
      page.querySelector<HTMLElement>(selector)!.click();
      await fixture.whenStable();
    };
    const names = (): (string | undefined)[] =>
      [...page.querySelectorAll('app-unit-list .name')].map((name) => name.textContent?.trim());
    const detail = (): string => page.querySelector('app-unit-detail .unitName')!.textContent!.trim();
    await fixture.whenStable();
    await click('[role="tab"]:nth-child(3)');
    const imperils = [...page.querySelectorAll('.tab-content > app-panel')].find((panel) =>
      panel.querySelector('app-filter-heading')!.textContent!.includes('Imperils'),
    )!;
    for (const element of ['element-fire', 'element-ice']) {
      imperils.querySelector(`.img-${element}`)!.closest('button')!.click();
      await fixture.whenStable();
    }

    // the order of the search is the sum of the values, the first unit is in the detail
    expect(names()).toEqual(['Ann', 'Bea']);
    expect(detail()).toBe('Ann');
    expect(page.querySelector('.split.opened')).toBeNull();

    await click('app-unit-list .column:last-of-type');
    expect(names()).toEqual(['Bea', 'Ann']);

    await click('app-unit-list .row:last-of-type');
    expect(detail()).toBe('Ann');
    expect(page.querySelector('.split.opened')).not.toBeNull();
    await click('.back');
    expect(page.querySelector('.split.opened')).toBeNull();
  });
});
