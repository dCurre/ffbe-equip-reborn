import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadBuilderEnv, makeUnitBuild, makeEnemy, NO_ITEMS, withItems } from './helpers/builderEnv.js';

const ctx = loadBuilderEnv();

describe('calculateStatValue', () => {
    it('returns the base value with no equipment and no buff', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { hp: 5000, def: 500 } });
        assert.equal(ctx.calculateStatValue(NO_ITEMS(), 'hp', unitBuild).total, 5000);
        assert.equal(ctx.calculateStatValue(NO_ITEMS(), 'def', unitBuild).total, 500);
    });

    it('applies the buff percent on the base value (flat for HP)', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { atk: 1000, def: 500, hp: 5000 }, buffs: { atk: 50, def: 100, hp: 300 } });
        assert.equal(ctx.calculateStatValue(NO_ITEMS(), 'atk', unitBuild).total, 1500);
        assert.equal(ctx.calculateStatValue(NO_ITEMS(), 'def', unitBuild).total, 1000);
        assert.equal(ctx.calculateStatValue(NO_ITEMS(), 'hp', unitBuild).total, 5300); // HP buff is a flat value
    });

    it('adds the berserk percent to the ATK buff', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { atk: 1000 } });
        assert.equal(ctx.calculateStatValue(NO_ITEMS(), 'atk', unitBuild, 100).total, 2000);
    });

    it('adds the flat stat of the equipment', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { def: 500 } });
        assert.equal(ctx.calculateStatValue(withItems({ 2: { def: 100 } }), 'def', unitBuild).total, 600);
    });

    it('adds the percent stat of the equipment on the base value', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { def: 500 } });
        const items = withItems({ 2: { def: 100, 'def%': 10 } });
        assert.equal(ctx.calculateStatValue(items, 'def', unitBuild).total, 650); // 500 + 100 + 10% of 500
    });

    it('caps the cumulated percent bonus at 400%', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { def: 500 } });
        const items = withItems({ 2: { 'def%': 300 }, 3: { 'def%': 200 } });
        // 500 + 300% (1500) + only 100% of the second item (500)
        assert.equal(ctx.calculateStatValue(items, 'def', unitBuild).total, 2500);
    });

    it('adds the leader skill to the percents of the passives, on the base (Fundamental Force, read in game)', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { def: 432, mag: 338 } });
        unitBuild.leaderBoost = { def: 200, mag: 900 };
        // DEF: 432 x (1 + 300% passives + 200% leader) + 500 flat; MAG: 338 x (1 + 900% leader)
        assert.equal(ctx.calculateStatValue(withItems({ 2: { def: 500, 'def%': 300 } }), 'def', unitBuild).total, 3092);
        assert.equal(ctx.calculateStatValue(NO_ITEMS(), 'mag', unitBuild).total, 3380);
    });

    it('rounds down the total of the non-ATK stats', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { def: 501 } });
        assert.equal(ctx.calculateStatValue(withItems({ 2: { 'def%': 10 } }), 'def', unitBuild).total, 551); // 501 + 50.1
    });

    it('does not round the stats listed in valuesToNotRoundDown', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: {} });
        assert.equal(ctx.calculateStatValue(withItems({ 2: { evoMag: 10.5 } }), 'evoMag', unitBuild).total, 10.5);
    });

    it('splits the ATK between both hands when dual wielding', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { atk: 1000 } });
        const items = withItems({ 0: { type: 'sword', atk: 100 }, 1: { type: 'dagger', atk: 50 } });
        const atk = ctx.calculateStatValue(items, 'atk', unitBuild);
        assert.equal(atk.right, 1100);
        assert.equal(atk.left, 1050);
        assert.equal(atk.total, 1150);
    });

    it('gives all the ATK to the right hand with a single weapon', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: { atk: 1000 } });
        const atk = ctx.calculateStatValue(withItems({ 0: { type: 'sword', atk: 100 } }), 'atk', unitBuild);
        assert.equal(atk.right, 1100);
        assert.equal(atk.left, 0);
        assert.equal(atk.total, 1100);
    });
});

describe('getStatBonusCap', () => {
    it('returns the cap of each special stat, 400 by default', () => {
        const caps = { lbDamage: 300, lbPerTurn: 12, lbFillRate: 1000, jumpDamage: 800, evoMag: 300, chainMastery: 6, drawAttacks: 100, accuracy: 100, def: 400, atk: 400 };
        for (const [stat, cap] of Object.entries(caps)) {
            assert.equal(ctx.getStatBonusCap(stat), cap, stat);
        }
    });
});

