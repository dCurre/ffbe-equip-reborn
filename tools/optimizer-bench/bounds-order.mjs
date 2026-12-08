// Builds tried with the type combinations in their order and sorted by upper bound (`optimizeFor` with a `bounds` array),
// the best value so far going on as `valueToBeat` as the runner does. Same best value expected in both.
//   node tools/optimizer-bench/bounds-order.mjs <unit> <skill id or goal> <items per type> [races a,b]
import { makeSearch, countBuilds } from './setup.mjs';
const [unit, goal, items, races] = process.argv.slice(2);
const s = makeSearch(unit, goal, { itemsPerType: +items, races: races ? races.split(',') : [] });
const c = countBuilds();
const init = s.unitBuild.buildValue ? structuredClone(s.unitBuild.buildValue) : null;
const cb = () => {};
const clone = (x) => JSON.parse(JSON.stringify(x));
const bounds = [];
s.optimizer.optimizeFor(clone(s.combos), cb, 0, 1, -Infinity, bounds);
for (const mode of ['original', 'bound']) {
  const order = s.combos.map((_, i) => i);
  if (mode === 'bound') order.sort((a, b) => bounds[b] - bounds[a]);
  s.unitBuild.buildValue = init ? structuredClone(init) : null; let best = -Infinity, t = Date.now(); c.builds = 0;
  for (const i of order) s.optimizer.optimizeFor(clone([s.combos[i]]), (b, v) => { if (v.avg > best) best = v.avg; }, 0, 1, best);
  console.log(mode, 'combos', order.length, 'best', best, 'builds', c.builds, 'ms', Date.now() - t);
}
