import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { core } from './helpers/core.js';
import { makeBaseValues } from './helpers/builderEnv.js';

// How the optimizer's DataStorage counts the copies of an item (getOwnedNumber, getOwnedCardNumber) and makes the entry of
// an item (getItemEntry) from the inventory: owned copies, the other sources, the copies the other builds use.
const sword = (extra = {}) => ({ id: 'sword', name: 'Sword', type: 'sword', access: ['chest'], ...extra });

function storage({ inventory = {}, flags = {}, units = {}, used = {}, farmable = {} } = {}) {
    const ds = new core.DataStorage({ currentBuild: () => null, ownedUnits: () => units, itemEnchantments: () => null });
    ds.itemInventory = { visionCardsLevels: {}, ...inventory };
    ds.alreadyUsedItems = { enhancements: {}, ...used };
    ds.farmableStmrs = farmable;
    Object.assign(ds, flags);
    ds.unitBuild = { baseValues: makeBaseValues({ hp: 1000, mp: 100, def: 200, spr: 300 }) };
    return ds;
}

describe('getOwnedNumber, the copies in the inventory', () => {
    it('counts the copies owned', () => {
        assert.deepEqual(storage({ inventory: { sword: 3 } }).getOwnedNumber(sword()), { total: 3, available: 3, totalOwnedNumber: 3 });
    });

    it('is 0 for an item not owned', () => {
        assert.deepEqual(storage().getOwnedNumber(sword()), { total: 0, available: 0, totalOwnedNumber: 0 });
    });

    it('takes away the copies the other builds use', () => {
        const numbers = storage({ inventory: { sword: 3 }, used: { sword: 2 } }).getOwnedNumber(sword());
        assert.deepEqual(numbers, { total: 3, available: 1, totalOwnedNumber: 3 });
    });

    it('never goes below 0 when the other builds use more than owned', () => {
        assert.equal(storage({ inventory: { sword: 1 }, used: { sword: 4 } }).getOwnedNumber(sword()).available, 0);
    });

    it('keeps one copy at most of an item that is not stackable', () => {
        const item = sword({ special: ['notStackable'] });
        assert.equal(storage({ inventory: { sword: 3 }, used: { sword: 1 } }).getOwnedNumber(item).available, 1);
    });

    it('gives none of an unstackable item another build has pinned', () => {
        const ds = storage({ inventory: { sword: 3 }, used: { sword: 1 } });
        ds.unstackablePinnedItems = ['sword'];
        assert.equal(ds.getOwnedNumber(sword({ special: ['notStackable'] })).available, 0);
    });
});

describe('getOwnedNumber, the other sources (only when nothing is owned)', () => {
    it('trial rewards: one copy of an item with the trial access', () => {
        const item = sword({ access: ['trial'] });
        assert.equal(storage({ flags: { includeTrialRewards: true } }).getOwnedNumber(item).total, 1);
        assert.equal(storage({ flags: { includeTrialRewards: false } }).getOwnedNumber(item).total, 0);
        assert.equal(storage({ inventory: { sword: 2 }, flags: { includeTrialRewards: true } }).getOwnedNumber(item).total, 2);
    });

    it('easily obtainable items: 4 copies, or the maximum of the item', () => {
        const flags = { includeEasilyObtainableItems: true };
        assert.equal(storage({ flags }).getOwnedNumber(sword({ access: ['shop'] })).total, 4);
        assert.equal(storage({ flags }).getOwnedNumber(sword({ access: ['shop'], maxNumber: 1 })).total, 1);
        assert.equal(storage({ flags }).getOwnedNumber(sword({ access: ['TMR-5*'] })).total, 0);
    });

    it('chocobo items: 4 copies', () => {
        assert.equal(storage({ flags: { includeChocoboItems: true } }).getOwnedNumber(sword({ access: ['chocobo'] })).total, 4);
    });

    it('farmable STMR: one copy', () => {
        const ds = storage({ flags: { includeFarmableStmr: true }, farmable: { sword: {} } });
        assert.equal(ds.getOwnedNumber(sword()).total, 1);
    });

    it('does not count them as owned (`totalOwnedNumber` stays 0)', () => {
        const numbers = storage({ flags: { includeEasilyObtainableItems: true } }).getOwnedNumber(sword({ access: ['shop'] }));
        assert.equal(numbers.totalOwnedNumber, 0);
        assert.equal(numbers.total, 4);
    });
});

