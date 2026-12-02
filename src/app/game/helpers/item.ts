import { isExclusiveUnit } from '../../../core/builder/item-conditions';
import { accessList, typeListWithEsper, weaponList } from '../../../core/constants/item-types';
import { ailmentList, baseStats, elementList } from '../../../core/constants/base-lists';
import { itemStats } from './item-stats';

export type { Item } from '../models/item.model';
import type { Item } from '../models/item.model';
import type { UnitData } from '../models/unit.model';
import { searchName } from '../../shared/helpers/search-name';

type Units = Readonly<
  Record<string, Pick<UnitData, 'name'> & Partial<Pick<UnitData, 'jpname' | 'variantOf' | 'sex' | 'roles'>>>
>;

const isTwoHanded = (item: Item): boolean => !!item.special?.includes('twoHanded');

/** The text the search box looks into: name, stats, effects, units, access. */
export function buildSearchString(item: Item, units: Units): string {
  const unitName = (id: string): string => (units[id] ? searchName(units[id]) : id);
  const parts: string[] = [item.name + (item['jpname'] ?? '')];
  const add = (...texts: string[]): void => void parts.push(...texts);
  add(
    itemStats(item)
      .map((entry) => entry.text)
      .join(''),
  );
  if (item['evade']?.physical) add(`Evade physical ${item['evade'].physical}%`);
  if (item['evade']?.magical) add(`Evade magical ${item['evade'].magical}%`);
  for (const resist of [...(item['resist'] ?? [])].reverse()) add(resist.name);
  for (const element of [...(item['element'] ?? [])].reverse()) add(element);
  for (const ailment of [...(item['ailments'] ?? [])].reverse()) add(ailment.name);
  if (item['exclusiveUnits']) {
    add(
      `Only ${item['exclusiveUnits']
        .filter((id: string) => units[id])
        .map(unitName)
        .join(', ')}`,
    );
  }
  if (item['exclusiveSex']) add(`Only ${item['exclusiveSex']}`);
  if (item['exclusiveRoles']) add(`Only ${item['exclusiveRoles'].join(', ')}`);
  if (item['condition']) add(`Only ${item['condition']}`);
  for (const condition of item['equipedConditions'] ?? []) add(`If equiped with ${condition}`);
  if (item['allowUseOf']) {
    // as the old site: with several types, every part repeats the whole list
    if (Array.isArray(item['allowUseOf'])) {
      parts[parts.length - 1] += item['allowUseOf'].map(() => `|Allow use of ${item['allowUseOf']}`).join('');
    } else add(`Allow use of ${item['allowUseOf']}`);
  }
  if (item['mpRefresh']) add(`Recover MP (${item['mpRefresh']}%) per turn`);
  if (item['drawAttacks']) add(`+${item['drawAttacks']}% draw attacks`);
  for (const text of item['special'] ?? []) add(text);
  const wielding = (key: string, suffix: string): void => {
    for (const stat of baseStats) {
      if (item[key]?.[stat]) add(`Increase equipment ${stat.toUpperCase()}(${item[key][stat]}%) ${suffix}`);
    }
  };
  wielding('singleWielding', 'when single wielding');
  if (item['singleWielding']?.accuracy) {
    add(`Increase Accuracy (${item['singleWielding'].accuracy}%) when single wielding`);
  }
  wielding('singleWieldingOneHanded', 'when single wielding a one-handed weapon');
  if (item['singleWieldingOneHanded']?.accuracy) {
    add(`Increase Accuracy (${item['singleWieldingOneHanded'].accuracy}%) when single wielding a one-handed weapon`);
  }
  wielding('dualWielding', 'when dual wielding');
  wielding('oneWeaponMastery', 'when single wielding any weapon with or without shield');
  if (item['chainMastery']) add(`Increase chain modifier cap (${item['chainMastery']}%)`);
  for (const killer of item['killers'] ?? []) add(`killer ${killer.name}`);
  if (item['accuracy']) add(`Increase Accuracy: ${item['accuracy']}%`);
  if (item['jumpDamage']) add(`Increase damage dealt by jump attacks by ${item['jumpDamage']}%`);
  if (item['lbDamage']) add(`Increase LB damage (+${item['lbDamage']}%)`);
  if (item['lbFillRate']) add(`Increase LB gauge fill rate (${item['lbFillRate']}%)`);
  if (item['lbPerTurn']) {
    const { min, max } = item['lbPerTurn'];
    add(`Increase LB gauge each turn (${min === max ? min : `${min}-${max}`})`);
  }
  if (item['evoMag']) add(`Increase Esper summon damage by ${item['evoMag']}%`);
  for (const esper of Object.keys(item['esperStatsBonus'] ?? {})) {
    const hp = item['esperStatsBonus'][esper].hp;
    add(esper === 'all' ? `Increase esper's bonus stats (${hp}%)` : `Increase ${esper}'s bonus stats (${hp}%)`);
  }
  if (item['guts']) {
    const { chance, ifHpOver, time } = item['guts'];
    add(`${chance}% chance to set HP to 1 upon fatal damage, if HP was above ${ifHpOver}% (max ${time} times)`);
  }
  for (const key of Object.keys(item['evokeDamageBoost'] ?? {})) {
    const value = item['evokeDamageBoost'][key];
    add(key === 'all' ? `+${value}% damage for esper summons and evoke skills` : `+${value}% ${key} summon damage`);
  }
  const effects = (skill: { effects: { desc: string }[] }): string => skill.effects.map((e) => e.desc).join(', ');
  for (const skill of item['skills'] ?? []) add(`skill ${skill.name}: ${effects(skill)}`);
  for (const skill of item['autoCastedSkills'] ?? []) {
    add(`Cast at start of battle or when revived:${skill.name}: ${effects(skill)}`);
  }
  for (const { skill } of item['startOfTurnSkills'] ?? [])
    add(`Cast at start of turn: ${skill.name}: ${effects(skill)}`);
  if (item['tmrUnit']) add(unitName(item['tmrUnit']));
  if (item['stmrUnit']) add(unitName(item['stmrUnit']));
  for (const access of item.access ?? []) add(access);
  if (item['partialDualWield']) add(`partial dual wield ${item['partialDualWield'].join(' ')}`);
  return parts.join('|');
}

