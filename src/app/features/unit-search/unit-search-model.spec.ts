import {
  defaultState,
  filterUnits,
  hasSearch,
  prepareUnitSearch,
  rarityPairs,
  sameSearch,
  SearchContext,
  SearchUnit,
  skillsToDisplay,
  SkillUnit,
  sortResults,
  stateFromHash,
  stateToHash,
} from './unit-search-model';

const emptyAreas = () => ({ SELF: {}, ST: {}, AOE: {} });

const searchUnit = (id: string, extra: Partial<SearchUnit> = {}): SearchUnit => ({
  id,
  game_id: 11001,
  minRarity: '3',
  maxRarity: '5',
  equip: ['sword', 'hat'],
  passives: {},
  actives: emptyAreas(),
  lb: emptyAreas(),
  counter: emptyAreas(),
  ...extra,
});

const skillUnit = (id: string, name: string, extra: Partial<SkillUnit> = {}): SkillUnit => ({
  id,
  name,
  min_rarity: '3',
  max_rarity: '5',
  sex: 'male',
  equip: [],
  stats: { maxStats: {}, pots: {} },
  actives: [],
  passives: [],
  magics: [],
  lb: { name: 'Burst', minEffects: [], maxEffects: [] },
  ...extra,
});

const rain = searchUnit('1', { passives: { physicalKillers: { beast: 50 } } });
const fina = searchUnit('2', {
  actives: { ...emptyAreas(), ST: { imperil: { fire: 100 } } },
  equip: ['sword'],
  game_id: 11002,
});
const sakura = searchUnit('3', { passives: { physicalKillers: { beast: 100 } }, minRarity: '5' });

const units = {
  '1': skillUnit('1', 'Rain'),
  '2': skillUnit('2', 'Fina'),
  '3': skillUnit('3', 'Sakura'),
};
const context = (owned?: SearchContext['owned']): SearchContext => ({
  searchUnits: [rain, fina, sakura],
  units,
  released: { '1': {}, '2': {}, '3': {} },
  owned,
});
const ids = (state = defaultState(), ctx = context()) => filterUnits(state, ctx).map((r) => r.unit.id);

