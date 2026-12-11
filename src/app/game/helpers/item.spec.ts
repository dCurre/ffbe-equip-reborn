import { isAccessAllowed } from '../components/item-access/item-access';
import { itemEffects } from './item-effects';
import { itemStats } from './item-stats';
import {
  buildSearchString,
  calculateValue,
  containsText,
  exclusiveHands,
  exclusiveUnitsShown,
  exclusiveUnitNames,
  filterItems,
  Item,
  searchTokens,
  sortItems,
  withExclusiveBonus,
} from './item';
import { cardsAsItems, VisionCard, withCardBonuses } from './vision-cards';

const units = {
  u1: { name: 'Rain', roles: ['attacker'], sex: 'male' },
  u2: { name: 'Fina', roles: ['healer'], sex: 'female' },
};

const item = (id: string, name: string, extra: Partial<Item> = {}): Item => ({
  id,
  name,
  type: 'sword',
  access: ['shop'],
  ...extra,
});

const sword = item('1', 'Sword of Test', { atk: 100, 'atk%': 10, element: ['fire'], tmrUnit: 'u1' });
const staff = item('2', 'Healing Staff', { mag: 80, type: 'staff', exclusiveUnits: ['u2'], access: ['event'] });
const hidden = item('3', 'Future Blade', { atk: 300, server: 'JP' });
for (const i of [sword, staff, hidden]) i.searchString = buildSearchString(i, units);

describe('item search', () => {
  it('splits a search in words, keeping the quoted text together', () => {
    expect(searchTokens('fire "single wielding" atk')).toEqual(['single wielding', 'fire', 'atk']);
    expect(searchTokens('  ')).toEqual([]);
  });

  it('looks into the name, the stats, the unit of the TMR and the access', () => {
    expect(buildSearchString(sword, units)).toContain('Rain');
    expect(containsText('sword rain', sword)).toBe(true);
    expect(containsText('atk+100', sword)).toBe(true);
    expect(containsText('rain healing', sword)).toBe(false);
  });

  it('names only the NV+ units of an EX ability, or their Japan version', () => {
    const nvUnits = {
      ...units,
      u3: { name: 'Clive', nvPlus: true },
      u4: { name: 'Akstar' },
      'jp-u4': { name: 'Akstar [JP]', nvPlus: true },
    };
    const ex = item('7', 'Swordsmanship', { type: 'materia', exAbility: true, exclusiveUnits: ['u1', 'u3', 'u4'] });
    expect(exclusiveUnitsShown(ex, nvUnits)).toEqual(['u3', 'jp-u4']);
    expect(exclusiveUnitsShown({ ...ex, exAbility: false }, nvUnits)).toEqual(['u1', 'u3', 'u4']);
    expect(containsText('rain', { ...ex, searchString: buildSearchString(ex, nvUnits) })).toBe(false);
  });

  it('lets a * stand for a number', () => {
    expect(containsText('atk+*', sword)).toBe(true);
    expect(containsText('atk+*%', sword)).toBe(true);
  });
});