// --- Searching and filtering ---

const escapeRegExp = (text: string): string => text.replace(/[-[\]/{}()*+?.\\^$|]/g, '\\$&');

/** The words of a search; text between quotes is kept as one word. */
export function searchTokens(text: string): string[] {
  const tokens: string[] = [];
  for (const quoted of text.match(/"[^"]*"/g) ?? []) {
    tokens.push(quoted.slice(1, -1));
    text = text.replace(quoted, '');
  }
  if (text) tokens.push(...text.split(' '));
  return tokens.filter((token) => token.trim() !== '');
}

/** Does the item contain all the words? A `*` in a word stands for a number (or a range of numbers). */
export function containsText(text: string, item: Item): boolean {
  return searchTokens(text).every((token) =>
    new RegExp(escapeRegExp(token).replace('\\*', '\\d+(-\\d+)?'), 'i').test(item.searchString ?? ''),
  );
}

/** Has the item the stat (a flat value, a % value, a static value, or one of the stats made of effects)? */
export function hasStat(stat: string, item: Item): boolean {
  return !!(
    item[stat] ||
    item[stat + '%'] ||
    item['staticStats']?.[stat] ||
    (stat === 'inflict' && (item['element'] || item['ailments'] || item['killers'])) ||
    (stat === 'resist' && item['resist']) ||
    // many items give accuracy only with one weapon
    (stat === 'accuracy' && (item['singleWielding']?.accuracy || item['singleWieldingOneHanded']?.accuracy)) ||
    (stat === 'twoHanded' && isTwoHanded(item)) ||
    (stat === 'oneHanded' && weaponList.includes(item.type) && !isTwoHanded(item))
  );
}

