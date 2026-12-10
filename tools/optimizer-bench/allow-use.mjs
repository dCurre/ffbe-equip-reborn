// Time of the search with the "Allow use of" option off and on (the first case of each unit of cases.txt): builds tried, time, same best build?
//   node tools/optimizer-bench/allow-use.mjs [--items 20] [--cases file (unit and goal per line, default cases.txt)]
import fs from 'node:fs';
import { countBuilds, makeSearch, parseArgs, runSearch, searchOptions } from './setup.mjs';

const { options } = parseArgs();
const seen = new Set();
const cases = fs.readFileSync(options.cases || new URL('./cases.txt', import.meta.url), 'utf8').trim().split(/\r?\n/).map((l) => l.trim().split(/\s+/)).filter(([u]) => !seen.has(u) && seen.add(u));
const counter = countBuilds();
const run = (unit, goal, tryEquipSources) => {
  const search = makeSearch(unit, goal, { ...searchOptions({ items: '20', ...options }), tryEquipSources });
  counter.builds = 0;
  const start = Date.now();
  const best = runSearch(search);
  return { best, builds: counter.builds, ms: Date.now() - start, combos: search.combos.length };
};
let off = 0, on = 0;
for (const [unit, goal] of cases) {
  const a = run(unit, goal, false), b = run(unit, goal, true);
  off += a.ms; on += b.ms;
  console.log(`${unit} ${goal}`.padEnd(32), `combos ${a.combos}->${b.combos}`.padEnd(18), `builds ${a.builds}->${b.builds}`.padEnd(28), `${a.ms}->${b.ms} ms (x${(b.ms / a.ms).toFixed(1)})`.padEnd(26), `value ${a.best?.value}->${b.best?.value}`);
}
console.log(`total ${off} ms -> ${on} ms (x${(on / off).toFixed(1)})`);