describe('item search text and the effects shown', () => {
  const skill = { id: '1', name: 'Cure', icon: 'x', effects: [{ effect: null, desc: 'Heals' }, { effect: null, desc: 'Cures' }] };
  const rich = item('9', 'Rich Item', {
    evade: { physical: 10, magical: 20 },
    singleWielding: { atk: 10, accuracy: 5 },
    singleWieldingOneHanded: { def: 15, accuracy: 6 },
    dualWielding: { mag: 20 },
    oneWeaponMastery: { spr: 25 },
    chainMastery: 30,
    accuracy: 7,
    mpRefresh: 8,
    jumpDamage: 40,
    lbFillRate: 12,
    lbDamage: 13,
    lbPerTurn: { min: 1, max: 2 },
    evoMag: 14,
    esperStatsBonus: { all: { hp: 10 }, Ifrit: { hp: 5 } },
    drawAttacks: 50,
    guts: { chance: 50, ifHpOver: 60, time: 2 },
    evokeDamageBoost: { all: 5, Shiva: 10 },
    autoCastedSkills: [skill],
    startOfTurnSkills: [{ chance: 100, skill }],
  });
  const searchable = buildSearchString(rich, units);

  it('has, for every effect line made of text, the same text as the line shown', () => {
    const lines = itemEffects(rich).flatMap((effect) =>
      effect.kind === 'line' && effect.parts.every((part) => part.type === 'text')
        ? [effect.parts.map((part) => (part.type === 'text' ? part.text : '')).join('')]
        : [],
    );
    expect(lines.length).toBeGreaterThan(15);
    for (const text of lines) expect(searchable, text).toContain(text);
  });

  it('finds the skills cast at the start of the battle and of the turn by what is shown', () => {
    expect(searchable).toContain('Cast at start of battle or when revived: Cure: Heals, Cures');
    expect(searchable).toContain('Cast at start of turn: Cure: Heals, Cures');
  });

  it('finds the evade by the words of the page', () => {
    expect(containsText('"evade physical attacks"', { ...rich, searchString: searchable })).toBe(true);
  });
});

