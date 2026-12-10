import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadBuilderEnv, makeUnitBuild, makeEnemy, NO_ITEMS, withItems } from './helpers/builderEnv.js';

const ctx = loadBuilderEnv();

// Hand calculation of a body attack without weapon, killer or element:
//   base = coef * stat^2 / (enemy stat * (1 + (buff - break) / 100))
//   damage = base * (1 + level / 100) * {min: 0.85, avg: 0.925, max: 1}
function damage(formulaText, { items = NO_ITEMS(), unit = {}, enemy = {}, level = 100, innateElements = [] } = {}) {
    const unitBuild = makeUnitBuild(ctx, { level, ...unit });
    unitBuild.innateElements = innateElements;
    return ctx.calculateBuildValueWithFormula(items, unitBuild, makeEnemy(ctx, enemy), ctx.parseFormula(formulaText), 'avg');
}

describe('calculateBuildValueWithFormula: physical damage', () => {
    it('1x physical ATK damage: ATK 1500 (1000 + 50% buff) against DEF 100 at level 100', () => {
        const result = damage('Maximize P_DAMAGE', { unit: { stats: { atk: 1000 }, buffs: { atk: 50 } } });
        const base = (1500 * 1500) / 100;
        assert.equal(result.max, base * 2);
        assert.equal(result.avg, base * 2 * 0.925);
        assert.equal(result.min, base * 2 * 0.85);
    });

    it('is divided by the enemy DEF', () => {
        const result = damage('Maximize P_DAMAGE', { unit: { stats: { atk: 1000 } }, enemy: { def: 200 } });
        assert.equal(result.max, (1000 * 1000) / 200 * 2);
    });

    it('takes the enemy DEF break and buff into account', () => {
        const broken = damage('Maximize P_DAMAGE', { unit: { stats: { atk: 1000 } }, enemy: { def: 100, breaks: { def: 50 } } });
        assert.equal(broken.max, (1000 * 1000) / (100 * 0.5) * 2);
        const buffed = damage('Maximize P_DAMAGE', { unit: { stats: { atk: 1000 } }, enemy: { def: 100, buffs: { def: 100 } } });
        assert.equal(buffed.max, (1000 * 1000) / (100 * 2) * 2);
    });

    it('scales with the level correction (1 + level / 100)', () => {
        const level80 = damage('Maximize P_DAMAGE', { unit: { stats: { atk: 1000 } }, level: 80 });
        assert.equal(level80.max, (1000 * 1000) / 100 * 1.8);
    });

    it('applies the killers matching the enemy race', () => {
        const items = withItems({ 2: { killers: [{ name: 'human', physical: 50, magical: 0 }] } });
        const result = damage('Maximize P_DAMAGE', { items, unit: { stats: { atk: 1000 } }, enemy: { races: ['human'] } });
        assert.equal(result.max, (1000 * 1000) / 100 * 1.5 * 2);
        const otherRace = damage('Maximize P_DAMAGE', { items, unit: { stats: { atk: 1000 } }, enemy: { races: ['beast'] } });
        assert.equal(otherRace.max, (1000 * 1000) / 100 * 2);
    });

    it('applies the enemy elemental resistance', () => {
        const result = damage('Maximize P_DAMAGE', { unit: { stats: { atk: 1000 } }, enemy: { resists: { fire: 50 } }, innateElements: ['fire'] });
        assert.equal(result.max, (1000 * 1000) / 100 * 0.5 * 2);
    });
});

describe('calculateBuildValueWithFormula: physical skill that consumes all the MP', () => {
    // Energy Shot: 1x ATK with 0.6x of the consumed MP; the data has `mpCoef` and no `coef`
    it('is (1 + mpCoef * MP) * ATK^2 / DEF, not NaN', () => {
        const formula = { type: 'damage', value: { mechanism: 'physical', damageType: 'body', mpCoef: 0.6 } };
        const unitBuild = makeUnitBuild(ctx, { level: 100, stats: { atk: 1000, mp: 200 } });
        unitBuild.innateElements = [];
        const result = ctx.calculateBuildValueWithFormula(NO_ITEMS(), unitBuild, makeEnemy(ctx), formula, 'avg');
        assert.equal(result.max, ((1 + 0.6 * 200) * 1000 * 1000) / 100 * 2);
    });
});

describe('calculateBuildValueWithFormula: magical damage', () => {
    it('uses MAG and the enemy SPR', () => {
        const result = damage('Maximize M_DAMAGE', { unit: { stats: { mag: 800, atk: 5000 } }, enemy: { def: 1, spr: 200 } });
        assert.equal(result.max, (800 * 800) / 200 * 2);
    });
});

describe('calculateBuildValueWithFormula: stat cap of a skill (use.max)', () => {
    // a magical SPR skill: the stat it uses is limited to `max` (the data has max 99999 in practice)
    const sprSkill = (max) => ({ id: '1', name: 'test', effects: [{ effect: { area: 'ST', target: 'ENEMY',
        damage: { mechanism: 'magical', damageType: 'mind', coef: 1, use: { stat: 'spr', percent: 100, max } } } }] });
    const value = (skillData) => {
        const unitBuild = makeUnitBuild(ctx, { level: 100, stats: { spr: 1000, mag: 1 } });
        const formula = ctx.formulaFromSkill(skillData);
        unitBuild.formula = formula;
        return ctx.calculateBuildValueWithFormula(NO_ITEMS(), unitBuild, makeEnemy(ctx, { spr: 100 }), formula, 'avg');
    };

    it('uses the stat as is below the cap', () => {
        assert.equal(value(sprSkill(99999)).max, (1000 * 1000) / 100 * 2);
    });

    it('limits the stat to the cap (it used to throw a ReferenceError)', () => {
        assert.equal(value(sprSkill(50)).max, (50 * 50) / 100 * 2);
    });
});

// Only the enhancements of the skills in the formula (and the generic ones) count, nested skills included.
describe('calculateBuildValueWithFormula: skill enhancements', () => {
    const attack = { type: 'damage', value: { mechanism: 'physical', damageType: 'body', coef: 1 } };
    const skill = (id, value = attack) => ({ type: 'skill', id, value });
    const value = (formula, items) =>
        ctx.calculateBuildValueWithFormula(withItems(items), makeUnitBuild(ctx, { stats: { atk: 1000 } }), makeEnemy(ctx, {}), formula, 'avg').max;

    it('adds the enhancement of the skill to its coefficient, not the one of another skill', () => {
        const plain = value(skill('42'), {});
        assert.equal(value(skill('42'), { 2: { skillEnhancement: { 42: 1, 99: 5 } } }), plain * 2);
        assert.equal(value(skill('42'), { 2: { skillEnhancement: { allPhysicalAttacks: 0.5 } }, 3: { skillEnhancement: { allPhysicalAttacks: 0.5 } } }), plain * 2);
    });

    it('finds the skills inside other skills and multicasts', () => {
        const nested = { type: 'multicast', skills: [skill('1', { type: '+', value1: attack, value2: skill('2') })] };
        assert.deepEqual(ctx.enhancementKeys(nested).sort(), ['1', '2', 'allMagicalAttacks', 'allPhysicalAttacks', 'jumpDamage']);
    });
});
