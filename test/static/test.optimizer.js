import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ENEMY, OPTIMIZER_CASES, runOptimizer } from './helpers/optimizerRun.js';

// End-to-end optimizer on real GL data: Rain, "Power Break" (physical damage) vs a def 500 enemy.
// Only the first combinations of types are run: the full search takes minutes in a single thread
// (the browser splits it across Web Workers).
const COMBOS = 12;
const run = () => runOptimizer('100000102', '201130', { enemy: ENEMY, maxCombos: COMBOS });
const first = run();

describe('build optimizer (real GL data, first type combinations)', () => {
    it('finds a build with a finite positive value', () => {
        assert.ok(Number.isFinite(first.best.value.avg) && first.best.value.avg > 0);
    });

    it('reports the same value as a direct calculation of the build', () => {
        const { ctx, unitBuild, enemyStats, formula, best } = first;
        const value = ctx.calculateBuildValueWithFormula(best.build, unitBuild, enemyStats, formula, 'avg');
        assert.equal(value.avg, best.value.avg);
    });

    it('beats the unit with nothing equipped', () => {
        const { ctx, unitBuild, enemyStats, formula, best } = first;
        const naked = ctx.calculateBuildValueWithFormula([], unitBuild, enemyStats, formula, 'avg');
        assert.ok(best.value.avg > naked.avg);
    });

    it('puts only equippable item types in each slot', () => {
        const { unitBuild, best } = first;
        best.build.slice(0, 13).forEach((item, slot) => {
            if (item && !item.placeHolder) assert.ok(unitBuild.equipable[slot].includes(item.type), `slot ${slot}: ${item.name} (${item.type})`);
        });
    });

    it('never uses more copies of an item than are available, nor two unstackable ones', () => {
        const { ctx, best } = first;
        const counts = {};
        for (const item of best.build.slice(0, 13)) if (item && !item.placeHolder) counts[item.id] = (counts[item.id] || 0) + 1;
        for (const [id, count] of Object.entries(counts)) {
            const item = best.build.find((i) => i && i.id === id);
            assert.ok(count <= 4, `${item.name} x${count}`);
            if (!ctx.isStackable(item)) assert.equal(count, 1, item.name);
        }
    });

    it('is deterministic', () => {
        const second = run();
        assert.equal(second.best.value.avg, first.best.value.avg);
        const ids = (r) => JSON.stringify(r.best.build.map((i) => i && i.id));
        assert.equal(ids(second), ids(first));
    });

    it('never gives an EX ability to a unit that is not NV+', () => {
        assert.ok(!first.best.build.slice(0, 13).some((item) => item?.exAbility));
    });
});

// Clive Rosfield (NV+), "Gouge": the EX ability slot (12) takes an EX ability, the materia slots never do.
describe('build optimizer, EX ability slot of an NV+ unit', () => {
    const { best } = runOptimizer('216000107', '1456250', { enemy: ENEMY, maxCombos: 2, itemsPerType: 20 });

    it('puts an EX ability in slot 12', () => {
        assert.ok(best.build[12]?.exAbility, best.build[12]?.name);
    });

    it('puts no EX ability in the materia slots', () => {
        for (const slot of [6, 7, 8, 9]) assert.ok(!best.build[slot]?.exAbility, best.build[slot]?.name);
    });
});


// The page splits a combination in parts between the workers: together the parts find the build of the whole search.
describe('build optimizer, combination split in parts', () => {
    const options = { enemy: ENEMY, maxCombos: 2, itemsPerType: 20 };
    const whole = runOptimizer('216000107', '1456250', options).best;
    const ids = (best) => JSON.stringify(best.build.slice(0, 13).map((i) => i && i.id));

    for (const parts of [2, 3, 7]) {
        it(`finds the same best build in ${parts} parts`, () => {
            const results = Array.from({ length: parts }, (_, part) => runOptimizer('216000107', '1456250', { ...options, part, parts }).best);
            const best = results.filter(Boolean).reduce((a, b) => (b.value.avg > a.value.avg ? b : a));
            assert.equal(best.value.avg, whole.value.avg);
            assert.equal(ids(best), ids(whole));
        });
    }
});