/** The additional filters after a click: one hand and two hands cannot both be on, the one just chosen stays. */
export function exclusiveHands(before: readonly string[], after: readonly string[]): string[] {
  const added = after.find((stat) => !before.includes(stat));
  const other = added === 'oneHanded' ? 'twoHanded' : added === 'twoHanded' ? 'oneHanded' : '';
  return after.filter((stat) => stat !== other);
}

/** The filters a page applies; an empty list means "no filter". */
export interface ItemQuery {
  stat?: string;
  /** keep the items without the stat too */
  showItemsWithoutStat?: boolean;
  text?: string;
  types?: readonly string[];
  elements?: readonly string[];
  ailments?: readonly string[];
  physicalKillers?: readonly string[];
  magicalKillers?: readonly string[];
  /** the accesses the user does not want (a prefix or a suffix of an access) */
  accessToRemove?: readonly string[];
  additionalStats?: readonly string[];
  /** a selected value must all match (AND) instead of one of them (OR) */
  elementsAnd?: boolean;
  ailmentsAnd?: boolean;
  killersAnd?: boolean;
  /** the least % of a selected ailment (inflicted or resisted), killer, element resisted (none: any) */
  ailmentsMin?: number;
  killersMin?: number;
  elementsMin?: number;
  /** where a selected ailment is looked for: `inflict`, `resist` (none: both) */
  ailmentsFrom?: readonly string[];
  /** where a selected element is looked for: `imbue` (the element of a weapon), `resist` (none: both) */
  elementsFrom?: readonly string[];
  /** the unit looking for items: the items exclusive to other units, roles or sex are left out */
  unit?: Pick<UnitData, 'id'> & Partial<Pick<UnitData, 'variantOf' | 'roles' | 'sex'>>;
  /** leave out the items of the Japan version (`server: 'JP'`) */
  excludeJapan?: boolean;
  /** the user's inventory: a JP item that is owned is shown all the same */
  owned?: Readonly<Record<string, unknown>>;
  /** only the items of this inventory (`itemInventory`) */
  onlyOwned?: Readonly<Record<string, unknown>>;
}

/** No selected value: no filter. Otherwise one of them (or all of them with `and`) must match. */
const matchValues = <T>(
  values: readonly T[] | undefined,
  and: boolean | undefined,
  test: (value: T) => boolean,
): boolean => !values?.length || (and ? values.every(test) : values.some(test));

export function itemMatches(item: Item, query: ItemQuery): boolean {
  if (query.excludeJapan && item['server'] === 'JP' && !query.owned?.[item.id]) return false;
  if (!query.showItemsWithoutStat && query.stat && !hasStat(query.stat, item)) return false;
  if (query.text && !containsText(query.text, item)) return false;
  if (query.additionalStats?.length && !query.additionalStats.every((s) => hasStat(s, item))) return false;
  if (query.accessToRemove?.length) {
    const forbidden = query.accessToRemove.flatMap((a) => a.split('/'));
    const allowed = accessList.filter((a) => !forbidden.some((f) => a.startsWith(f) || a.endsWith(f)));
    if (!allowed.some((a) => item.access?.includes(a))) return false;
  }
  const enough = (percent: number | undefined, min: number | undefined): boolean =>
    !!percent && (!min || percent >= min);
  if (
    !matchValues(query.magicalKillers, query.killersAnd, (k) =>
      item['killers']?.some(
        (x: { name: string; magical?: number }) => x.name === k && enough(x.magical, query.killersMin),
      ),
    )
  ) {
    return false;
  }
  if (
    !matchValues(query.physicalKillers, query.killersAnd, (k) =>
      item['killers']?.some(
        (x: { name: string; physical?: number }) => x.name === k && enough(x.physical, query.killersMin),
      ),
    )
  ) {
    return false;
  }
  const hasPercent = (list: { name: string; percent?: number }[] | undefined, name: string, min?: number): boolean =>
    !!list?.some((x) => x.name === name && (!min || (x.percent ?? 0) >= min));
  const ailmentsFrom = query.ailmentsFrom?.length ? query.ailmentsFrom : ['inflict', 'resist'];
  const elementsFrom = query.elementsFrom?.length ? query.elementsFrom : ['imbue', 'resist'];
  if (
    !matchValues(
      query.ailments,
      query.ailmentsAnd,
      (a) =>
        (ailmentsFrom.includes('inflict') && hasPercent(item['ailments'], a, query.ailmentsMin)) ||
        (ailmentsFrom.includes('resist') && hasPercent(item['resist'], a, query.ailmentsMin)),
    )
  ) {
    return false;
  }
  if (
    !matchValues(
      query.elements,
      query.elementsAnd,
      (e) =>
        (elementsFrom.includes('imbue') && (item['element']?.includes(e) || (e === 'noElement' && !item['element']))) ||
        // the % asked is of the resistance: an imbued element has none
        (elementsFrom.includes('resist') && hasPercent(item['resist'], e, query.elementsMin)),
    )
  ) {
    return false;
  }
  if (!matchValues(query.types, false, (t) => t === item.type)) return false;
  if (query.unit && !unitCanUse(item, query.unit)) return false;
  if (query.onlyOwned && !query.onlyOwned[item.id]) return false;
  return true;
}

