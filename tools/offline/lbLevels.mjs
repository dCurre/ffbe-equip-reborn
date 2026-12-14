// The entry of an LB in public/ALL/limitBursts.json: how many levels it has and the values of each one that change.
import { parseLb } from './unitCommon.mjs';

function leaves(value, path, out) {
  if (value && typeof value === 'object') for (const [key, x] of Object.entries(value)) leaves(x, path ? `${path}.${key}` : key, out);
  else out.set(path, value);
  return out;
}

export function levelTable(lb, skills) {
  const levels = lb.levels.map((level) => {
    const { maxEffects } = parseLb(structuredClone({ ...lb, levels: [level] }), {}, skills);
    return leaves(maxEffects.map((e) => e.effect), '', new Map());
  });
  const values = {};
  for (const path of new Set(levels.flatMap((level) => [...level.keys()]))) {
    // the effects that name other skills are not read by level
    if (/gainSkills|replaceLb|unlock/.test(path)) continue;
    const column = levels.map((level) => (level.has(path) ? level.get(path) : null));
    if (column.some((x) => x !== column[0])) values[path] = column;
  }
  return { levels: levels.length, values };
}
