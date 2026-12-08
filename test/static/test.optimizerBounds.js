import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ENEMY, OPTIMIZER_CASES, runOptimizer, startSession } from './helpers/optimizerRun.js';

// The runner asks every worker for the best value each type combination can reach (`bounds`) and starts with the best
// ones. The bounds must be safe and the order must not change the best build.
const clone = (x) => JSON.parse(JSON.stringify(x));
const ids = (best) => JSON.stringify(best?.build.slice(0, 13).map((i) => i && i.id));

/** The combinations one by one, in `order`, each worker-like (the best value so far goes on as `valueToBeat`). */
function searchInOrder({ optimizer, unitBuild, combos }, order, useUpperBound = true) {
    const empty = clone(unitBuild.buildValue);
    unitBuild.buildValue = clone(empty);
    optimizer.useUpperBound = useUpperBound;
    let best = null;
    for (const i of order) {
        optimizer.optimizeFor(clone([combos[i]]), (build, value, freeSlots) => {
            if (!best || value.avg > best.value.avg) best = { build, value, freeSlots };
        }, 0, 1, best ? best.value.avg : -Infinity);
    }
    unitBuild.buildValue = empty;
    return best;
}
const boundsOf = ({ optimizer, combos }) => {
    const bounds = [];
    optimizer.optimizeFor(clone(combos), () => {}, 0, 1, -Infinity, bounds);
    return bounds;
};

describe('optimizer bounds of the type combinations', () => {
    for (const [unitId, skillId, enemy] of OPTIMIZER_CASES) {
        const run = runOptimizer(unitId, skillId, { enemy, itemsPerType: 12, maxCombos: 0 });
        const all = run.combos.slice(0, 8).map((_, i) => i);

        it(`gives each combination a bound not below its best value (${unitId}/${skillId})`, () => {
            const bounds = boundsOf(run);
            assert.equal(bounds.length, run.combos.length);
            for (const i of all) {
                const best = searchInOrder(run, [i], false);
                if (best) assert.ok(bounds[i] >= best.value.avg, `combination ${i}: bound ${bounds[i]} < ${best.value.avg}`);
            }
        });

        it(`finds the same best build with the combinations by bound (${unitId}/${skillId})`, () => {
            const bounds = boundsOf(run);
            const byBound = [...all].sort((a, b) => bounds[b] - bounds[a]);
            const sorted = searchInOrder(run, byBound);
            const original = searchInOrder(run, all);
            assert.equal(sorted.value.avg, original.value.avg);
            assert.equal(ids(sorted), ids(original));
            assert.equal(sorted.freeSlots, original.freeSlots);
        });

        it(`leaves the search after it unchanged (${unitId}/${skillId})`, () => {
            const before = searchInOrder(run, all);
            boundsOf(run);
            const after = searchInOrder(run, all);
            assert.equal(after.value.avg, before.value.avg);
            assert.equal(ids(after), ids(before));
        });
    }

    it('answers 0 for a formula whose bound is not sure (the search keeps its order)', () => {
        const run = runOptimizer('100000102', '201130', { enemy: ENEMY, itemsPerType: 12, maxCombos: 0 });
        run.optimizer.useUpperBound = false;
        assert.ok(boundsOf(run).every((bound) => bound === 0));
    });
});

describe('OptimizerSession, bounds message', () => {
    it('answers with one bound per combination and the number of the worker, then still optimizes', () => {
        const run = runOptimizer('100000102', '201130', { enemy: ENEMY, itemsPerType: 12, maxCombos: 0 });
        const { combos } = run;
        const best = searchInOrder(run, [0, 1, 2, 3]);
        const { session, answers, sent } = startSession(run, 5);
        session.handle(sent({ type: 'bounds', typeCombinations: combos.slice(0, 4) }));
        const boundsAnswers = () => answers.filter((a) => a.type === 'bounds');
        assert.equal(boundsAnswers().length, 1);
        assert.equal(boundsAnswers()[0].number, 5);
        assert.equal(boundsAnswers()[0].bounds.length, 4);
        session.handle(sent({ type: 'bounds', typeCombinations: [] }));
        assert.deepEqual(boundsAnswers()[1], { type: 'bounds', number: 5, bounds: [] });

        session.handle(sent({ type: 'optimize', typeCombinations: combos.slice(0, 4) }));
        const found = answers.filter((a) => a.type === 'betterBuildFound');
        assert.equal(Math.max(...found.map((a) => a.value.avg)), best.value.avg);
    });
});
