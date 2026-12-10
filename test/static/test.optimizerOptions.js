import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ENEMY, runOptimizer } from './helpers/optimizerRun.js';

// The options of the Builder that change which items the optimizer may use: owned items only, forced TMR / STMR, Espers.
// Rain, "Power Break" vs a def 500 enemy, the first combinations of types (a full search takes minutes in one thread).
const COMBOS = 12;
const run = (options) => runOptimizer('100000102', '201130', { enemy: ENEMY, maxCombos: COMBOS, ...options });
// an empty slot can be null or an object without id
const itemIds = (build) => build.slice(0, 10).filter((i) => i && i.id).map((i) => i.id);

describe('build optimizer, owned items only', () => {
    const free = run();
    const owned = Object.fromEntries(itemIds(free.best.build).slice(0, 3).map((id) => [id, 1]));
    const limited = run({ inventory: owned });

    it('uses only items of the inventory', () => {
        for (const id of itemIds(limited.best.build)) assert.ok(owned[id], `${id} is not owned`);
    });

    it('never uses more copies than owned', () => {
        const used = {};
        for (const id of itemIds(limited.best.build)) used[id] = (used[id] || 0) + 1;
        for (const [id, count] of Object.entries(used)) assert.ok(count <= owned[id], `${id} used ${count} times`);
    });

    it('with an empty inventory equips nothing', () => {
        const empty = run({ inventory: {} });
        assert.deepEqual(itemIds(empty.best?.build ?? []), []);
    });

    it('never beats the search that may use every item', () => {
        assert.ok(limited.best.value.avg <= free.best.value.avg);
    });
});

describe('build optimizer, forced TMR / STMR', () => {
    // a unit with a TMR and an STMR in the data (Rain has none)
    const forced = runOptimizer('100012405', '219360', { enemy: ENEMY, maxCombos: COMBOS, forceTmrAbility: true });

    it('has a TMR or STMR for the unit to force', () => {
        assert.ok(forced.dataStorage.availableTmr || forced.dataStorage.availableStmr);
    });

    it('puts the TMR or the STMR in every type combination', () => {
        const { availableTmr, availableStmr } = forced.dataStorage;
        const wanted = [availableTmr, availableStmr].filter(Boolean).map((i) => i.id);
        assert.ok(forced.combos.length > 0);
        for (const combo of forced.combos) {
            assert.ok(combo.fixedItems.some((i) => i && wanted.includes(i.id)), 'a combination without the forced item');
        }
    });

    it('builds with the forced item', () => {
        const { availableTmr, availableStmr } = forced.dataStorage;
        const wanted = [availableTmr, availableStmr].filter(Boolean).map((i) => i.id);
        assert.ok(itemIds(forced.best.build).some((id) => wanted.includes(id)));
    });
});

describe('build optimizer, Espers', () => {
    const without = run();
    const withEsper = run({ useEspers: true });

    it('puts an Esper in its slot', () => {
        assert.ok(withEsper.best.build[11], 'no Esper in slot 11');
        assert.equal(without.best.build[11] ?? null, null);
    });

    it('never does worse than without the Esper', () => {
        assert.ok(withEsper.best.value.avg >= without.best.value.avg);
    });
});
