import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { core } from './helpers/core.js';

const { computeFarmableStmr, getItemEntry } = core;

const stmr = (id = 's1', unit = 'u1') => ({ id, name: `STMR ${id}`, stmrUnit: unit, 'atk%': 10 });
const farm = (units, data = [stmr()], inventory = {}) => computeFarmableStmr(data, units, inventory);
const access = (units) => farm(units).s1?.stmrAccess;

describe('computeFarmableStmr, which STMR can be farmed', () => {
    it('is empty without owned units', () => {
        assert.deepEqual(farm(null), {});
    });

    it('skips the STMR of a unit that is not owned', () => {
        assert.deepEqual(farm({}), {});
    });

    it('skips a unit with one copy and nothing to farm', () => {
        assert.deepEqual(farm({ u1: { number: 1, farmableStmr: 0 } }), {});
    });

    it('takes a unit with two copies even with no farmable STMR', () => {
        assert.ok(farm({ u1: { number: 2, farmableStmr: 0 } }).s1);
    });

    it('takes a unit with a farmable STMR even with one copy', () => {
        assert.ok(farm({ u1: { number: 1, farmableStmr: 1 } }).s1);
    });

    it('ignores items without a STMR unit', () => {
        assert.deepEqual(farm({ u1: { number: 5, farmableStmr: 1 } }, [{ id: 'x', name: 'X' }]), {});
    });

    it('keys the result by item id', () => {
        const result = farm({ u1: { number: 2, farmableStmr: 0 }, u2: { number: 2, farmableStmr: 0 } }, [stmr('a'), stmr('b', 'u2')]);
        assert.deepEqual(Object.keys(result).sort(), ['a', 'b']);
    });

    it('counts the copies in the inventory as owned', () => {
        const [entry] = Object.values(farm({ u1: { number: 2, farmableStmr: 0 } }, [stmr()], { s1: 3 }));
        assert.equal(entry.ownedNumber, 3);
        assert.equal(entry.owned, true);
    });

    it('uses the original item of an enhanced one', () => {
        const original = stmr();
        const [entry] = Object.values(farm({ u1: { number: 2, farmableStmr: 0 } }, [{ ...stmr(), originalItem: original }]));
        assert.equal(entry.item, original);
    });
});

describe('computeFarmableStmr, how it is accessed', () => {
    it('with one farmable 7★ copy: base 7★, the moogle only for what is missing', () => {
        assert.deepEqual(access({ u1: { number: 0, farmableStmr: 1 } }), { base: 'sevenStar', sevenStar: 0, sixStar: 0, stmrMoogle: 100 });
        assert.deepEqual(access({ u1: { number: 1, farmableStmr: 1 } }), { base: 'sevenStar', sevenStar: 0, sixStar: 1, stmrMoogle: 50 });
        assert.deepEqual(access({ u1: { number: 2, farmableStmr: 1 } }), { base: 'sevenStar', sevenStar: 0, sixStar: 2, stmrMoogle: 0 });
    });

    it('with two or more farmable 7★ copies: one 7★ is enough, no moogle', () => {
        assert.deepEqual(access({ u1: { number: 0, farmableStmr: 2 } }), { base: 'sevenStar', sevenStar: 1, sixStar: 0, stmrMoogle: 0 });
    });

    it('with no farmable 7★: base 6★, the two first copies are the unit itself', () => {
        assert.deepEqual(access({ u1: { number: 2, farmableStmr: 0 } }), { base: 'sixStar', sevenStar: 0, sixStar: 0, stmrMoogle: 100 });
        assert.deepEqual(access({ u1: { number: 3, farmableStmr: 0 } }), { base: 'sixStar', sevenStar: 0, sixStar: 1, stmrMoogle: 50 });
        assert.deepEqual(access({ u1: { number: 4, farmableStmr: 0 } }), { base: 'sixStar', sevenStar: 0, sixStar: 2, stmrMoogle: 0 });
    });
});

describe('getItemEntry', () => {
    it('describes the item and its copies', () => {
        const item = { name: 'Sword' };
        const entry = getItemEntry(item, 2);
        assert.equal(entry.item, item);
        assert.equal(entry.name, 'Sword');
        assert.equal(entry.available, 2);
        assert.equal(entry.ownedNumber, 2);
        assert.equal(entry.owned, true);
        assert.equal(entry.enhanced, false);
        assert.equal(entry.enhancementPos, 0);
    });

    it('is not owned with no copy', () => {
        assert.equal(getItemEntry({ name: 'Sword' }, 0).owned, false);
    });

    it('gives each entry its own id', () => {
        assert.notEqual(getItemEntry({ name: 'A' }, 1).id, getItemEntry({ name: 'A' }, 1).id);
    });

    it('keeps the enhancement flags', () => {
        const entry = getItemEntry({ name: 'Sword' }, 1, true, 3);
        assert.equal(entry.enhanced, true);
        assert.equal(entry.enhancementPos, 3);
    });

    it('sets the total of each stat percent on the item (0 when it has none)', () => {
        const item = { name: 'Sword', 'atk%': 15 };
        getItemEntry(item, 1);
        assert.equal(item.total_atk, 15);
        assert.equal(item.total_def, 0);
    });
});