describe('getStatBonusCap of an NV+ unit', () => {
    const build = (nvPlus, level) => ({ unit: { nvPlus }, level });

    it('is 600 for the base stats of an NV+ unit at any level, 400 otherwise', () => {
        assert.equal(ctx.getStatBonusCap('atk', build(true, 130)), 600);
        assert.equal(ctx.getStatBonusCap('hp', build(true, 121)), 600);
        assert.equal(ctx.getStatBonusCap('atk', build(true, 120)), 600);
        assert.equal(ctx.getStatBonusCap('atk', build(false, 130)), 400);
    });

    it('does not change the cap of the other stats', () => {
        assert.equal(ctx.getStatBonusCap('lbDamage', build(true, 130)), 300);
        assert.equal(ctx.getStatBonusCap('accuracy', build(true, 130)), 100);
    });
});

describe('getElementCoef', () => {
    it('is 0 without elements', () => {
        assert.equal(ctx.getElementCoef([], makeEnemy(ctx)), 0);
    });

    it('is the enemy resistance minus the imperil, as a fraction', () => {
        const enemy = makeEnemy(ctx, { resists: { fire: 50 }, imperils: { fire: 20 } });
        assert.equal(ctx.getElementCoef(['fire'], enemy), 0.3);
    });

    it('averages the elements', () => {
        const enemy = makeEnemy(ctx, { resists: { fire: 50, ice: -100 } });
        assert.equal(ctx.getElementCoef(['fire', 'ice'], enemy), -0.25);
    });
});

describe('getWeaponImperilCoef', () => {
    it('is 1 without imperil', () => {
        assert.equal(ctx.getWeaponImperilCoef({ type: 'sword' }, null, makeEnemy(ctx)), 1);
    });

    it('adds the imperil of the weapon type', () => {
        const enemy = makeEnemy(ctx);
        enemy.imperils.sword = 50;
        assert.equal(ctx.getWeaponImperilCoef({ type: 'sword' }, null, enemy), 1.5);
    });
});

// The chain mastery of a build is a function of that build: the worker values many builds while `unitBuild.build` holds
// the best one found so far (and its passives), which must not change the value of the others.
describe('calculateStatValue, chain mastery with improvedDW', () => {
    const sword = (n) => ({ id: `sword-${n}`, type: 'sword' });
    const twoSwords = (extra = []) => [...withItems({ 0: sword(0), 1: sword(1) }), ...extra];
    const improvedDW = { id: 'passive', improvedDW: true };

    it('does not depend on the best build kept in the unit build', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: {} });
        const chain = (valued) => ctx.calculateStatValue(valued, 'chainMastery', unitBuild).total;
        const without = chain(twoSwords());
        unitBuild.build = twoSwords([improvedDW]); // the best build so far has the passive
        assert.equal(chain(twoSwords()), without);
        unitBuild.build = NO_ITEMS();
        assert.equal(chain(twoSwords()), without);
    });

    it('does not depend on the build kept in the unit build for the passives of the valued build either', () => {
        const unitBuild = makeUnitBuild(ctx, { stats: {} });
        const valued = twoSwords([improvedDW]);
        const first = ctx.calculateStatValue(valued, 'chainMastery', unitBuild).total;
        unitBuild.build = twoSwords([improvedDW]);
        assert.equal(ctx.calculateStatValue(valued, 'chainMastery', unitBuild).total, first);
    });
});

// Measured in game with Flaring Aether Rain (the passive carries chainMastery 200 and improvedDW): the chain damage reached
// 700% with two weapons and 500% with one, so +2 with two weapons and a cap of 8 instead of 6.
describe('chain mastery of a passive with improvedDW', () => {
    const sword = (n) => ({ id: `sword-${n}`, type: 'sword' });
    const passive = { id: 'passive', chainMastery: 200, improvedDW: true };
    const two = [...withItems({ 0: sword(0), 1: sword(1) }), passive];
    const one = [...withItems({ 0: sword(0) }), passive];
    const unitBuild = () => makeUnitBuild(ctx, { stats: {} });

    it('adds 2 to the stat with two weapons only', () => {
        assert.equal(ctx.calculateStatValue(two, 'chainMastery', unitBuild()).total, 8);
        assert.equal(ctx.calculateStatValue(one, 'chainMastery', unitBuild()).total, 6);
    });

    it('raises the multiplier of the damage to 8 with two weapons, 6 with one', () => {
        assert.equal(ctx.getChainMult(unitBuild(), two), 8);
        assert.equal(ctx.getChainMult(unitBuild(), one), 6);
    });
});
