// The search with the upper bound (`BuildOptimizer.upperBound`) against the full one: same best build, value and free
// slots? Builds tried and time of each.
//   node tools/optimizer-bench/compare.mjs <unit> <skill id or goal> [--items 15] [--races human,demon] [--resist 30] [--combos n --first i]
//   node tools/optimizer-bench/compare.mjs --cases tools/optimizer-bench/cases.txt [same options]
import fs from 'node:fs';
import { countBuilds, makeSearch, parseArgs, runSearch, searchOptions } from './setup.mjs';

const { options, rest } = parseArgs();
const cases = options.cases
  ? fs.readFileSync(options.cases, 'utf8').trim().split(/\r?\n/).map((line) => line.trim().split(/\s+/))
  : [rest];
const counter = countBuilds();
const range = { first: Number(options.first || 0), count: options.combos ? Number(options.combos) : Infinity };
const total = { same: 0, different: 0, fullBuilds: 0, cutBuilds: 0, fullMs: 0, cutMs: 0 };
const run = (unit, goal, useUpperBound) => {
  const search = makeSearch(unit, goal, { ...searchOptions(options), useUpperBound });
  counter.builds = 0;
  const start = Date.now();
  const best = runSearch(search, range);
  return { best, builds: counter.builds, ms: Date.now() - start };
};
for (const [unit, goal] of cases) {
  const full = run(unit, goal, false);
  const cut = run(unit, goal, true);
  const same = JSON.stringify(full.best) === JSON.stringify(cut.best);
  total[same ? 'same' : 'different']++;
  total.fullBuilds += full.builds;
  total.cutBuilds += cut.builds;
  total.fullMs += full.ms;
  total.cutMs += cut.ms;
  console.log(`${unit} ${goal}`.padEnd(42), String(full.builds).padStart(11), String(cut.builds).padStart(10), `${full.ms} ms`.padStart(11), `${cut.ms} ms`.padStart(10), same ? 'same' : `DIFFERENT ${JSON.stringify(full.best)} ${JSON.stringify(cut.best)}`);
}
console.log(JSON.stringify(total));
