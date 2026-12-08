// Time of the first builds of a search (default 4 M), to compare a change of the value calculation (same builds).
//   node tools/optimizer-bench/speed.mjs <unit> <skill id or goal> [--builds 4000000] [--items n] [--races a,b] [--resist 30] [--cut]
import { countBuilds, makeSearch, parseArgs, runSearch, searchOptions } from './setup.mjs';

const args = process.argv.slice(2);
const { options, rest } = parseArgs(args.filter((arg) => arg !== '--cut'));
const [unit, goal] = rest;
const limit = Number(options.builds || 4_000_000);
const search = makeSearch(unit, goal, { ...searchOptions(options), useUpperBound: args.includes('--cut') });
const counter = countBuilds();
const start = Date.now();
const P = search.ctx.BuildOptimizer.prototype;
const tryEsper = P.tryEsper;
P.tryEsper = function (...args) {
  if (counter.builds >= limit) {
    console.log(`${counter.builds} builds ${Date.now() - start} ms`);
    process.exit(0);
  }
  return tryEsper.apply(this, args);
};
const best = runSearch(search);
console.log(`${counter.builds} builds ${Date.now() - start} ms (whole search)`, JSON.stringify(best));
