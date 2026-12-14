import type { Rarity } from '../../../core/constants/unit-restrictions';
import { OwnedUnit, OwnedUnits } from '../../shared/services/inventory';
import { importUnits, isUnitFile } from './unit-import';
import {
  addEx3Rewards,
  addMissing,
  addOne,
  applyEdit,
  copiesByRarity,
  exCounts,
  raiseEx,
  initialOf, nvPlusExCounts,
  maxTrust,
  awaken,
  collectionStats,
  filterByName,
  GameUnit,
  parseMoogles,
  rarityParts,
  canRemove,
  removeLostTrust,
  removeOne,
  TrustItem,
  sortByRarity,
  unitImage,
  unlockedTrust,
  useStmrSource,
} from './unit-model';

const unit = (id: string, min: Rarity, max: Rarity, extra: Partial<GameUnit> = {}): GameUnit => ({
  id,
  name: `Unit ${id}`,
  min_rarity: min,
  max_rarity: max,
  sex: 'male',
  equip: ['sword'],
  stats: { maxStats: {} },
  ...extra,
});

describe('unit model', () => {
  it('adds and removes a copy at the rarity of its pill, 4★ to 7★', () => {
    const nva = unit('1', '4', 'NV');
    const owned: OwnedUnits = {};
    const copies = (): number[] => copiesByRarity(nva, owned['1']).slice(0, 4).map((copy) => copy.count); // 4★ 5★ 6★ 7★
    addOne(owned, nva, undefined, '6');
    addOne(owned, nva, undefined, '7');
    expect(copies()).toEqual([0, 0, 1, 1]);
    expect(owned['1']).toMatchObject({ number: 1, sevenStar: 1, farmable: 2, farmableStmr: 1 });
    removeOne(owned, nva, undefined, '5'); // none there: nothing happens
    expect(copies()).toEqual([0, 0, 1, 1]);
    removeOne(owned, nva, undefined, '7');
    expect(owned['1']).toMatchObject({ number: 1, sevenStar: 0, farmable: 1, farmableStmr: 0 });
    removeOne(owned, nva, undefined, '6');
    expect(owned).toEqual({});
  });

  it('removes every copy of a unit that goes up to NV, the lowest rarity first', () => {
    const nva = unit('1', '4', 'NV');
    const owned: OwnedUnits = {};
    const edit = { number: 2, base: { '5': 1, '6': 1 }, sevenStar: 1, nv: 1, ex: [0, 1, 0, 0], nvPlusEx: [0, 0, 0, 0], fragments: 0, tmrMoogles: '' };
    applyEdit(owned, nva, edit, []);
    const left = (): number[] => copiesByRarity(nva, owned['1']).map((copy) => copy.count); // 4★ 5★ 6★ 7★ EX0-3
    const seen: number[][] = [];
    while (canRemove(nva, owned['1'])) {
      removeOne(owned, nva);
      seen.push(left());
    }
    expect(seen).toEqual([
      [0, 0, 1, 1, 0, 1, 0, 0],
      [0, 0, 0, 1, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 1, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
    ]);
    expect(owned).toEqual({});
  });

  it('takes out of the inventory only the TMR / STMR of the unlocked copies that are gone', () => {
    const nv = unit('9', 'NV', 'NV');
    const trust = { tmr: { id: 't' } as TrustItem, stmr: undefined };
    const items: Parameters<typeof removeLostTrust>[0] = { enchantments: {}, visionCardsLevels: {}, t: 2 };
    const owned: OwnedUnits = { '9': { number: 0, farmable: 0, farmableStmr: 0, nv: 1 } };
    const remove = (): void => {
      const before = unlockedTrust(owned['9']);
      removeOne(owned, nv);
      removeLostTrust(items, before, owned['9'], trust);
    };
    addOne(owned, nv);
    remove(); // the copy added had unlocked nothing
    expect(items['t']).toBe(2);
    addOne(owned, nv);
    owned['9'].farmable = 0; // its TMR is farmed: one more item
    items['t'] = 3;
    remove();
    expect(items['t']).toBe(2);
    remove(); // the last copy goes with its own TMR, the other one stays
    expect(items['t']).toBe(1);
    // what the user took out by hand in the same step is not taken twice
    const before = { tmr: { unlocked: 1, copies: 1 }, stmr: { unlocked: 0, copies: 0 } };
    removeLostTrust(items, before, undefined, trust, { tmr: -1, stmr: 0 });
    expect(items['t']).toBe(1);
  });
  it('gives the EX+3 rewards once a copy is at EX+3, never one more and never taking one away', () => {
    const items: Parameters<typeof addEx3Rewards>[0] = { enchantments: {}, visionCardsLevels: {}, card: 2 };
    const mine: OwnedUnit = { number: 0, farmable: 0, nv: 2, exCopies: [1, 0, 1, 0] };
    expect(addEx3Rewards(items, mine, ['materia', 'card'])).toBe(false); // EX+2 at most
    expect(items['materia']).toBeUndefined();
    mine.exCopies = [1, 0, 0, 1];
    expect(addEx3Rewards(items, mine, ['materia', 'card'])).toBe(true);
    expect(items['materia']).toBe(1);
    expect(items['card']).toBe(2); // already owned (a save import): no more
    expect(addEx3Rewards(items, mine, ['materia', 'card'])).toBe(false);
    mine.exCopies = [2, 0, 0, 0];
    addEx3Rewards(items, mine, ['materia', 'card']);
    expect(items['materia']).toBe(1); // lowering the EX level takes nothing away
  });
  it('keeps the EX level of each NV copy: raising goes from the lowest, removing takes the lowest', () => {
    const nv = unit('9', 'NV', 'NV');
    const owned: OwnedUnits = { '9': { number: 0, farmable: 0, nv: 3, exCopies: [1, 1, 1, 0], exRank: 2 } };
    expect(copiesByRarity(nv, owned['9']).map((copy) => copy.count)).toEqual([1, 1, 1, 0]);
    raiseEx(owned['9']); // the EX0 copy goes to EX1
    expect(owned['9'].exCopies).toEqual([0, 2, 1, 0]);
    removeOne(owned, nv);
    expect(owned['9'].exCopies).toEqual([0, 1, 1, 0]);
    addOne(owned, nv, 3); // a tap on the EX3 pill: one more copy at EX3, the others stay where they are
    expect(owned['9'].exCopies).toEqual([0, 1, 1, 1]);
    expect(owned['9'].nv).toBe(3);
    removeOne(owned, nv, 0); // a long press on the EX0 pill: there is no copy there, nothing happens
    expect(owned['9'].exCopies).toEqual([0, 1, 1, 1]);
    removeOne(owned, nv, 2); // a long press on the EX2 pill
    expect(owned['9'].exCopies).toEqual([0, 1, 0, 1]);
    expect(owned['9'].exRank).toBe(3);
    // older data knew only the highest EX level: one copy is there, the others are at EX0
    expect(exCounts({ number: 0, farmable: 0, nv: 3, exRank: 2 })).toEqual([2, 0, 1, 0]);
  });

  it('counts the copies at each rarity of a unit', () => {
    const five = unit('5', '5', '7');
    // an import or an edit keeps the breakdown; with none, the base copies count on the lowest rarity
    expect(copiesByRarity(five, { number: 3, farmable: 0, sevenStar: 1, base: { 5: 1, 6: 2 } })).toEqual([
      { rarity: '5', count: 1 },
      { rarity: '6', count: 2 },
      { rarity: '7', count: 1 },
    ]);
    expect(copiesByRarity(five, { number: 2, farmable: 0 })[0]).toEqual({ rarity: '5', count: 2 });
    // a breakdown that does not add up to `number` (a fusion left it out of date) is ignored
    expect(copiesByRarity(five, { number: 2, farmable: 0, base: { 5: 1, 6: 2 } })[0]).toEqual({ rarity: '5', count: 2 });
  });

  it('counts the NV and the NV+ copies apart at each EX level, and removes a plain NV one first', () => {
    const plus = unit('8', 'NV', 'NV', { nvPlus: true });
    const owned: Record<string, OwnedUnit> = { '8': { number: 0, farmable: 4, farmableStmr: 4, nv: 4, nvPlus: 1 } };
    const grades = () => ['NV', 'NV+'].map((grade) => copiesByRarity(plus, owned['8']).filter((c) => c.rarity === grade).map((c) => c.count));
    expect(grades()).toEqual([[3, 0, 0, 0], [1, 0, 0, 0]]);
    removeOne(owned, plus);
    removeOne(owned, plus);
    removeOne(owned, plus);
    expect(grades()).toEqual([[0, 0, 0, 0], [1, 0, 0, 0]]);
    expect(owned['8'].nv).toBe(1);
  });

  it('keeps the grade of the copy at each EX level', () => {
    const plus = unit('8', 'NV', 'NV', { nvPlus: true });
    // older data: how many are NV+ but not at which level, so they take the highest ones
    const owned: OwnedUnits = { '8': { number: 0, farmable: 0, nv: 3, nvPlus: 2, exCopies: [1, 1, 0, 1], exRank: 3 } };
    expect(nvPlusExCounts(owned['8'])).toEqual([0, 1, 0, 1]);
    addOne(owned, plus, 2, 'NV+');
    addOne(owned, plus, 2, 'NV');
    expect(owned['8']).toMatchObject({ nv: 5, nvPlus: 3, exCopies: [1, 1, 2, 1], nvPlusEx: [0, 1, 1, 1] });
    removeOne(owned, plus, 1, 'NV'); // the only copy at EX1 is NV+: nothing happens
    expect(owned['8'].nv).toBe(5);
    removeOne(owned, plus, 2, 'NV+');
    expect(owned['8']).toMatchObject({ nv: 4, exCopies: [1, 1, 1, 1], nvPlusEx: [0, 1, 0, 1] });
    raiseEx(owned['8']); // the plain copy at EX0 goes up
    expect(owned['8']).toMatchObject({ exCopies: [0, 2, 1, 1], nvPlusEx: [0, 1, 0, 1] });
    raiseEx(owned['8']); // at EX1 a plain one goes before the NV+
    expect(owned['8']).toMatchObject({ exCopies: [0, 1, 2, 1], nvPlusEx: [0, 1, 0, 1] });
    raiseEx(owned['8']); // only the NV+ is left at EX1
    expect(owned['8']).toMatchObject({ nvPlus: 2, exCopies: [0, 0, 3, 1], nvPlusEx: [0, 0, 1, 1] });
  });

  it('writes the rarity of a unit', () => {
    expect(rarityParts('3', '5')).toEqual({ icon: null, filled: 3, total: 5 });
    expect(rarityParts('NV', 'NV')).toEqual({ icon: 'crystal-NV', filled: 0, total: 0 });
    expect(rarityParts('4', 'NV')).toEqual({ icon: 'crystal-NVA', filled: 4, total: 4 });
  });

  it('shows the 6* picture of a 7* unit that is not awakened', () => {
    const seven = unit('100000107', '5', '7');
    expect(unitImage(seven, { number: 1, farmable: 0 })).toBe('img/units/unit_icon_10000010' + '6.png');
    expect(unitImage(seven, { number: 1, farmable: 0, sevenStar: 1 })).toBe('img/units/unit_icon_10000010' + '7.png');
  });

  it('sorts by max rarity, then base rarity, then name', () => {
    const list = [
      unit('a', '3', '6'),
      unit('b', '5', '7'),
      unit('c', '5', '6'),
      unit('d', '5', 'NV', { braveShift: 'shifted' }),
      unit('e', '4', 'NV'),
      unit('f', '3', '6'),
    ];
    expect(sortByRarity(list).map((u) => u.id)).toEqual(['d', 'e', 'b', 'c', 'a', 'f']);
  });

  it('searches the words in the name or in the equipment', () => {
    const list = [unit('1', '3', '5', { name: 'Rain' }), unit('2', '3', '5', { name: 'Fina', equip: ['bow'] })];
    expect(filterByName(list, 'rain').map((u) => u.id)).toEqual(['1']);
    expect(filterByName(list, 'fina bow').map((u) => u.id)).toEqual(['2']);
    expect(filterByName(list, 'rain bow')).toEqual([]);
  });

  it('counts each unit once, in the row of its base rarity, with the time limited ones apart', () => {
    const list = [
      unit('1', '5', '7'),
      unit('2', '5', 'NV', { summon_type: 'event' }),
      unit('3', 'NV', 'NV', { nvPlus: true }),
      unit('4', '3', '5'),
    ];
    const owned: OwnedUnits = {
      '1': { number: 0, farmable: 0, sevenStar: 1 },
      '2': { number: 0, farmable: 0, nv: 1 },
      '3': { number: 0, farmable: 0, nv: 1, nvPlus: 1 },
      '4': { number: 0, farmable: 0, tmrMoogles: [10] }, // no copies: not owned
    };
    const stats = collectionStats(list, owned);
    expect(stats.all).toEqual({
      NV: { different: 1, total: 1 },
      '5': { different: 2, total: 2 },
      '4': { different: 0, total: 0 },
      '3': { different: 0, total: 1 },
    });
    expect(stats.timeLimited['5']).toEqual({ different: 1, total: 1 });
    expect(stats.notLimited['5']).toEqual({ different: 1, total: 1 });
  });

  it('adds a copy still to farm, what was unlocked stays', () => {
    const owned: OwnedUnits = { '7': { number: 1, farmable: 0, farmableStmr: 0 } };
    const seven = unit('7', '5', '7');
    addOne(owned, seven);
    expect(unlockedTrust(owned['7']).tmr).toEqual({ unlocked: 1, copies: 2 });
    addOne(owned, seven, undefined, '7');
    expect(unlockedTrust(owned['7'])).toEqual({ tmr: { unlocked: 1, copies: 3 }, stmr: { unlocked: 0, copies: 1 } });
    removeOne(owned, seven, undefined, '7');
    removeOne(owned, seven);
    expect(unlockedTrust(owned['7']).tmr).toEqual({ unlocked: 1, copies: 1 });
  });
  it('adds an NV unit with its NV count', () => {
    const owned: OwnedUnits = {};
    addOne(owned, unit('9', 'NV', 'NV'));
    expect(owned['9']).toEqual({ number: 0, farmable: 1, farmableStmr: 1, nv: 1, exCopies: [1, 0, 0, 0], exRank: 0 });
  });

  it('removes a copy and clamps what can still be farmed', () => {
    const owned: OwnedUnits = {};
    const seven = unit('7', '5', '7');
    addOne(owned, seven);
    addOne(owned, seven);
    removeOne(owned, seven);
    expect(owned['7']).toEqual({ number: 1, farmable: 1, farmableStmr: 0, base: { 5: 1 } });
    removeOne(owned, seven);
    expect(owned['7']).toBeUndefined(); // nothing left
    removeOne(owned, seven); // no copy: nothing happens
    expect(owned['7']).toBeUndefined();
  });

  it('removes the NV copies of an imported NV unit (number 0) down to nothing', () => {
    const nv = unit('9', 'NV', 'NV');
    const owned: OwnedUnits = { '9': { number: 0, farmable: 1, farmableStmr: 1, nv: 1 } };
    expect(canRemove(nv, owned['9'])).toBe(true);
    removeOne(owned, nv);
    expect(owned['9']).toBeUndefined();
  });

  it('removes an NV copy with its NV count', () => {
    const owned: OwnedUnits = {};
    const nv = unit('9', 'NV', 'NV');
    addOne(owned, nv);
    addOne(owned, nv);
    removeOne(owned, nv);
    expect(owned['9']).toEqual({ number: 0, farmable: 1, farmableStmr: 1, nv: 1, exCopies: [1, 0, 0, 0], exRank: 0 });
  });

  it('awakens with two copies or with one and a prism', () => {
    const mine: OwnedUnit = { number: 3, farmable: 0 };
    const five = unit('100000105', '5', '7');
    awaken(mine, five, 2);
    expect(mine).toEqual({ number: 1, farmable: 0, sevenStar: 1, farmableStmr: 1, base: { 5: 1 } });
    awaken(mine, five, 1);
    expect(mine.number).toBe(0);
    expect(mine.sevenStar).toBe(2);
  });

  it('takes what the STMR source used up', () => {
    const mine: OwnedUnit = { number: 3, farmable: 0, sevenStar: 2, farmableStmr: 5, base: { 5: 2, 6: 1 } };
    const five = unit('100000105', '5', '7');
    useStmrSource(mine, five, 'sevenStar');
    expect(mine).toMatchObject({ sevenStar: 1, farmableStmr: 3 });
    useStmrSource(mine, five, 'twoLower');
    expect(mine).toMatchObject({ number: 1, farmableStmr: 2, base: { 6: 1 } });
    useStmrSource(mine, five, 'moogles');
    expect(mine.farmableStmr).toBe(1);
  });

  it('reads the TMR moogles', () => {
    expect(parseMoogles('')).toEqual([]);
    expect(parseMoogles('50, 100')).toEqual([50, 100]);
    expect(parseMoogles('50, x')).toBeNull();
    expect(parseMoogles('50,')).toBeNull();
  });

  it('edits a unit and drops it when nothing is left', () => {
    const owned: OwnedUnits = {};
    const seven = unit('7', '5', '7');
    const edit = {
      number: 1,
      base: { 5: 1 },
      sevenStar: 2,
      nv: 0,
      nvPlusEx: [0, 0, 0, 0],
      ex: [0, 0, 0, 0],
      fragments: 0,
      tmrMoogles: '',
    };
    applyEdit(owned, seven, edit, [50], { tmr: 2, stmr: 1 });
    // to farm: the new copies and the new awakened ones, minus what the dialog marks as farmed
    expect(owned['7']).toEqual({ number: 1, farmable: 1, sevenStar: 2, farmableStmr: 1, tmrMoogles: [50], base: { 5: 1 } });
    expect(maxTrust(seven, edit)).toEqual({ tmr: 5, stmr: 2 });
    applyEdit(owned, seven, { ...edit, number: 0, sevenStar: 0 }, []);
    expect(owned['7']).toBeUndefined();
  });

  it('files a name under its first letter, accents ignored, anything else under #', () => {
    expect([initialOf('Béatrice'), initialOf('2B -Neo Vision-'), initialOf('')]).toEqual(['B', '#', '#']);
  });

  it('clamps the EX level of an NV unit to 0..3', () => {
    const owned: OwnedUnits = {};
    const nv = unit('9', 'NV', 'NV');
    const edit = {
      number: 0,
      base: {},
      sevenStar: 0,
      nv: 1,
      nvPlusEx: [0, 0, 0, 0],
      ex: [0, 0, 0, 1],
      fragments: 0,
      tmrMoogles: '',
    };
    applyEdit(owned, nv, edit, []);
    expect(owned['9'].exRank).toBe(3);
    expect(owned['9'].exCopies).toEqual([0, 0, 0, 1]);
  });
});

describe('unlocked TMR / STMR', () => {
  it('counts the owned copies that unlocked them, whatever the inventory holds', () => {
    expect(unlockedTrust({ number: 0, farmable: 0, nv: 1, farmableStmr: 0 })).toEqual({
      tmr: { unlocked: 1, copies: 1 },
      stmr: { unlocked: 1, copies: 1 },
    });
    expect(unlockedTrust({ number: 2, farmable: 2, sevenStar: 1, farmableStmr: 1 })).toEqual({
      tmr: { unlocked: 1, copies: 3 },
      stmr: { unlocked: 0, copies: 1 },
    });
    expect(unlockedTrust(undefined).tmr).toEqual({ unlocked: 0, copies: 0 });
  });
});

describe('unit import', () => {
  const released = [unit('100000107', '5', '7'), unit('100000207', 'NV', 'NV'), unit('100000307', '4', 'NV')];
  const units = Object.fromEntries(released.map((u) => [u.id, u]));
  const context = {
    releasedUnits: released,
    units,
    items: [{ id: '5', name: 'TMR', tmrUnit: '100000107' }],
  };

  it('refuses a file that does not have the form of the export', () => {
    expect(isUnitFile([{ id: '100000107', level: 80, tmr: 0 }])).toBe(true);
    expect(isUnitFile([{ id: '1', level: 80, tmr: 0 }])).toBe(false);
    expect(isUnitFile({})).toBe(false);
    expect(isUnitFile([{ id: '100000107', level: 999, tmr: 0 }])).toBe(false);
  });

  it('counts the copies of each rarity and the TMR still to farm', () => {
    const { owned, messages } = importUnits(
      [
        { id: '100000105', level: 1, tmr: 0 },
        { id: '100000106', level: 1, tmr: 1000 },
        { id: '100000107', level: 1, tmr: 0, stmr: 0 },
        { id: '904000115', level: 1, tmr: 0, tmrId: '5' },
        { id: '904000103', level: 1, tmr: 500, tmrId: '5' },
        { id: '100000999', level: 1, tmr: 0 },
      ],
      context,
    );
    expect(owned['100000107']).toMatchObject({
      number: 2,
      base: { 5: 1, 6: 1 }, // the rarity of each base copy
      sevenStar: 1,
      farmable: 3,
      farmableStmr: 1,
      tmrMoogles: [50],
    });
    expect(messages).toHaveLength(1);
  });

  it('marks a unit as favourite when one of its copies is', () => {
    const { owned } = importUnits(
      [
        { id: '100000105', level: 1, tmr: 0 },
        { id: '100000106', level: 1, tmr: 0, favourite: true },
        { id: '100000207', level: 1, tmr: 0 },
      ],
      context,
    );
    expect(owned['100000107'].favourite).toBe(true);
    expect(owned['100000207'].favourite).toBeUndefined();
  });

  it('turns an NVA of the game into the base unit', () => {
    const { owned } = importUnits([{ id: '100000317', level: 1, tmr: 1000, stmr: 0, exRank: 2 }], context);
    expect(owned['100000307']).toMatchObject({ nv: 1, farmableStmr: 1, exRank: 2 });
  });

  it('gives a unit the rarity and the NV+ of its [JP] version', () => {
    const born = unit('100000407', 'NV', 'NV');
    const old = unit('100000504', '4', '5');
    const all = [
      born,
      old,
      unit('jp-1', 'NV', 'NV', { nvPlus: true, variantOf: born.id }), // the id of a version says nothing of its unit
      unit('jp-2', '4', 'NV', { variantOf: old.id }),
    ];
    const { owned, messages } = importUnits(
      [
        { id: '100000427', level: 128, tmr: 1000 },
        { id: '100000507', level: 1, tmr: 1000 },
        { id: '100000517', level: 1, tmr: 1000 },
      ],
      { ...context, releasedUnits: all, units: Object.fromEntries(all.map((u) => [u.id, u])) },
    );
    expect(owned[born.id]).toMatchObject({ nv: 1, nvPlus: 1 });
    expect(owned[old.id]).toMatchObject({ sevenStar: 1, nv: 1 });
    expect(messages).toEqual([]);
  });

  it('turns the NV+ id of a unit born NV into an NV+ copy', () => {
    const plus = unit('100000407', 'NV', 'NV', { nvPlus: true });
    const { owned, messages } = importUnits(
      [
        { id: '100000407', level: 120, tmr: 1000 },
        { id: '100000427', level: 128, tmr: 1000, stmr: 1000, exRank: 3 },
        { id: '100000227', level: 1, tmr: 1000 }, // a unit the data does not mark as NV+: a plain NV copy
        { id: '100000127', level: 1, tmr: 1000 }, // not born NV: unknown
      ],
      { ...context, releasedUnits: [...released, plus], units: { ...units, [plus.id]: plus } },
    );
    expect(owned['100000407']).toMatchObject({ nv: 2, nvPlus: 1, exCopies: [1, 0, 0, 1] });
    expect(owned['100000207']).toMatchObject({ nv: 1 });
    expect(owned['100000207'].nvPlus).toBeUndefined();
    expect(messages).toHaveLength(1);
  });
});

describe('addMissing', () => {
  it('adds one copy only of the units not owned, and returns them', () => {
    const units = [unit('1', '3', '5'), unit('2', '3', '5')];
    const owned: OwnedUnits = { '1': { number: 2, farmable: 0 } };
    expect(addMissing(owned, units)).toEqual([units[1]]);
    expect(owned['1'].number).toBe(2);
    expect(owned['2'].number).toBe(1);
  });
});

describe('the stats of the strongest copy', () => {
  it('keeps one per rarity: the higher level, then the higher EX', () => {
    const released = [unit('100000105', '5', 'NV')];
    const file = [
      { id: '100000105', level: 80, tmr: 0 },
      { id: '100000107', level: 120, tmr: 0, exRank: 0 },
      { id: '100000107', level: 101, tmr: 0, exRank: 3 },
      { id: '100000105', level: 80, tmr: 0, exRank: 1, statPots: [1, 0, 0, 0, 0, 0] },
    ];
    const { owned } = importUnits(file, { releasedUnits: released, units: { '100000105': released[0] }, items: [] });
    expect(owned['100000105'].best).toEqual({
      '5': { level: 80, ex: 1, pots: [1, 0, 0, 0, 0, 0] },
      '7': { level: 120, ex: 0 },
    });
  });
});