/** The exclusive unit, roles and sex of an item must fit the unit (an item without them fits every unit). */
function unitCanUse(item: Item, unit: NonNullable<ItemQuery['unit']>): boolean {
  if (item['exclusiveUnits'] && !isExclusiveUnit(item['exclusiveUnits'], unit)) return false;
  if (item['exclusiveRoles'] && !item['exclusiveRoles'].some((role: string) => unit.roles?.includes(role)))
    return false;
  return !item['exclusiveSex'] || item['exclusiveSex'] === unit.sex;
}

/** The value a page sorts by: the stat of the item, with the % part computed on the unit's base stat. */
export function calculateValue(
  item: Item,
  stat: string,
  options: {
    baseStat?: number;
    percentageStat?: boolean;
    staticStats?: boolean;
    ailments?: readonly string[];
    elements?: readonly string[];
    killers?: readonly string[];
  } = {},
): number {
  const {
    baseStat = 0,
    percentageStat = false,
    staticStats = false,
    ailments = [],
    elements = [],
    killers = [],
  } = options;
  let value = 0;
  if (item[stat] && stat !== 'evade') value = item[stat];
  if (percentageStat && item[stat + '%']) value += baseStat * (item[stat + '%'] / 100);
  if (staticStats && item['staticStats']?.[stat]) value += item['staticStats'][stat];
  if (item[stat] && stat === 'evade') {
    if (item['evade'].physical) value = item['evade'].physical;
    if (item['evade'].magical && item['evade'].magical > value) value = item['evade'].magical;
  }
  if (stat === 'inflict' && (item['ailments'] || item['killers'])) {
    let max = 0;
    for (const ailment of item['ailments'] ?? []) {
      if ((ailments.length === 0 || ailments.includes(ailment.name)) && ailment.percent > max) max = ailment.percent;
    }
    for (const killer of item['killers'] ?? []) {
      if (killers.length === 0 || killers.includes(killer.name))
        max = Math.max(max, killer.physical ?? 0, killer.magical ?? 0);
    }
    value = max;
  }
  if (stat === 'resist' && item['resist']) {
    let max = -999;
    const ignoreAilments = elements.length > 0 && ailments.length === 0;
    const ignoreElements = ailments.length > 0 && elements.length === 0;
    for (const res of item['resist']) {
      const ailmentOk =
        !ignoreAilments && ailmentList.includes(res.name) && (ailments.length === 0 || ailments.includes(res.name));
      const elementOk =
        !ignoreElements && elementList.includes(res.name) && (elements.length === 0 || elements.includes(res.name));
      if ((ailmentOk || elementOk) && res.percent > max) max = res.percent;
    }
    value = max === -999 ? 0 : Math.round(max);
  }
  return Math.round(value);
}

