// The best build of every case of cases.txt (one thread, as the page: espers + vision cards), one line per case, to compare
// two versions of the code: run it, `git stash`, `npx tsc -p tsconfig.core.json`, run it again, diff the two outputs.
// Env: ITEMS (items per type, default 15), COMBOS (combinations per case, default all), RACES=human,demon (also fire resist 30).
//   node tools/optimizer-bench/best.mjs > new.txt   (the builds tried and the time go to stderr)
import { makeSearch, runSearch, countBuilds } from './setup.mjs';
import fs from 'node:fs';
const cases = fs.readFileSync(new URL('./cases.txt', import.meta.url), 'utf8').trim().split(/\r?\n/).map((l) => l.trim().split(' '));
const extra = process.env.RACES ? { races: process.env.RACES.split(','), resist: 30 } : {};
const c = countBuilds(); let total = 0; const t0 = Date.now();
for (const [u, g] of cases) { c.builds = 0; const s = makeSearch(u, g, { itemsPerType: process.env.ITEMS ? +process.env.ITEMS : 15, ...extra }); const b = runSearch(s, { count: process.env.COMBOS ? +process.env.COMBOS : Infinity }); total += c.builds; console.log(u, g, JSON.stringify(b), c.builds); }
console.error('builds', total, 'ms', Date.now() - t0);