describe('getOwnedNumber, the TMR of the units owned', () => {
    const tmr = sword({ tmrUnit: 'u1' });
    const units = { u1: { farmable: 2, tmrMoogles: [1, 2, 3] } };

    it('adds the farmable copies', () => {
        assert.equal(storage({ inventory: { sword: 1 }, units, flags: { includeTMROfOwnedUnits: true } }).getOwnedNumber(tmr).total, 3);
    });

    it('adds the copies of the TMR moogles', () => {
        assert.equal(storage({ units, flags: { includeTmrMoogles: true } }).getOwnedNumber(tmr).total, 3);
    });

    it('ignores a unit that is not owned', () => {
        assert.equal(storage({ units: {}, flags: { includeTMROfOwnedUnits: true, includeTmrMoogles: true } }).getOwnedNumber(tmr).total, 0);
    });
});

describe('getOwnedNumber and getOwnedCardNumber, vision cards', () => {
    const card = (level) => ({ id: `card1-${level}`, type: 'visionCard', access: [] });

    it('counts the copies of a level', () => {
        const ds = storage({ inventory: { visionCardsLevels: { card1: [1, 5, 5, null] } } });
        assert.equal(ds.getOwnedNumber(card(5)).total, 2);
        assert.equal(ds.getOwnedNumber(card(1)).total, 1);
        assert.equal(ds.getOwnedNumber(card(10)).total, 0);
    });

    it('a card with no levels is owned as many times as the inventory says', () => {
        assert.equal(storage({ inventory: { card1: 2 } }).getOwnedNumber(card(1)).total, 2);
    });

    it('the copies of every level together', () => {
        const ds = storage({ inventory: { card1: 3, visionCardsLevels: { card1: [1, 5, 5] } } });
        assert.deepEqual(ds.getOwnedCardNumber('card1'), { total: 3, available: 3 });
    });

    it('a card with no levels is all at level 1', () => {
        assert.deepEqual(storage({ inventory: { card1: 4 } }).getOwnedCardNumber('card1'), { total: 4, available: 4 });
    });

    it('is empty for a card not owned', () => {
        assert.deepEqual(storage().getOwnedCardNumber('card1'), { total: 0, available: 0 });
    });
});

describe('DataStorage.getItemEntry', () => {
    it('describes the item with its defense and MP values (percent of the unit stats added)', () => {
        const item = sword({ hp: 10, 'hp%': 10, def: 5, 'def%': 10, spr: 0, mp: 3, 'mp%': 50 });
        const entry = storage().getItemEntry(item, 2);
        assert.equal(entry.item, item);
        assert.equal(entry.name, 'Sword');
        assert.equal(entry.defenseValue, 10 + 100 + 5 + 20); // HP 10 + 10% of 1000, DEF 5 + 10% of 200
        assert.equal(entry.mpValue, 3 + 50); // MP 3 + 50% of 100
        assert.equal(entry.available, 2);
    });

    it('says how many are owned only when asked', () => {
        const ds = storage({ inventory: { sword: 3 } });
        assert.deepEqual([ds.getItemEntry(sword(), 1, true).owned, ds.getItemEntry(sword(), 1, true).ownedNumber], [true, 3]);
        assert.deepEqual([ds.getItemEntry(sword(), 1, false).owned, ds.getItemEntry(sword(), 1, false).ownedNumber], [false, 0]);
    });

    it('owned items other builds use are not counted in `ownedNumber` (it is the inventory)', () => {
        const ds = storage({ inventory: { sword: 3 }, used: { sword: 2 } });
        assert.equal(ds.getItemEntry(sword(), 1, true).ownedNumber, 3);
    });

    it('without a number, takes the copies available', () => {
        const ds = storage({ inventory: { sword: 3 }, used: { sword: 2 }, flags: { onlyUseOwnedItems: true } });
        assert.equal(ds.getItemEntry(sword()).available, 1);
    });
});