/** Filters the items and computes the value to sort by. */
export function filterItems(
  items: readonly Item[],
  query: ItemQuery,
  options: Parameters<typeof calculateValue>[2] = {},
): Item[] {
  const result = items.filter((item) => itemMatches(item, query));
  const stat = query.stat ?? '';
  for (const item of result) {
    item.calculatedValue = calculateValue(item, stat, {
      ...options,
      ailments: query.ailments,
      elements: query.elements,
    });
  }
  return result;
}

/**
 * Sorts by the computed value, then by item type, then by name; the TMR / STMR and the Vision Card of the unit come first.
 * `unitIds`: the unit and, after it, the other form of a Brave Shift unit (the form shares the TMR / STMR of the unit).
 */
export function sortItems(items: Item[], unitIds: string | readonly string[] = []): Item[] {
  const ids = typeof unitIds === 'string' ? [unitIds] : unitIds;
  // `tmrUnit` and `stmrUnit` are an id, `vc` the ids of the units of a Vision Card
  const rank = (item: Item, field: string): number => {
    const value: string[] = [item[field]].flat();
    const index = ids.findIndex((id) => value.includes(id));
    return index < 0 ? ids.length : index;
  };
  return items.sort((a, b) => {
    for (const field of ['tmrUnit', 'stmrUnit', 'vc']) {
      const difference = rank(a, field) - rank(b, field);
      if (difference) return difference;
    }
    if (b.calculatedValue === a.calculatedValue) {
      const typeA = typeListWithEsper.indexOf(a.type);
      const typeB = typeListWithEsper.indexOf(b.type);
      if (typeA !== typeB) return typeA - typeB;
      if (a.name) return b.name ? a.name.localeCompare(b.name) : -1;
      return b.name ? 1 : 0;
    }
    return Math.round((b.calculatedValue ?? 0) - (a.calculatedValue ?? 0));
  });
}

/** A unit that cannot use an item because of the item's exclusive sex, unit or role. */
export function exclusiveForbidAccess(item: Item, unitId: string, units: Units): boolean {
  const unit = units[unitId];
  if (item['exclusiveSex'] && unit.sex !== item['exclusiveSex']) return true;
  if (item['exclusiveUnits'] && !isExclusiveUnit(item['exclusiveUnits'], { id: unitId, variantOf: unit.variantOf }))
    return true;
  return !!item['exclusiveRoles'] && !item['exclusiveRoles'].some((role: string) => unit.roles?.includes(role));
}

/** The name as used in the picture class of an Esper (`img-esper-<name>`). */
export const escapeName = (name: unknown): string => String(name).replace(/[+%&': ().]/g, '_');

/** The names of the units an item is exclusive to, each once (the versions of a unit share it). */
export function exclusiveUnitNames(item: Item, units: Readonly<Record<string, { name: string }>>): string {
  return [...new Set((item['exclusiveUnits'] as string[]).map((id) => units[id]?.name ?? id))].join(', ');
}

/** The versions of an item with a unit-exclusive bonus get their plain version and the fields the bonus changes, to show the bonus apart. */
export function withExclusiveBonus(items: readonly Item[]): Item[] {
  const plain = new Map(items.filter((item) => !item['exclusiveUnits']).map((item) => [item.id, item]));
  return items.map((item) => {
    const base = item['exclusiveUnits'] && plain.get(item.id);
    if (!base) return item;
    // shortcut: a changed field is shown whole (a list with one more resist shows them all), fine for the current data
    const changed = Object.entries(item).filter(
      ([key, value]) => key !== 'exclusiveUnits' && JSON.stringify(value) !== JSON.stringify(base[key]),
    );
    return { ...item, baseVersion: base, exclusiveBonus: { type: item.type, ...Object.fromEntries(changed) } };
  });
}
