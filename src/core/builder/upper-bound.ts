import type { BuildItem, Formula, Slot } from './build-types.js';
import type { ItemPool } from './item-pool.js';

// The upper bound of the value of a branch of the search: its free slots hold an "optimistic" item that has, field by
// field, the best value of every item that can go there. The value only grows with the fields of an item (stats,
// percents, killers, skill enhancements, bonuses...), so no real build of the branch beats the optimistic one.

/** Formula nodes whose value does not depend on the items, or only grows with them (their children are checked). */
const growingNodes = new Set([
  'damage',
  'heal',
  'chainMultiplier',
  'imperil',
  'statsBuff',
  'berserk',
  'break',
  'killers',
  'imbue',
  'skillEnhancement',
  'elementCondition', // the weapons' elements: set before the first slot where a branch is skipped
]);

/**
 * Whether the value of the formula never drops when an item field grows, so the optimistic build is an upper bound and
 * a condition it misses is missed by every build of the branch. Not for `-`, `/` or a comparison with something that
 * depends on the build (a constant is fine, positive for `/`) or the damage taken (`monsterDamage`, lower with more DEF).
 */
export function growsWithItems(formula: Formula | undefined): boolean {
  if (!formula) return false;
  switch (formula.type) {
    case 'constant':
      return formula.value >= 0;
    case 'value':
      return formula.name !== 'monsterDamage';
    case 'multicast':
      return formula.skills!.every(growsWithItems);
    case 'skill':
      return growsWithItems(formula.value);
    case '+':
    case '*':
    case 'AND':
    case 'OR':
      return growsWithItems(formula.value1) && growsWithItems(formula.value2);
    case '>':
    case '-':
      return growsWithItems(formula.value1) && formula.value2?.type === 'constant';
    case '/':
      return growsWithItems(formula.value1) && formula.value2?.type === 'constant' && formula.value2.value > 0;
    case 'condition':
      return growsWithItems(formula.condition) && growsWithItems(formula.formula);
    default:
      return growingNodes.has(formula.type!);
  }
}

/** Fields that are not effects: the optimistic item gets its own. */
const notMerged = new Set([
  'id',
  'name',
  'type',
  'placeHolder',
  'equipedConditions',
  'equipedAll',
  'access',
  'notStackableSkills',
  'conditional',
  'exclusiveUnits',
  'exclusiveSex',
  'exclusiveRoles',
]);

function mergeValue(a: unknown, b: unknown): unknown {
  if (a === undefined) return structuredClone(b);
  if (b === undefined) return a;
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (typeof a === 'boolean' || typeof b === 'boolean') return !!a || !!b;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (b.some((entry) => entry && typeof entry === 'object')) {
      // killers, resists...: one entry per name, each field at its best
      const merged = a.map((entry) => ({ ...entry }));
      for (const entry of b) {
        const same = merged.find((other) => other.name === entry.name);
        if (same) Object.assign(same, mergeFields(same, entry));
        else merged.push(structuredClone(entry));
      }
      return merged;
    }
    return [...new Set([...a, ...b])];
  }
  // a value given as { min, max } (`getValue` takes the middle)
  if (typeof a === 'number' && b && typeof b === 'object') return mergeValue({ min: a, max: a }, b);
  if (typeof b === 'number' && a && typeof a === 'object') return mergeValue(a, { min: b, max: b });
  if (a && typeof a === 'object' && b && typeof b === 'object') return mergeFields(a, b);
  return a;
}

function mergeFields(a: object, b: object): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...a };
  for (const [key, value] of Object.entries(b)) if (!notMerged.has(key)) merged[key] = mergeValue(merged[key], value);
  return merged;
}

/**
 * The item with its not stackable skills as plain static stats: the optimistic item has a new id, so it would count
 * them once even in two slots, and a not stackable stat zeroes the static stat of its item (`statPart`).
 */
function withNotStackableAsStatic(item: BuildItem): BuildItem {
  const skills = item.notStackableSkills ? Object.values(item.notStackableSkills) : [];
  if (!skills.length) return item;
  const staticStats: Record<string, number> = { ...(item.staticStats || {}) };
  for (const skill of skills) for (const [stat, value] of Object.entries<number>(skill.staticStats || {})) if (value) staticStats[stat] = 0;
  for (const skill of skills) for (const [stat, value] of Object.entries<number>(skill.staticStats || {})) if (value) staticStats[stat] += value;
  const copy: BuildItem = { ...item, staticStats };
  if (skills.some((skill) => skill.chainMastery)) {
    copy.chainMastery = skills.reduce((sum, skill) => sum + (skill.chainMastery || 0), 0);
  }
  return copy;
}

let optimisticItems = 0;

/** An item with, field by field, the best value of the given items (placeholders left out). */
export function optimisticItem(items: Slot[], type: string): BuildItem {
  let merged: object = {};
  for (const item of items) if (item && !item.placeHolder) merged = mergeFields(merged, withNotStackableAsStatic(item));
  return Object.assign(merged, { id: 'optimistic-' + optimisticItems++, name: 'Optimistic ' + type, type });
}

const itemsByPool = new WeakMap<object, { items: Slot[]; optimistic: BuildItem }>();

/** Every item of an item pool (`ItemPool`, all its groups) and their optimistic item, made once per pool. */
export function poolItems(pool: ItemPool, type: string): { items: Slot[]; optimistic: BuildItem } {
  let found = itemsByPool.get(pool);
  if (!found) {
    const items = pool.getEntries().map((entry) => entry.item);
    found = { items, optimistic: optimisticItem(items, type) };
    itemsByPool.set(pool, found);
  }
  return found;
}