describe('unit search', () => {
  it('keeps the units of the versions asked, also through a link', () => {
    const ctx = { ...context(), units: { ...units, '2': skillUnit('2', 'Fina', { server: 'JP' }), '3': skillUnit('3', 'Sakura', { server: 'Offline' }) } };
    const state = defaultState();
    state.types = ['sword'];
    expect(ids(state, ctx)).toEqual(['1', '2', '3']);
    state.versions = ['GL', 'Offline'];
    expect(ids(state, ctx)).toEqual(['1', '3']);
    expect(stateFromHash(stateToHash(state)).versions).toEqual(['GL', 'Offline']);
    expect(stateFromHash(stateToHash(defaultState())).versions).toEqual([]);
  });

  it('keeps the unit picked and its rarity through a link, without searching again', () => {
    const state = { ...defaultState(), unit: '2', form: '5' };
    expect(stateFromHash(stateToHash(state))).toMatchObject({ unit: '2', form: '5' });
    expect(sameSearch(state, { ...state, unit: '3', form: '' })).toBe(true);
  });

  it('shows nothing until something is asked', () => {
    expect(hasSearch(defaultState())).toBe(false);
    const state = defaultState();
    state.types = ['sword'];
    expect(hasSearch(state)).toBe(true);
  });

  it('keeps the units that have all the equipment types', () => {
    const state = defaultState();
    state.types = ['sword', 'hat'];
    expect(ids(state)).toEqual(['1', '3']);
  });

  it('filters by rarity', () => {
    const state = defaultState();
    state.baseRarity = ['5'];
    expect(ids(state)).toEqual(['3']);
  });

  it('filters by role, any of the roles chosen', () => {
    const ctx = {
      ...context(),
      units: {
        ...units,
        '1': skillUnit('1', 'Rain', { roles: ['physicalTank', 'support'] }),
        '2': skillUnit('2', 'Fina', { roles: ['healer'] }),
      },
    };
    const state = defaultState();
    state.roles = ['physicalTank'];
    expect(hasSearch(state)).toBe(true);
    expect(ids(state, ctx)).toEqual(['1']);
    state.roles = ['healer', 'support'];
    expect(ids(state, ctx)).toEqual(['1', '2']);
  });

  it('keeps the NV+ units apart from the NV ones', () => {
    const nv = searchUnit('4', { maxRarity: 'NV' });
    const nvPlus = searchUnit('5', { maxRarity: 'NV', nvPlus: true });
    const ctx = {
      ...context(),
      searchUnits: [rain, nv, nvPlus],
      units: { ...units, '4': skillUnit('4', 'Nv'), '5': skillUnit('5', 'NvPlus') },
      released: { '1': {}, '4': {}, '5': {} },
    };
    const state = defaultState();
    state.maxRarity = ['NV+'];
    expect(ids(state, ctx)).toEqual(['5']);
    state.maxRarity = ['NV'];
    expect(ids(state, ctx)).toEqual(['4']);
    expect(rarityPairs(ctx.searchUnits, ctx.released)).toEqual([
      ['3', '5'],
      ['3', 'NV'],
      ['3', 'NV+'],
    ]);
  });

  it('filters by killer and sorts the best first', () => {
    const state = defaultState();
    state.criteria.physicalKillers.values = ['beast'];
    expect(sortResults(filterUnits(state, context()), state).map((r) => r.unit.id)).toEqual(['3', '1']);
  });

  it('looks into the skill types and target areas of the filter', () => {
    const state = defaultState();
    state.criteria.imperils.values = ['fire'];
    expect(ids(state)).toEqual(['2']);
    state.criteria.imperils.targetAreaTypes = ['SELF'];
    expect(ids(state)).toEqual([]);
  });

  it('is the same search when only the opened skills change', () => {
    const state = defaultState();
    expect(sameSearch(state, { ...state, fullyDisplayedUnits: ['1'] })).toBe(true);
    expect(sameSearch(state, { ...state, searchText: 'fire' })).toBe(false);
  });

  it('needs the threshold', () => {
    const state = defaultState();
    state.criteria.physicalKillers.values = ['beast'];
    state.criteria.physicalKillers.threshold = 80;
    expect(ids(state)).toEqual(['3']);
  });

  it('keeps the owned units only on request', () => {
    const state = defaultState();
    state.types = ['sword'];
    state.onlyOwned = true;
    expect(ids(state, context({ '2': { number: 1 } }))).toEqual(['2']);
    // logged out: the saved choice keeps every unit
    expect(ids(state, context()).length).toBeGreaterThan(1);
  });

  it('keeps the units of the chosen series', () => {
    const state = defaultState();
    state.series = ['11002'];
    expect(ids(state)).toEqual(['2']);
  });

  it('keeps the units that chain with the family', () => {
    const chaining = searchUnit('4', { actives: { ...emptyAreas(), ST: { chain: ['BS'] } } });
    const ctx = {
      ...context(),
      searchUnits: [rain, chaining],
      units: { ...units, '4': skillUnit('4', 'Chainer') },
      released: { '1': {}, '4': {} },
    };
    const state = defaultState();
    state.skillFilter.chainFamily = 'BS';
    expect(ids(state, ctx)).toEqual(['4']);
  });

  it('keeps a unit whose multicast of any magic casts its chaining magics (Livid Shantotto: Chainspell)', () => {
    const chaining = searchUnit('4', { actives: { ...emptyAreas(), ST: { chain: ['CW'] } } });
    const shantotto = skillUnit('4', 'Livid Shantotto', {
      passives: [
        { id: 'p1', name: 'Chainspell', effects: [{ desc: '', effect: { multicast: { time: 3, type: ['magic'] } } }] },
      ],
      magics: [{ id: 'm1', name: 'Flare II', magic: 'black', chainFamily: 'CW', effects: [] }],
    });
    const ctx = {
      ...context(),
      searchUnits: [rain, chaining],
      units: { ...units, '4': shantotto },
      released: { '1': {}, '4': {} },
    };
    const state = defaultState();
    state.skillFilter.chainFamily = 'CW';
    state.skillFilter.multicastCount = 3;
    expect(ids(state, ctx)).toEqual(['4']);
  });

  it('does not cast black magics with a multicast of white magic (Folka)', () => {
    const chaining = searchUnit('4', { actives: { ...emptyAreas(), ST: { chain: ['BS'] } } });
    const folka = skillUnit('4', 'Folka', {
      passives: [
        {
          id: 'p1',
          name: 'Dual White Magic',
          effects: [{ desc: '', effect: { multicast: { time: 2, type: ['whiteMagic'] } } }],
        },
      ],
      magics: [{ id: 'm1', name: 'Fira', magic: 'black', chainFamily: 'BS', effects: [] }],
    });
    const ctx = { ...context(), searchUnits: [chaining], units: { ...units, '4': folka }, released: { '4': {} } };
    const state = defaultState();
    state.skillFilter.chainFamily = 'BS';
    state.skillFilter.multicastCount = 2;
    expect(ids(state, ctx)).toEqual([]);
  });

  it('searches the text of the skills of the unit', () => {
    const withSkill = skillUnit('1', 'Rain', {
      actives: [{ id: 's1', name: 'Slash', effects: [{ desc: 'Increase LB Gauge by 2 to all allies', effect: null }] }],
    });
    prepareUnitSearch({ '1': withSkill });
    const ctx = { ...context(), units: { ...units, '1': withSkill } };
    const state = defaultState();
    state.searchText = 'lb gauge by * to all allies';
    expect(ids(state, ctx)).toEqual(['1']);
  });

  it('shows the skills that match, and all of them when asked', () => {
    const unit = skillUnit('1', 'Rain', {
      actives: [
        { id: 's1', name: 'Slash', effects: [{ desc: 'Hits hard', effect: { imperil: { fire: 100 }, area: 'ST' } }] },
        { id: 's2', name: 'Guard', effects: [{ desc: 'Defends', effect: null }] },
      ],
    });
    const state = defaultState();
    state.criteria.imperils.values = ['fire'];
    expect(skillsToDisplay(unit, state)).toEqual(['s1']);
    state.fullyDisplayedUnits = ['1'];
    expect(skillsToDisplay(unit, state)).toEqual(['s1', 's2', 'lb']);
  });

  it('shows the skills with an imperil of an asked weapon, alone or in a list, at the threshold', () => {
    const imperil = (id: string, weaponType: string | string[], value: number) => ({
      id,
      name: id,
      effects: [{ desc: id, effect: { weaponImperil: { weaponType, value }, area: 'ST' } }],
    });
    const unit = skillUnit('1', 'Rain', {
      actives: [imperil('s1', 'spear', 30), imperil('s2', ['sword', 'spear'], 25), imperil('s3', 'gun', 50)],
    });
    const state = defaultState();
    state.criteria.weaponImperils.values = ['spear'];
    expect(skillsToDisplay(unit, state)).toEqual(['s1', 's2']);
    state.criteria.weaponImperils.threshold = 30;
    expect(skillsToDisplay(unit, state)).toEqual(['s1']);
    state.criteria.weaponImperils.values = ['sword'];
    state.criteria.weaponImperils.threshold = 20;
    expect(skillsToDisplay(unit, state)).toEqual(['s2']);
  });

  it('writes the filters in the URL and reads them back', () => {
    const state = defaultState();
    state.criteria.elements.values = ['fire'];
    state.criteria.elements.threshold = 20;
    state.searchText = 'rain';
    state.types = ['sword'];
    state.baseRarity = ['5'];
    state.series = ['10001'];
    state.roles = ['physicalTank'];
    const back = stateFromHash(stateToHash(state));
    expect(back.criteria.elements).toEqual(state.criteria.elements);
    expect(back).toMatchObject({
      searchText: 'rain',
      types: ['sword'],
      baseRarity: ['5'],
      series: ['10001'],
      roles: ['physicalTank'],
    });
    expect(stateFromHash('not base 64').criteria.elements.values).toEqual([]);
  });

  it('keeps a Japanese search text in the URL, and reads the older Latin-1 links', () => {
    const state = defaultState();
    state.searchText = 'たまねぎ剣士';
    expect(stateFromHash(stateToHash(state)).searchText).toBe('たまねぎ剣士');
    expect(stateFromHash(window.btoa(JSON.stringify({ searchText: 'Pokémon' }))).searchText).toBe('Pokémon');
  });

  it('leaves out the values of another kind of a link edited by hand', () => {
    const link = {
      baseRarity: '5',
      maxRarity: [7, 'NV', null],
      roles: ['physicalTank', 1],
      elements: { values: 'fire', threshold: 'x' },
      skillFilter: 3,
    };
    const state = stateFromHash(window.btoa(JSON.stringify(link)));
    expect(state.baseRarity).toEqual([]);
    expect(state.maxRarity).toEqual(['7', 'NV']);
    expect(state.roles).toEqual(['physicalTank']);
    expect(state.criteria.elements).toEqual(defaultState().criteria.elements);
    expect(state.skillFilter).toEqual(defaultState().skillFilter);
  });
});
