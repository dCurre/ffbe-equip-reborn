import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { core } from './helpers/core.js';

// compareByKillers(item1, item2): item1 with more killers is 'strictlyWorse' (the convention of compareByValue: the
// item that is already in the pool is the one that dominates), fewer 'strictlyBetter', mixed 'sameLevel'.
describe('TreeComparator.compareByKillers', () => {
    const item = (...killers) => ({ killers: killers.map(([name, physical]) => ({ name, physical })) });
    const compare = (a, b, races = ['beast', 'human']) => core.TreeComparator.compareByKillers(a, b, 'physical', races);

    it('is equivalent without races or with the same killers', () => {
        assert.equal(compare(item(['beast', 50]), item(['beast', 100]), []), 'equivalent');
        assert.equal(compare(item(['beast', 50]), item(['beast', 50])), 'equivalent');
        assert.equal(compare(item(), item()), 'equivalent');
    });

    it('orders two items by one killer', () => {
        assert.equal(compare(item(['beast', 100]), item(['beast', 50])), 'strictlyWorse');
        assert.equal(compare(item(['beast', 50]), item(['beast', 100])), 'strictlyBetter');
    });

    it('orders an item with a killer against one without', () => {
        assert.equal(compare(item(['beast', 50]), item()), 'strictlyWorse');
        assert.equal(compare(item(), item(['beast', 50])), 'strictlyBetter');
    });

    it('keeps both items when each is better on a race', () => {
        assert.equal(compare(item(['beast', 100], ['human', 50]), item(['beast', 50], ['human', 100])), 'sameLevel');
        assert.equal(compare(item(['beast', 50]), item(['human', 50])), 'sameLevel');
    });

    it('does not count the killers of other races', () => {
        assert.equal(compare(item(['demon', 100]), item(), ['beast']), 'equivalent');
    });
});

// Same convention: the item with the larger enhancement is 'strictlyWorse' (it is the one already in the pool).
describe('TreeComparator.compareBySkillEnhancement', () => {
    const item = (skillEnhancement) => ({ skillEnhancement });
    const compare = (a, b) => core.TreeComparator.compareBySkillEnhancement(a, b, '100');

    it('is equivalent without enhancements', () => {
        assert.equal(compare({}, {}), 'equivalent');
        assert.equal(compare(item({ 100: 1 }), item({ 100: 1 })), 'equivalent');
    });

    it('orders two items by the skill enhancement', () => {
        assert.equal(compare(item({ 100: 2 }), item({ 100: 1 })), 'strictlyWorse');
        assert.equal(compare(item({ 100: 1 }), item()), 'strictlyWorse');
        assert.equal(compare(item(), item({ 100: 1 })), 'strictlyBetter');
    });

    it('does not mix the enhancement of item 2 into item 1', () => {
        assert.equal(compare(item(), item({ allPhysicalAttacks: 1 })), 'strictlyBetter');
        assert.equal(compare(item({ allMagicalAttacks: 1 }), item()), 'strictlyWorse');
        assert.equal(compare(item({ allPhysicalAttacks: 1 }), item({ allPhysicalAttacks: 1 })), 'equivalent');
    });

    it('keeps both items when each is better on a different enhancement', () => {
        assert.equal(compare(item({ 100: 1 }), item({ allPhysicalAttacks: 1 })), 'sameLevel');
    });
});