// The search skips the branches whose upper bound (optimistic items in the free slots) is below the best value so far:
// it must find the build of the search that tries everything.
describe('build optimizer, upper bound', () => {
    const ids = (best) => JSON.stringify(best.build.slice(0, 13).map((i) => i && i.id));
    for (const [unitId, skillId, enemy] of OPTIMIZER_CASES) {
        it(`finds the build of the full search (${unitId}/${skillId})`, () => {
            const options = { enemy, itemsPerType: 15, maxCombos: 6 };
            const full = runOptimizer(unitId, skillId, { ...options, useUpperBound: false }).best;
            const cut = runOptimizer(unitId, skillId, options).best;
            assert.equal(cut.value.avg, full.value.avg);
            assert.equal(ids(cut), ids(full));
            assert.equal(cut.freeSlots, full.freeSlots);
        });
    }

    it('gives, for each combination, a bound, the highest not below the best value (the runner starts with the best bounds)', () => {
        const options = { enemy: ENEMY, itemsPerType: 15, maxCombos: 6 };
        const { optimizer, combos } = runOptimizer('100000102', '201130', options);
        const bounds = [];
        optimizer.optimizeFor(JSON.parse(JSON.stringify(combos.slice(0, 6))), () => {}, 0, 1, -Infinity, bounds);
        assert.equal(bounds.length, Math.min(6, combos.length));
        const full = runOptimizer('100000102', '201130', { ...options, useUpperBound: false }).best;
        assert.ok(Math.max(...bounds) >= full.value.avg);
    });

    it('still finds a build that only equals the value to beat (another worker found it)', () => {
        const options = { enemy: ENEMY, itemsPerType: 15, maxCombos: 6 };
        const full = runOptimizer('100000102', '201130', options).best;
        const cut = runOptimizer('100000102', '201130', { ...options, valueToBeat: full.value.avg }).best;
        assert.equal(ids(cut), ids(full));
    });

    it('is used only for formulas that grow with the items', async () => {
        const { growsWithItems } = await import('../../.tmp/core/builder/upper-bound.js');
        const damage = { type: 'skill', id: '1', value: { type: 'damage', value: { mechanism: 'physical', coef: 1 } } };
        const value = (name) => ({ type: 'value', name });
        const resist = { type: '>', value1: value('resist|fire.percent'), value2: { type: 'constant', value: 30 } };
        assert.equal(growsWithItems(damage), true);
        assert.equal(growsWithItems({ type: 'condition', condition: resist, formula: damage }), true);
        assert.equal(growsWithItems({ type: '*', value1: damage, value2: { type: 'constant', value: 2 } }), true);
        assert.equal(growsWithItems({ type: '-', value1: damage, value2: value('def') }), false);
        assert.equal(growsWithItems({ type: '/', value1: value('spr'), value2: { type: 'constant', value: 2 } }), true);
        assert.equal(growsWithItems({ type: '/', value1: value('spr'), value2: { type: 'constant', value: 0 } }), false);
        assert.equal(growsWithItems({ type: '/', value1: value('hp'), value2: value('monsterDamage') }), false);
        assert.equal(growsWithItems(value('monsterDamage')), false);
        assert.equal(growsWithItems(value('chainMastery')), true);
        assert.equal(growsWithItems({ type: '>', value1: value('atk'), value2: value('mag') }), false);
    });

    it('makes an item with the best of every field', async () => {
        const { optimisticItem } = await import('../../.tmp/core/builder/upper-bound.js');
        const item = optimisticItem(
            [
                { id: 'a', type: 'accessory', atk: 10, 'atk%': 30, killers: [{ name: 'human', physical: 50 }], staticStats: { atk: 5 } },
                { id: 'b', type: 'accessory', atk: 25, killers: [{ name: 'human', physical: 20, magical: 40 }, { name: 'beast', physical: 10 }],
                    notStackableSkills: { 1: { staticStats: { atk: 40 } } } },
                { id: 'c', type: 'accessory', placeHolder: true, atk: 999 },
                null,
            ],
            'accessory',
        );
        assert.equal(item.atk, 25);
        assert.equal(item['atk%'], 30);
        assert.deepEqual(item.killers, [{ name: 'human', physical: 50, magical: 40 }, { name: 'beast', physical: 10 }]);
        assert.deepEqual(item.staticStats, { atk: 40 }); // the not stackable stat, counted once
        assert.equal(item.notStackableSkills, undefined);
        assert.equal(item.type, 'accessory');
        assert.ok(item.id !== 'a' && item.id !== 'b');
    });
});

// The search goes on with the same build array for the other espers, EX abilities and materia: freeing the materia
// slots of a better build must happen on a copy, or the next builds of the branch are valued without that materia.
describe('build optimizer, free slots of a better build', () => {
    it('does not empty the slots of the build the search goes on with', async () => {
        const { MATERIA_SLOTS } = await import('../../.tmp/core/builder/slots.js');
        const { best } = runOptimizer('100000102', '201130', { enemy: ENEMY, itemsPerType: 15, maxCombos: 2 });
        const { optimizer, unitBuild } = runOptimizer('100000102', '201130', { enemy: ENEMY, itemsPerType: 15, maxCombos: 0 });
        optimizer.betterBuildFoundCallback = () => {};
        optimizer.buildCounterUpdateCallback = () => {};
        const build = best.build.slice();
        const slot = MATERIA_SLOTS[MATERIA_SLOTS.length - 1];
        const useless = { id: 'useless', name: 'Useless materia', type: 'materia' };
        build[slot] = useless; // adds nothing: tryLessSlots frees it
        optimizer.tryEsper(build, null, []);
        assert.equal(build[slot], useless);
        assert.equal(unitBuild.build[slot], null); // the best build kept has the slot free
    });
});