describe('item filters', () => {
  const all = [sword, staff, hidden];

  it('leaves out the JP items when asked, but not the owned ones', () => {
    expect(filterItems(all, { excludeJapan: true }).map((i) => i.id)).toEqual(['1', '2']);
    expect(filterItems(all, {}).map((i) => i.id)).toEqual(['1', '2', '3']);
    expect(filterItems(all, { excludeJapan: true, owned: { '3': 1 } }).map((i) => i.id)).toEqual(['1', '2', '3']);
  });

  it('leaves out the Exvius Offline items with the JP ones', () => {
    const offline = { ...sword, id: '4', server: 'Offline' };
    expect(filterItems([sword, offline], { excludeJapan: true }).map((i) => i.id)).toEqual(['1']);
  });

  it('keeps the items of the versions asked, and the owned JP and Exvius Offline ones', () => {
    const offline = { ...sword, id: '4', server: 'Offline' };
    const kept = (versions: string[], owned?: Record<string, number>) =>
      filterItems([...all, offline], { versions, owned }).map((i) => i.id);
    expect(kept(['GL'])).toEqual(['1', '2']);
    expect(kept(['JP', 'Offline'])).toEqual(['3', '4']);
    expect(kept(['GL'], { '4': 1 })).toEqual(['1', '2', '4']);
    expect(kept([])).toEqual(['1', '2', '3', '4']);
  });

  it('narrows the types to the EX abilities when asked', () => {
    const plain = item('8', 'Plain', { type: 'materia' });
    const ex = item('9', 'EX', { type: 'materia', exAbility: true });
    const kept = (types: string[]) => filterItems([sword, plain, ex], { types }).map((i) => i.id);
    expect(kept(['exAbility'])).toEqual(['9']);
    expect(kept(['materia', 'exAbility'])).toEqual(['9']);
    expect(kept(['materia'])).toEqual(['8', '9']);
    expect(kept(['sword', 'exAbility'])).toEqual([]);
  });

  it('keeps the items that have the stat, and sorts by its value', () => {
    const found = filterItems(all, { stat: 'atk' });
    expect(sortItems(found).map((i) => i.id)).toEqual(['3', '1']);
  });

  it('leaves the given items as they were', () => {
    filterItems(all, { stat: 'atk' });
    expect(all.some((i) => 'calculatedValue' in i)).toBe(false);
  });

  it('does not give a two-handed weapon every stat of the additional filter', () => {
    const bow = item('4', 'Long Bow', { special: ['twoHanded'], accuracy: 50 });
    const orb = item('5', 'Summoner Orb', { evoMag: 10, evokeDamageBoost: { all: 20 } });
    const ring = item('6', 'Aim Ring', { singleWielding: { accuracy: 25 } });
    const kept = (stat: string) => filterItems([bow, orb, ring], { additionalStats: [stat] }).map((i) => i.id);
    expect(kept('evoMag')).toEqual(['5']);
    expect(kept('evokeDamageBoost')).toEqual(['5']);
    expect(kept('accuracy')).toEqual(['4', '6']);
    expect(kept('twoHanded')).toEqual(['4']);
  });

  it('keeps for one hand only the weapons that are not two-handed', () => {
    const bow = item('4', 'Long Bow', { type: 'bow', special: ['twoHanded'] });
    const ring = item('5', 'Ring', { type: 'accessory' });
    expect(filterItems([sword, bow, ring], { additionalStats: ['oneHanded'] }).map((i) => i.id)).toEqual(['1']);
  });

  it('turns one hand off when two hands is chosen, and the other way round', () => {
    expect(exclusiveHands(['atk', 'oneHanded'], ['atk', 'oneHanded', 'twoHanded'])).toEqual(['atk', 'twoHanded']);
    expect(exclusiveHands(['twoHanded'], ['twoHanded', 'oneHanded'])).toEqual(['oneHanded']);
    expect(exclusiveHands(['atk', 'oneHanded'], ['oneHanded'])).toEqual(['oneHanded']);
  });

  it('filters by type, element and access', () => {
    expect(filterItems(all, { types: ['staff'] }).map((i) => i.id)).toEqual(['2']);
    expect(filterItems(all, { elements: ['fire'] }).map((i) => i.id)).toEqual(['1']);
    expect(filterItems(all, { elements: ['noElement'], excludeJapan: true }).map((i) => i.id)).toEqual(['2']);
    expect(filterItems(all, { accessToRemove: ['shop'] }).map((i) => i.id)).toEqual(['2']);
  });

  it('needs all the values with AND', () => {
    const both = item('4', 'Flame and Ice', { element: ['fire', 'ice'] });
    expect(filterItems([sword, both], { elements: ['fire', 'ice'] }).map((i) => i.id)).toEqual(['1', '4']);
    expect(filterItems([sword, both], { elements: ['fire', 'ice'], elementsAnd: true }).map((i) => i.id)).toEqual([
      '4',
    ]);
  });

  it('keeps the items a unit can use', () => {
    const rain = { id: 'u1', roles: ['attacker'], sex: 'male' };
    expect(filterItems(all, { unit: rain, excludeJapan: true }).map((i) => i.id)).toEqual(['1']);
  });

  it('needs one role of the item, or all of them for a version with the bonuses of each role', () => {
    const anyRole = item('4', 'Helm', { exclusiveRoles: ['physicalAttacker', 'magicalAttacker'] });
    const allRoles = item('5', 'Helm', { exclusiveRoles: ['physicalAttacker', 'magicalAttacker'], allRoles: true });
    const ids = (roles: string[]) => filterItems([anyRole, allRoles], { unit: { id: 'u1', roles } }).map((i) => i.id);
    expect(ids(['physicalAttacker'])).toEqual(['4']);
    expect(ids(['physicalAttacker', 'magicalAttacker'])).toEqual(['4', '5']);
  });

  it('keeps the ailments and killers of at least the % asked, inflicted or resisted', () => {
    const inflicts = item('7', 'Poison Dagger', { ailments: [{ name: 'poison', percent: 30 }] });
    const resists = item('8', 'Antidote Ring', { resist: [{ name: 'poison', percent: 100 }] });
    const killer = item('9', 'Dragon Lance', { killers: [{ name: 'dragon', physical: 50 }] });
    const ids = (query: Parameters<typeof filterItems>[1]) =>
      filterItems([inflicts, resists, killer], query).map((i) => i.id);
    expect(ids({ ailments: ['poison'] })).toEqual(['7', '8']);
    expect(ids({ ailments: ['poison'], ailmentsMin: 50 })).toEqual(['8']);
    expect(ids({ ailments: ['poison'], ailmentsFrom: ['inflict'] })).toEqual(['7']);
    expect(ids({ physicalKillers: ['dragon'], killersMin: 50 })).toEqual(['9']);
    expect(ids({ physicalKillers: ['dragon'], killersMin: 75 })).toEqual([]);
  });

  it('tells apart an imbued element from a resisted one, the % only for the resisted', () => {
    const shield = item('10', 'Flame Shield', { type: 'lightShield', resist: [{ name: 'fire', percent: 30 }] });
    const ids = (query: Parameters<typeof filterItems>[1]) => filterItems([sword, shield], query).map((i) => i.id);
    expect(ids({ elements: ['fire'] })).toEqual(['1', '10']);
    expect(ids({ elements: ['fire'], elementsFrom: ['imbue'] })).toEqual(['1']);
    expect(ids({ elements: ['fire'], elementsFrom: ['resist'] })).toEqual(['10']);
    expect(ids({ elements: ['fire'], elementsMin: 50 })).toEqual(['1']);
  });

  it('keeps only the owned items', () => {
    expect(filterItems(all, { onlyOwned: { '2': 1 } }).map((i) => i.id)).toEqual(['2']);
  });

  it('computes the value of a stat, with the % on the base stat', () => {
    expect(calculateValue(sword, 'atk')).toBe(100);
    expect(calculateValue(sword, 'atk', { baseStat: 200, percentageStat: true })).toBe(120);
  });

  it('puts the TMR of the unit first', () => {
    const list = [staff, sword];
    list.forEach((i) => (i.calculatedValue = 0));
    expect(sortItems(list, 'u1').map((i) => i.id)).toEqual(['1', '2']);
  });

  it('puts the Vision Card of the unit first', () => {
    const card = item('4', 'A Card', { type: 'visionCard', vc: ['u1', 'u9'] });
    card.calculatedValue = 0;
    staff.calculatedValue = 10;
    expect(sortItems([staff, card], 'u1').map((i) => i.id)).toEqual(['4', '2']);
    expect(sortItems([staff, card], 'u2').map((i) => i.id)).toEqual(['2', '4']);
  });

  it('puts the TMR of the other form of a Brave Shift unit first too, after the one of the form itself', () => {
    const list = [staff, sword];
    staff.calculatedValue = 10; // a better item, which only the TMR of the unit goes before
    sword.calculatedValue = 0;
    // the TMR (`tmrUnit`) is the one of u1: for the form u1-bs it is the TMR of the other form
    expect(sortItems(list, ['u1-bs', 'u1']).map((i) => i.id)).toEqual(['1', '2']);
    expect(sortItems(list, ['u1-bs']).map((i) => i.id)).toEqual(['2', '1']);
  });
});

