import { describe, expect, it } from 'vitest';
import type { OwnedUnit } from '../../../shared/services/inventory';
import type { ServerContext } from '../../../shared/services/server-context';
import { BuilderState, BuilderUnit } from './builder-state';

const unit = (id: string, name: string, rarity: BuilderUnit['max_rarity'] = 'NV') => ({ id, name, max_rarity: rarity }) as BuilderUnit;

function setup(owned: Record<string, OwnedUnit> | null) {
  const s = new BuilderState({} as unknown as ServerContext, undefined, () => owned);
  s.units.set({ a: unit('a', 'Alpha'), b: unit('b', 'Beta'), c: unit('c', 'Gamma', '5') });
  s.onlyNvUnits.set(false);
  return s;
}

describe('the filters of the unit list', () => {
  it('keeps only the units of the inventory, not the ones only to farm', () => {
    const s = setup({ a: { number: 0, farmable: 0, nv: 1 }, b: { number: 0, farmable: 1 } });
    expect(s.unitOptions().map((o) => o.id)).toEqual(['a', 'b', 'c']);
    s.onlyOwnedUnits.set(true);
    expect(s.unitOptions().map((o) => o.id)).toEqual(['a']);
  });

  it('combines with the NV filter, and is offered only with an inventory', () => {
    const s = setup({ c: { number: 1, farmable: 0 }, a: { number: 0, farmable: 0, nv: 1 } });
    s.onlyOwnedUnits.set(true);
    s.onlyNvUnits.set(true);
    expect(s.unitOptions().map((o) => o.id)).toEqual(['a']);
    expect(s.hasOwnedUnits()).toBe(true);
    expect(setup(null).hasOwnedUnits()).toBe(false);
  });

  it('keeps only the NV+ units, without the plain NV copy of each', () => {
    const s = setup({ a: { number: 0, farmable: 0, nv: 1, nvPlus: 1 }, b: { number: 0, farmable: 0, nv: 1 } });
    s.units.set({
      a: { ...unit('a', 'Alpha'), nvPlus: true } as BuilderUnit,
      b: unit('b', 'Beta'),
      c: unit('c', 'Gamma', '5'),
    });
    expect(s.unitOptions().map((o) => o.id)).toEqual(['a', 'a-NV', 'b', 'c']);
    s.onlyNvPlusUnits.set(true);
    expect(s.unitOptions().map((o) => o.id)).toEqual(['a']);
    s.onlyOwnedUnits.set(true);
    expect(s.unitOptions().map((o) => o.id)).toEqual(['a']);
  });

  it('lists only the rarities owned of a unit with 6★ and 7★ forms', () => {
    const nva = {
      ...unit('a', 'Alpha'),
      min_rarity: '5',
      '6_form': { name: 'Alpha' },
      '7_form': { name: 'Alpha' },
    } as unknown as BuilderUnit;
    const ids = (mine: OwnedUnit): string[] => {
      const s = setup({ a: mine });
      s.units.set({ a: nva });
      s.onlyOwnedUnits.set(true);
      return s.unitOptions().map((o) => o.id);
    };
    expect(ids({ number: 0, farmable: 0, sevenStar: 1 })).toEqual(['a-7']);
    expect(ids({ number: 1, farmable: 0, base: { '6': 1 } })).toEqual(['a-6']);
    expect(ids({ number: 1, farmable: 0, base: { '5': 1 }, sevenStar: 1 })).toEqual(['a-7']); // a 5★ is not a 6★
    expect(ids({ number: 0, farmable: 0, nv: 1 })).toEqual(['a']);
    expect(ids({ number: 1, farmable: 0, base: { '6': 1 }, sevenStar: 1, nv: 1 })).toEqual(['a', 'a-7', 'a-6']);
  });

  it('keeps the Brave Shift form of an owned unit, which the inventory does not list', () => {
    const s = setup({ a: { number: 0, farmable: 0, nv: 1 } });
    s.units.set({
      a: { ...unit('a', 'Alpha'), braveShift: 'a-bs' } as BuilderUnit,
      'a-bs': { ...unit('a-bs', 'Alpha BS'), braveShifted: 'a' } as BuilderUnit,
      b: unit('b', 'Beta'),
    });
    s.onlyOwnedUnits.set(true);
    expect(s.unitOptions().map((o) => o.id)).toEqual(['a', 'a-bs']);
  });

  it('labels a 7★ unit that has a 6★ form (the rarity is a string in the data)', () => {
    const s = setup(null);
    s.units.set({ a: { ...unit('a', 'Alpha', '7'), '6_form': { name: 'Alpha' } } as unknown as BuilderUnit });
    expect(s.unitOptions()[0].label).toBe('Alpha 7★ ');
  });

  it('lists the lower forms of a unit, highest first, owned only with a copy of that rarity', () => {
    const chizuru = {
      ...unit('a', 'Chizuru', '6'),
      min_rarity: '4',
      '5_form': { name: 'Chizuru' },
      '4_form': { name: 'Chizuru' },
    } as unknown as BuilderUnit;
    const s = setup({ a: { number: 2, farmable: 0, base: { '4': 1, '5': 1 } } });
    s.units.set({ a: chizuru });
    expect(s.unitOptions().map((o) => o.label)).toEqual(['Chizuru 6★ ', 'Chizuru 5★', 'Chizuru 4★']);
    s.onlyOwnedUnits.set(true);
    expect(s.unitOptions().map((o) => o.id)).toEqual(['a-5', 'a-4']);
  });
});
