// How many builds a perfect upper bound would skip: the full search, the true best value of every branch (node of
// `findBestBuildForCombination`), counted as skipped when it is below the best value found before the branch (what
// `upperBound` compares with). Compare with the builds the real bound skips (compare.mjs) to see how loose it is.
//   node tools/optimizer-bench/potential.mjs <unit> <skill id or goal> --items 15 [--races a,b] [--resist 30] [--combos n --first i]
import { makeSearch, parseArgs, runSearch, searchOptions } from './setup.mjs';

const { options, rest } = parseArgs();
const search = makeSearch(rest[0], rest[1], { ...searchOptions(options), useUpperBound: false });
const { ctx } = search;
const P = ctx.BuildOptimizer.prototype;
let bestSoFar = -Infinity;
let builds = 0;
let skipped = 0;
const stack = [];
const tryEsper = P.tryEsper;
P.tryEsper = function (build, esper, fixedItems) {
  build[11] = esper;
  const v = ctx.calculateBuildValueWithFormula(build, this._unitBuild, this.enemyStats, this._unitBuild.formula, 'avg');
  const value = v === -1 || v == null ? -Infinity : v.avg;
  builds++;
  const node = stack[stack.length - 1];
  node.max = Math.max(node.max, value);
  node.builds++;
  tryEsper.call(this, build, esper, fixedItems);
  bestSoFar = Math.max(bestSoFar, value);
};
const findBest = P.findBestBuildForCombination;
P.findBestBuildForCombination = function (index, ...args) {
  const node = { max: -Infinity, builds: 0, best: bestSoFar, skippedBelow: 0 };
  stack.push(node);
  findBest.call(this, index, ...args);
  stack.pop();
  const parent = stack[stack.length - 1];
  // the topmost skipped branch counts: a skipped node gives all its builds to its parent, else its skipped children
  const skip = index >= 3 && index < 10 && node.max < node.best;
  if (parent) {
    if (skip) parent.skippedBelow += node.builds;
    else skipped += node.skippedBelow;
    parent.max = Math.max(parent.max, node.max);
    parent.builds += node.builds;
  } else skipped += skip ? node.builds : node.skippedBelow;
};
const best = runSearch(search, { first: Number(options.first || 0), count: options.combos ? Number(options.combos) : Infinity });
console.log(JSON.stringify({ builds, skippedByPerfectBound: skipped, percent: +((100 * skipped) / builds).toFixed(2), best }));
