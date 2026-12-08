import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadBuilderEnv, makeBaseValues } from './helpers/builderEnv.js';

const ctx = loadBuilderEnv();
const pots = { hp: 900, mp: 150, atk: 65, def: 65, mag: 65, spr: 65 };
const nv = { hp: 5101, mp: 344, atk: 450, def: 224, mag: 192, spr: 187 };
const nvMin = { hp: 1683, mp: 114, atk: 149, def: 74, mag: 63, spr: 62 };
// Blade Breaker Esther NV+: the stats of the NV and of the NV+ form
const esther = {
    max_rarity: 'NV', nvPlus: true, equip: [], skills: [],
    stats: {
        maxStats: { hp: 5400, mp: 350, atk: 450, def: 230, mag: 170, spr: 200 },
        minStats: { hp: 1782, mp: 116, atk: 149, def: 76, mag: 56, spr: 66 },
        pots,
        plus: {
            maxStats: { hp: 5940, mp: 385, atk: 470, def: 253, mag: 187, spr: 220 },
            minStats: { hp: 1960, mp: 127, atk: 155, def: 83, mag: 62, spr: 73 },
        },
    },
};
const build = (unit, level, overLevel = 0) => {
    const unitBuild = new ctx.UnitBuild(unit, undefined, makeBaseValues());
    unitBuild.level = level;
    unitBuild.overLevel = overLevel;
    return unitBuild.stats;
};

describe('the over levels', () => {
    it('add 1% of the maximum stats each to an NV+ unit (stats read in game: level 127, over level 3)', () => {
        assert.deepEqual(build(esther, 127, 3), { hp: 6038, mp: 390, atk: 477, def: 256, mag: 189, spr: 223 });
    });

    it('are none at the maximum level of an NV unit: its maximum stats', () => {
        const lasswell = { max_rarity: 'NV', equip: [], skills: [], stats: { maxStats: nv, minStats: nvMin, pots } };
        assert.deepEqual(build(lasswell, 120), nv);
    });

    it('add the same share to an NV unit', () => {
        const lasswell = { max_rarity: 'NV', equip: [], skills: [], stats: { maxStats: nv, minStats: nvMin, pots } };
        assert.equal(build(lasswell, 120, 10).hp, 5101 + 510);
    });

    it('count as levels for the level correction of the damage', () => {
        const unitBuild = new ctx.UnitBuild(esther, undefined, makeBaseValues());
        unitBuild.level = 130;
        assert.equal(ctx.getDamageMultiplier(unitBuild).max, 2.3);
        unitBuild.overLevel = 10;
        assert.equal(ctx.getDamageMultiplier(unitBuild).max, 2.4);
    });
});