describe('item stats, effects and access', () => {
  it('writes the stats of an item, one entry per stat', () => {
    expect(itemStats(sword).find((entry) => entry.stat === 'atk')?.text).toBe('atk+100, atk+10%');
  });

  it('crosses out the access that the filters remove', () => {
    expect(isAccessAllowed(['shop'], 'shop')).toBe(false);
    expect(isAccessAllowed(['shop'], 'event')).toBe(true);
  });

  it('describes the special effects', () => {
    const effects = itemEffects(item('5', 'Ring', { mpRefresh: 5, special: ['twoHanded', 'Weird effect'] }));
    const texts = effects.flatMap((effect) => (effect.kind === 'line' ? effect.parts : []));
    expect(texts).toContainEqual({ type: 'text', text: 'Recover MP (5%) per turn' });
    expect(texts).toContainEqual({ type: 'gameText', text: 'Weird effect' });
    expect(JSON.stringify(effects)).not.toContain('twoHanded');
  });
});

describe('vision cards as items', () => {
  const card = {
    id: '100',
    name: 'Card',
    type: 'visionCard',
    access: ['unknown'],
    levels: [{ atk: 10 }, { atk: 20, conditional: [{ exclusiveSex: 'female', atk: 5 }] }],
  } as unknown as VisionCard;

  it('makes one item for each level, and one more for a conditional bonus', () => {
    const items = cardsAsItems({ '100': card });
    expect(items.map((i) => i.id)).toEqual(['100-1', '100-2', '100-2']);
    expect(items.filter((i) => i.exclusiveSex === 'female')).toHaveLength(1);
    // each level its own stats, the bonus added on top
    expect(items.map((i) => i['atk'])).toEqual([10, 20, 25]);
  });

  it('gives two unit bonuses together only to the units of both lists', () => {
    const twoLists = {
      ...card,
      levels: [
        {
          conditional: [
            { exclusiveUnits: ['a', 'b'], atk: 5 },
            { exclusiveUnits: ['b', 'c'], mag: 5 },
          ],
        },
      ],
    } as unknown as VisionCard;
    const both = cardsAsItems({ '100': twoLists }).filter((i) => i['atk'] && i['mag']);
    expect(both.map((i) => i['exclusiveUnits'])).toEqual([['b']]);
    const apart = {
      ...twoLists,
      levels: [
        {
          conditional: [
            { exclusiveUnits: ['a'], atk: 5 },
            { exclusiveUnits: ['c'], mag: 5 },
          ],
        },
      ],
    };
    expect(cardsAsItems({ '100': apart as unknown as VisionCard }).filter((i) => i['atk'] && i['mag'])).toEqual([]);
  });

  it('gives a bonus for an equipped type its condition, and never two weapon bonuses together', () => {
    const weapons = {
      ...card,
      levels: [
        {
          conditional: [
            { equipedConditions: ['greatSword'], def: 5 },
            { equipedConditions: ['bow'], atk: 5 },
            { exclusiveSex: 'male', hp: 5 },
            { equipedConditions: ['helm'], spr: 5 },
          ],
        },
      ],
    } as unknown as VisionCard;
    const versions = cardsAsItems({ '100': weapons });
    expect(versions.find((i) => i['def'] && i['hp'] && !i['spr'])?.['equipedConditions']).toEqual(['greatSword']);
    expect(versions.find((i) => i['def'] && i['spr'])?.['equipedConditions']).toEqual(['greatSword', 'helm']);
    expect(versions.find((i) => i['def'] && i['atk'])).toMatchObject({ equipedConditions: ['greatSword', 'bow'], equipedAll: true });
  });

  it('shows every conditional of a card apart from its plain version, whatever it needs', () => {
    const conditions = {
      ...card,
      levels: [
        {
          atk: 10,
          conditional: [
            { exclusiveSex: 'male', hp: 5 },
            { equipedConditions: ['greatSword'], def: 5 },
            { exclusiveUnits: ['a'], mag: 5 },
            { max7StarUnit: true },
          ],
        },
      ],
    } as unknown as VisionCard;
    const versions = cardsAsItems({ '100': conditions });
    const items = withCardBonuses(versions);
    expect(items.every((i) => i['baseVersion'] === versions[0])).toBe(true);
    expect(items[0]['exclusiveBonuses']).toEqual([
      { units: [], bonus: { type: 'visionCard', exclusiveSex: 'male', hp: 5 } },
      { units: [], bonus: { type: 'visionCard', equipedConditions: ['greatSword'], def: 5 } },
      { units: ['a'], bonus: { type: 'visionCard', mag: 5 } },
    ]);
  });
});

