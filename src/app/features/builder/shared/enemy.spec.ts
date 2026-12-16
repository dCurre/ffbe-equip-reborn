import type { ServerContext } from '../../../shared/services/server-context';
import { BuilderState } from './builder-state';
import { blankEnemy, setEnemy, writeEnemy } from './enemy';

describe('enemy', () => {
  it('fills the stats, resistances and breaks of the enemy', () => {
    const state = () => {
      let value: unknown;
      return { set: (v: unknown) => (value = v), get: () => value };
    };
    const names = ['monsterInfo', 'monster', 'monsterBuffs', 'monsterBreaks', 'monsterBreakability', 'monsterResists', 'monsterDamageResists', 'races'];
    const signals = Object.fromEntries(names.map((name) => [name, state()]));
    const s = { ...signals, refresh: () => undefined } as unknown as BuilderState;
    const enemy = {
      name: 'a',
      def: 100,
      spr: null,
      races: ['demon'],
      traits: { absorb: ['dark'], weak: [{ name: 'fire', percent: -50 }], notes: ['25% physical resistance.'] },
    };
    setEnemy(s, enemy, { def: 50 });
    expect(signals['monsterDamageResists'].get()).toEqual({ physical: '25', magical: '' });
    expect(signals['monster'].get()).toEqual({ atk: '', mag: '', def: '100', spr: '' });
    expect(signals['monsterResists'].get()).toMatchObject({ fire: '-50', dark: '999', ice: '' });
    expect(signals['monsterBreakability'].get()).toEqual({ atk: false, def: false, mag: false, spr: false });
    setEnemy(s, enemy, {}, true);
    expect(signals['monsterBreakability'].get()).toEqual({ atk: true, def: true, mag: true, spr: true });
  });
});

describe('the enemy of the Builder', () => {
  it('is one for every tab', () => {
    const first = new BuilderState({} as unknown as ServerContext);
    const tab = new BuilderState({} as unknown as ServerContext, first);
    setEnemy(tab, { name: 'b', def: 200, races: ['beast'] }, {});
    expect(first.monster().def).toBe('200');
    expect(first.races()).toEqual(['beast']);
  });
});

describe('writeEnemy', () => {
  it('writes the given inputs only, and gives back what Undo writes again', () => {
    const tab = new BuilderState({} as unknown as ServerContext);
    tab.monsterBreaks.set({ atk: '50' });
    tab.morale.set(true);
    const before = writeEnemy(tab, { monsterBreaks: blankEnemy().monsterBreaks });
    expect(tab.monsterBreaks()).toEqual({});
    expect(tab.morale()).toBe(true);
    writeEnemy(tab, before);
    expect(tab.monsterBreaks()).toEqual({ atk: '50' });
  });
});
