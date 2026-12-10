// The optimizer search of one unit as the Builder page runs it (espers, vision cards, page goals), in one thread, for
// the optimizer benchmarks. Needs the compiled core: `npx tsc -p tsconfig.core.json` (npm test does it).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';
import { core as ctx } from '../../test/static/helpers/core.js';
import { makeBaseValues, makeEnemy } from '../../test/static/helpers/builderEnv.js';

const root = new URL('../../', import.meta.url);
const read = (name) => JSON.parse(fs.readFileSync(new URL(`public/ALL/${name}.json`, root), 'utf8'));

// the page goals and vision cards are app code (not in the compiled core): bundled for node
async function bundle(source, name) {
  const outfile = new URL(`.tmp/optimizer-bench/${name}.mjs`, root);
  buildSync({ entryPoints: [fileURLToPath(new URL(source, root))], bundle: true, format: 'esm', platform: 'node', outfile: fileURLToPath(outfile), logLevel: 'error' });
  return import(outfile.href);
}
const { formulaByGoal } = await bundle('src/app/features/builder/shared/goal.ts', 'goal');
const { cardsAsItems } = await bundle('src/app/game/helpers/vision-cards.ts', 'vision-cards');
const unitsWithPassives = read('unitsWithPassives');
const unitsWithSkill = read('unitsWithSkill');
const allItems = [...read('data'), ...cardsAsItems(read('visionCards'))];
const builderEspers = read('defaultBuilderEspers');

// The first N items of each type by raw stat sum (every vision card and EX ability): a smaller pool for a full search.
function prune(items, perType) {
  const score = (i) => ['hp', 'mp', 'atk', 'def', 'mag', 'spr'].reduce((s, k) => s + (i[k] || 0) + (i[k + '%'] || 0) * 10, 0);
  const byType = {};
  for (const i of items) (byType[i.exAbility ? 'exAbility' : i.type] ||= []).push(i);
  const kept = new Set();
  for (const [type, list] of Object.entries(byType)) {
    list.sort((a, b) => score(b) - score(a) || String(a.id).localeCompare(String(b.id)));
    list.slice(0, type === 'exAbility' || type === 'visionCard' ? Infinity : perType).forEach((i) => kept.add(i));
  }
  return items.filter((i) => kept.has(i));
}

/**
 * A fresh search: `goal` is a skill id of the unit, a page goal (`physicalDamage`, `heal`...) or `stat:<name>`. Options: items per type
 * (Infinity: all), enemy races, a fire resist condition (`resist`: percent), `useUpperBound`, `tryEquipSources` (the "Allow use of" option).
 */
export function makeSearch(unitId, goal, { itemsPerType = Infinity, races = [], resist = 0, useUpperBound = true, tryEquipSources = false } = {}) {
  const unit = unitsWithPassives[unitId];
  const skills = unitsWithSkill[unitId];
  const stats = {};
  for (const s of Object.keys(unit.stats.maxStats)) stats[s] = unit.stats.maxStats[s] + (unit.stats.pots?.[s] || 0);
  let formula = goal.startsWith('stat:')
    ? { type: 'value', name: goal.slice(5) } // a stat goal: `stat:chainMastery`
    : formulaByGoal[goal]
      ? structuredClone(formulaByGoal[goal])
      : ctx.formulaFromSkill([...skills.actives, ...skills.magics].find((s) => s.id === goal));
  if (resist) {
    formula = ctx.makeSureFormulaHaveSimpleConditions(formula, { forcedElements: [], ailmentImunity: [], elementalResist: { fire: resist }, various: [] });
  }
  const unitBuild = new ctx.UnitBuild(unit, [], makeBaseValues(stats));
  unitBuild.form.setUnit(unit);
  unitBuild.form.baseValues = makeBaseValues(stats);
  unitBuild.level = 100;
  unitBuild.innateElements = [];
  unitBuild.formula = formula;
  const enemyStats = makeEnemy(ctx, { def: 500, spr: 300, races });
  const espers = {};
  for (const e of builderEspers) espers[e.id] = ctx.getEsperItem(e);
  const ds = new ctx.DataStorage({ currentBuild: () => unitBuild, ownedUnits: () => null, itemEnchantments: () => null });
  ds.setData(structuredClone(prune(allItems, itemsPerType)));
  ds.setUnitBuild(unitBuild);
  ds.itemsToExclude = [];
  ds.prepareData([], enemyStats, {}, formula);
  const combos = new ctx.TypeCombinationGenerator(false, false, tryEquipSources, unitBuild, ds.dualWieldSources, ds.equipSources, ds.dataByType, ds.weaponsByTypeAndHands, false, ds).generateTypeCombinations();
  const optimizer = new ctx.BuildOptimizer(ds.itemWithVariation, () => {});
  optimizer.unitBuild = unitBuild;
  optimizer.useUpperBound = useUpperBound;
  Object.assign(optimizer, { dataByType: ds.dataByType, dataWithCondition: ds.dataWithCondition, enemyStats, useEspers: true, espers, alreadyUsedEspers: [], goalVariation: 'avg', desirableElements: ds.desirableElements });
  return { ctx, optimizer, combos, unitBuild };
}

/** Counts the builds valued (`tryEsper`) from now on. */
export function countBuilds() {
  const P = ctx.BuildOptimizer.prototype;
  const tryEsper = P.tryEsper;
  const counter = { builds: 0 };
  P.tryEsper = function (...args) {
    counter.builds++;
    return tryEsper.apply(this, args);
  };
  return counter;
}

/** Runs combinations [first, first + count) and returns the best build: value, free slots, item ids. */
export function runSearch({ optimizer, combos }, { first = 0, count = Infinity } = {}) {
  let best = null;
  optimizer.optimizeFor(JSON.parse(JSON.stringify(combos.slice(first, first + count))), (build, value, freeSlots) => {
    best = { value: value.avg, freeSlots, ids: build.slice(0, 13).map((i) => i && i.id).join(',') };
  });
  return best;
}

/** `--name value` options of the command line, and the other arguments. */
export function parseArgs(argv = process.argv.slice(2)) {
  const options = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) options[argv[i].slice(2)] = argv[++i];
    else rest.push(argv[i]);
  }
  return { options, rest };
}

/** The search options of the command line: --items, --races a,b, --resist. */
export function searchOptions(options) {
  return {
    itemsPerType: options.items ? Number(options.items) : Infinity,
    races: options.races ? options.races.split(',') : [],
    resist: options.resist ? Number(options.resist) : 0,
  };
}
