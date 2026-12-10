import fs from 'node:fs';
import { loadOptimizerEnv } from './optimizerEnv.js';
import { core } from './core.js';
import { makeBaseValues, makeEnemy } from './builderEnv.js';

const DATA = new URL('../../../public/ALL/', import.meta.url);
const readJson = (name) => JSON.parse(fs.readFileSync(new URL(name, DATA), 'utf8'));
const passives = readJson('unitsWithPassives.json');
const withSkills = readJson('unitsWithSkill.json');
const items = readJson('data.json');
const ESPERS = {};
for (const esper of readJson('defaultBuilderEspers.json')) ESPERS[esper.id] = core.getEsperItem(esper);

// Keeps the first N items of each type by raw stat sum (ids stay grouped, as DataStorage expects): a smaller pool makes the full search fast.
function pruneItems(all, perType) {
    if (perType === Infinity) return all;
    const score = (i) => ['hp', 'mp', 'atk', 'def', 'mag', 'spr'].reduce((sum, k) => sum + (i[k] || 0) + (i[k + '%'] || 0) * 10, 0);
    const kept = new Set();
    const byType = {};
    // the EX abilities are a pool of their own, as in the optimizer
    for (const item of all) (byType[item.exAbility ? 'exAbility' : item.type] ||= []).push(item);
    for (const [type, list] of Object.entries(byType)) {
        list.sort((a, b) => score(b) - score(a) || String(a.id).localeCompare(String(b.id)));
        // all the EX abilities: few per unit, and their static stats are not in the score
        list.slice(0, type === 'exAbility' ? Infinity : perType).forEach((i) => kept.add(i));
    }
    return all.filter((i) => kept.has(i));
}

// Same sequence as optimize() in builder.js + optimizerWebWorker.js, run in one thread.
export function runOptimizer(unitId, skillId, { enemy = {}, maxCombos = Infinity, itemsPerType = Infinity, part = 0, parts = 1, useUpperBound = true, valueToBeat, inventory = null, forceTmrAbility = false, useEspers = false } = {}) {
    const ctx = loadOptimizerEnv();
    const unit = passives[unitId];
    const stats = {};
    for (const stat of Object.keys(unit.stats.maxStats)) stats[stat] = unit.stats.maxStats[stat] + (unit.stats.pots?.[stat] || 0);
    const skill = [...withSkills[unitId].actives, ...withSkills[unitId].magics].find((s) => s.id === skillId);
    const formula = ctx.formulaFromSkill(skill);

    const unitBuild = new ctx.UnitBuild(unit, [], makeBaseValues(stats));
    unitBuild.form.setUnit(unit);
    unitBuild.form.baseValues = makeBaseValues(stats); // setUnit resets them
    unitBuild.level = 100;
    unitBuild.innateElements = [];
    unitBuild.formula = formula;
    const enemyStats = makeEnemy(ctx, enemy);

    const dataStorage = new ctx.DataStorage({ currentBuild: () => unitBuild, ownedUnits: () => null, itemEnchantments: () => null });
    dataStorage.setData(structuredClone(pruneItems(items, itemsPerType)));
    dataStorage.setUnitBuild(unitBuild);
    dataStorage.itemsToExclude = [];
    // `inventory` (item id -> copies owned): the owned items only
    if (inventory) {
        dataStorage.itemInventory = { visionCardsLevels: {}, ...inventory };
        dataStorage.onlyUseOwnedItems = true;
    }
    dataStorage.prepareData([], enemyStats, {}, formula);

    const combos = new ctx.TypeCombinationGenerator(false, false, false, unitBuild, dataStorage.dualWieldSources, dataStorage.equipSources, dataStorage.dataByType, dataStorage.weaponsByTypeAndHands, forceTmrAbility, dataStorage).generateTypeCombinations();

    const optimizer = new ctx.BuildOptimizer(dataStorage.itemWithVariation, () => {});
    optimizer.unitBuild = unitBuild;
    optimizer.useUpperBound = useUpperBound;
    Object.assign(optimizer, {
        dataByType: dataStorage.dataByType, dataWithCondition: dataStorage.dataWithCondition, dualWieldSources: dataStorage.dualWieldSources,
        enemyStats, useEspers, espers: useEspers ? ESPERS : {}, alreadyUsedEspers: [], goalVariation: 'avg', desirableElements: dataStorage.desirableElements,
    });
    let best = null;
    optimizer.optimizeFor(JSON.parse(JSON.stringify(combos.slice(0, maxCombos))), (build, value, freeSlots) => {
        if (!best || value.avg > best.value.avg) best = { build, value, freeSlots };
    }, part, parts, valueToBeat);
    return { ctx, unit, unitBuild, formula, enemyStats, dataStorage, combos, best, optimizer };
}

export const ENEMY = { def: 500, spr: 300 };

// The units the optimizer tests run, each with a different shape of build: [unit, skill, enemy].
export const OPTIMIZER_CASES = [
    ['100000102', '201130', ENEMY], // Rain: one weapon + shield
    ['100012405', '219360', ENEMY], // item based passive, single wield
    ['100037717', '1001010', { ...ENEMY, races: ['human', 'beast'] }], // dual wield, killers
    ['216000107', '1456250', { ...ENEMY, races: ['human'] }], // NV+ (EX ability), item based passive
];

// A worker session driven by JSON messages, as the Web Worker does: its answers are collected in `answers`.
export function startSession({ unit, unitBuild, formula, enemyStats, dataStorage }, number) {
    const sent = (message) => JSON.parse(JSON.stringify(message)); // what crosses postMessage(JSON.stringify(...))
    const answers = [];
    const session = new core.OptimizerSession((answer) => answers.push(sent(answer)));
    session.handle(sent({ type: 'init', allItemVersions: dataStorage.itemWithVariation, number }));
    session.handle(sent({
        type: 'setData', unit, fixedItems: [], baseValues: unitBuild.baseValues, level: 100, exAwakeningLevel: 0, innateElements: [],
        monsterAttackFormula: null, formula, dataByType: dataStorage.dataByType, dataWithCondition: dataStorage.dataWithCondition,
        enemyStats, useEspers: false, espers: {}, alreadyUsedEspers: [], goalVariation: 'avg', desirableElements: dataStorage.desirableElements,
    }));
    return { session, answers, sent };
}
