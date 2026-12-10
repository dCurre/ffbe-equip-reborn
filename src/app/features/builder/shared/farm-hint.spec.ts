import { describe, expect, it } from 'vitest';
import type { BuildItem } from '../../../../core/builder/build-types';
import type { DataStorage } from '../../../../core/builder/data-storage';
import { getOwnedNumber } from '../../../../core/builder/storage/item-ownership';
import type { Inventory } from '../../../shared/services/inventory';
import type { Toast } from '../../../shared/services/toast';
import { STRINGS } from '../../../strings/en';
import type { BuilderState } from './builder-state';
import type { GameData } from './game-data';
import { ItemActions } from './item-actions';

/** The hint of a build slot: `owned` is [copies owned and free, copies owned in total with the ones still to farm]. */
function hint(
  item: BuildItem,
  { owned = [0, 1], used = 0, ownedOnly = true, built = [] as BuildItem[] } = {},
): string | null {
  const s = { build: () => ({ build: built, fixedItems: [] }), units: () => ({ U: { name: 'Duran' } }) } as unknown as BuilderState;
  const dataStorage = {
    onlyUseOwnedItems: ownedOnly,
    alreadyUsedItems: { [item.id!]: used },
    getOwnedNumber: () => ({ totalOwnedNumber: owned[0], total: owned[1] }),
  } as unknown as DataStorage;
  const actions = new ItemActions(s, {} as GameData, dataStorage, {} as Toast, {} as Inventory, () => undefined);
  return actions.farmHint(built.length, item);
}

describe('the hint of an item to farm', () => {
  it('says which unit to farm for a TMR, an STMR or a trial reward that is not owned yet', () => {
    expect(hint({ id: 'a', tmrUnit: 'U' })).toBe(STRINGS.itemActions.tmrToFarm('Duran'));
    expect(hint({ id: 'a', stmrUnit: 'U' })).toBe(STRINGS.itemActions.stmrToAcquire('Duran'));
    expect(hint({ id: 'a', access: ['trial'] })).toBe(STRINGS.itemActions.trialReward);
  });

  it('is empty when the build is not owned-only, or the item is not used by this build', () => {
    expect(hint({ id: 'a', tmrUnit: 'U' }, { ownedOnly: false })).toBeNull();
    expect(hint({ id: 'a', tmrUnit: 'U' }, { owned: [1, 1] })).toBeNull(); // a copy is free
    expect(hint({ id: 'a', tmrUnit: 'U' }, { owned: [0, 0] })).toBeNull(); // nothing to farm at all
  });

  it('counts the copies the other slots of the build already use', () => {
    const item = { id: 'a', tmrUnit: 'U' };
    expect(hint(item, { owned: [1, 2], built: [{ id: 'a' }] })).toBe(STRINGS.itemActions.tmrToFarm('Duran'));
    expect(hint(item, { owned: [1, 2], built: [] })).toBeNull();
  });

  it('is empty for a placeholder and for an item with no reason to farm', () => {
    expect(hint({ id: 'a', placeHolder: true, tmrUnit: 'U' })).toBeNull();
    expect(hint({ id: 'a' })).toBeNull();
  });
});

describe('the hint with the real ownership count', () => {
  it('asks for the TMR of a unit that is owned but whose TMR is not in the inventory yet', () => {
    const item = { id: 'a', tmrUnit: 'U', access: [] };
    const storage = (inventory: Record<string, number>) =>
      ({
        itemInventory: inventory,
        includeTMROfOwnedUnits: true,
        ownedUnits: { U: { farmable: 1 } },
        onlyUseOwnedItems: true,
        alreadyUsedItems: {},
        getOwnedNumber: (i: BuildItem) => getOwnedNumber(storage(inventory), i),
      }) as unknown as DataStorage;
    const s = { build: () => ({ build: [], fixedItems: [] }), units: () => ({ U: { name: 'Duran' } }) } as unknown as BuilderState;
    const actions = (inventory: Record<string, number>) =>
      new ItemActions(s, {} as GameData, storage(inventory), {} as Toast, {} as Inventory, () => undefined);
    expect(actions({}).farmHint(0, item)).toBe(STRINGS.itemActions.tmrToFarm('Duran'));
    expect(actions({ a: 1 }).farmHint(0, item)).toBeNull(); // the TMR is in the inventory
  });
});