describe('withExclusiveBonus', () => {
  it('keeps only what the exclusive version adds, next to its plain version', () => {
    const plain = item('9', 'Buster Sword', { atk: 190 });
    const bonus = item('9', 'Buster Sword', { atk: 190, lbDamage: 50, exclusiveUnits: ['u1'] });
    const [kept, marked] = withExclusiveBonus([plain, bonus, staff]);
    expect(kept).toBe(plain);
    expect(marked['baseVersion']).toBe(plain);
    expect(marked['exclusiveBonuses']).toEqual([{ units: ['u1'], bonus: { type: 'sword', lbDamage: 50 } }]);
    expect(withExclusiveBonus([staff])[0]).toBe(staff);
  });

  it('lists every bonus with its units, without the empty lists and the sums of smaller bonuses', () => {
    const plain = item('9', 'Onion Sword', { atk: 186 });
    const knight = item('9', 'Onion Sword', { atk: 186, special: ['cutter'], exclusiveUnits: ['ok'] });
    const series = item('9', 'Onion Sword', { atk: 186, staticStats: { atk: 750 }, exclusiveUnits: ['ok', 'u3'] });
    const sameSeries = item('9', 'Onion Sword', { atk: 186, staticStats: { atk: 750 }, exclusiveUnits: ['u4'] });
    const both = item('9', 'Onion Sword', {
      atk: 186,
      special: ['cutter'],
      staticStats: { atk: 750 },
      exclusiveUnits: ['ok'],
    });
    const nobody = item('9', 'Onion Sword', { atk: 186, hp: 1, exclusiveUnits: [] });
    const marked = withExclusiveBonus([plain, knight, series, sameSeries, both, nobody]);
    expect(marked[5]['exclusiveBonuses']).toEqual([
      { units: ['ok'], bonus: { type: 'sword', special: ['cutter'] } },
      { units: ['ok', 'u3', 'u4'], bonus: { type: 'sword', staticStats: { atk: 750 } } },
    ]);
  });

  it('does not take the search text of another page for a bonus', () => {
    const plain = item('9', 'Helm', { def: 36, searchString: 'helm' });
    const first = item('9', 'Helm', { def: 36, 'hp%': 20, exclusiveUnits: ['u1'], searchString: 'helm|Noctis' });
    const second = item('9', 'Helm', { def: 36, 'hp%': 20, exclusiveUnits: ['u2'], searchString: 'helm|Ardyn' });
    expect(withExclusiveBonus([plain, first, second])[2]['exclusiveBonuses']).toEqual([
      { units: ['u1', 'u2'], bonus: { type: 'sword', 'hp%': 20 } },
    ]);
  });

  it('shows the versions for a role as bonuses of the version for all', () => {
    const plain = item('9', 'Helmet', { atk: 50 });
    const physical = item('9', 'Helmet', {
      atk: 50,
      singleWielding: { atk: 50 },
      exclusiveRoles: ['physicalAttacker'],
    });
    const magical = item('9', 'Helmet', { atk: 50, singleWielding: { mag: 50 }, exclusiveRoles: ['magicalAttacker'] });
    const owner = item('9', 'Helmet', { atk: 50, staticStats: { atk: 250 }, exclusiveUnits: ['u1'] });
    // a sum whose static stat is no single bonus (Sword of Light: DEF+500 for the units, +500 for the role)
    const ownerMagical = item('9', 'Helmet', {
      atk: 50,
      staticStats: { atk: 500 },
      singleWielding: { mag: 50 },
      exclusiveRoles: ['magicalAttacker'],
      exclusiveUnits: ['u1'],
    });
    const both = item('9', 'Helmet', {
      atk: 50,
      singleWielding: { atk: 50, mag: 50 },
      exclusiveRoles: ['physicalAttacker', 'magicalAttacker'],
      allRoles: true,
    });
    const marked = withExclusiveBonus([plain, physical, magical, owner, ownerMagical, both]);
    expect(marked[0]['exclusiveBonuses']).toEqual(marked[4]['exclusiveBonuses']); // no unit version: Runda's Shield
    expect(marked[4]['baseVersion']).toBe(plain);
    expect(marked[4]['exclusiveBonuses']).toEqual([
      { units: [], bonus: { type: 'sword', singleWielding: { atk: 50 }, exclusiveRoles: ['physicalAttacker'] } },
      { units: [], bonus: { type: 'sword', singleWielding: { mag: 50 }, exclusiveRoles: ['magicalAttacker'] } },
      { units: ['u1'], bonus: { type: 'sword', staticStats: { atk: 250 } } },
    ]);
  });

  it('shows the total of a unit list that all have the role of a role bonus', () => {
    const plain = item('9', 'Sword of Light', { def: 227 });
    const tank = item('9', 'Sword of Light', { def: 227, staticStats: { def: 500 }, exclusiveRoles: ['physicalTank'] });
    const warrior = item('9', 'Sword of Light', { def: 227, staticStats: { def: 500 }, exclusiveUnits: ['wol'] });
    const both = item('9', 'Sword of Light', {
      def: 227,
      staticStats: { def: 1000 },
      exclusiveUnits: ['wol'],
      exclusiveRoles: ['physicalTank'],
    });
    const bonuses = (roles: string[]) =>
      withExclusiveBonus([plain, tank, warrior, both], { wol: { roles } })[3]['exclusiveBonuses'];
    expect(bonuses(['physicalTank'])).toEqual([
      { units: [], bonus: { type: 'sword', staticStats: { def: 500 }, exclusiveRoles: ['physicalTank'] } },
      { units: ['wol'], bonus: { type: 'sword', staticStats: { def: 1000 }, exclusiveRoles: ['physicalTank'] } },
    ]);
    expect(bonuses(['healer'])![1]).toEqual({ units: ['wol'], bonus: { type: 'sword', staticStats: { def: 500 } } });
  });

  it('takes the widest unit version of an item for some units only as its plain version', () => {
    const series = item('9', 'Jakkesaet', { atk: 150, exclusiveUnits: ['u1', 'u2', 'u3'] });
    const owner = item('9', 'Jakkesaet', { atk: 150, staticStats: { atk: 500 }, exclusiveUnits: ['u1'] });
    const marked = withExclusiveBonus([series, owner]);
    expect(marked[1]['baseVersion']).toBe(series);
    expect(marked[1]['exclusiveBonuses']).toEqual([
      { units: ['u1'], bonus: { type: 'sword', staticStats: { atk: 500 } } },
    ]);
  });

  it('compares a version with a condition to the plain version with the same condition', () => {
    const plain = item('9', 'Dress', { atk: 100 });
    const withGun = item('9', 'Dress', { atk: 100, 'atk%': 50, equipedConditions: ['gun'] });
    const bonus = item('9', 'Dress', { atk: 100, staticStats: { atk: 500 }, exclusiveUnits: ['u1'] });
    const bonusWithGun = item('9', 'Dress', {
      atk: 100,
      'atk%': 50,
      staticStats: { atk: 500 },
      equipedConditions: ['gun'],
      exclusiveUnits: ['u1'],
    });
    const marked = withExclusiveBonus([plain, withGun, bonus, bonusWithGun]);
    expect(marked[3]['baseVersion']).toBe(withGun);
    expect(marked[3]['exclusiveBonuses']).toEqual([
      { units: ['u1'], bonus: { type: 'sword', staticStats: { atk: 500 } } },
    ]);
  });
});

describe('exclusiveUnitNames', () => {
  it('names the units of the list and their Japan versions, each once', () => {
    const units = {
      g1: { name: 'Elena' },
      g2: { name: 'Elena BS' },
      'jp-x1': { name: 'Elena [JP]', variantOf: 'g1' },
      'jp-x2': { name: 'Elena BS [JP]', variantOf: 'g2' },
      other: { name: 'Rain', variantOf: 'g9' },
    };
    expect(exclusiveUnitNames(['g1', 'g2'], units)).toEqual(['Elena', 'Elena BS', 'Elena [JP]', 'Elena BS [JP]']);
  });
});
