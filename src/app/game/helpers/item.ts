import { hasItemRoles, isExclusiveUnit } from '../../../core/builder/item-conditions';
import { accessList, typeListWithEsper, weaponList } from '../../../core/constants/item-types';
import { ailmentList, baseStats, elementList } from '../../../core/constants/base-lists';
import { versionOf } from './game-version';
import { itemStats } from './item-stats';

export type { Item } from '../models/item.model';
import type { Item } from '../models/item.model';
import type { BuildItem, ItemStats } from '../../../core/builder/build-types';
import type { Skill } from '../../../core/skill-data';

/** The numbers of an item read by a name known only at run time (a stat chosen in the page: `atk`, `hp%`, `evoMag`…). */
export const statsOf = (item: BuildItem): ItemStats => item as ItemStats;

/** The fields of an item read by a name known only at run time, to compare or copy them. */
export const fieldsOf = (item: BuildItem): Record<string, unknown> => item as Record<string, unknown>;
import type { UnitData } from '../models/unit.model';
import { searchName } from '../../shared/helpers/search-name';
import { STRINGS } from '../../strings/en';

type Units = Readonly<
  Record<string, Pick<UnitData, 'name'> & Partial<Pick<UnitData, 'jpname' | 'variantOf' | 'sex' | 'roles' | 'nvPlus'>>>
>;

const isTwoHanded = (item: Item): boolean => !!item.special?.includes('twoHanded');

/**
 * The units named as the ones an item is for. An EX ability lists the whole unit family in the data, but only an NV+
 * unit has the EX slot: its NV+ ones, or their Japan version when NV+ awakening is Japan only for them.
 */
export function exclusiveUnitsShown(item: Item, units: Units): string[] {
  const ids: string[] = item['exclusiveUnits'] ?? [];
  if (!item.exAbility) return ids;
  return ids.flatMap((id) => (units[id]?.nvPlus ? [id] : units[`jp-${id}`]?.nvPlus ? [`jp-${id}`] : []));
}

/** The text the search box looks into: name, stats, effects, units, access. */
export function buildSearchString(item: Item, units: Units): string {
  const unitName = (id: string): string => (units[id] ? searchName(units[id]) : id);
  const parts: string[] = [item.name + (item['jpname'] ?? '')];
  const add = (...texts: string[]): void => void parts.push(...texts);
  // the effects say what the page says: the text of each is the one of `STRINGS.itemEffects`
  const t = STRINGS.itemEffects;
  add(
    itemStats(item)
      .map((entry) => entry.text)
      .join(''),
  );
  if (item['evade']?.physical) add(t.evadePhysical(item['evade'].physical));
  if (item['evade']?.magical) add(t.evadeMagical(item['evade'].magical));
  for (const resist of [...(item['resist'] ?? [])].reverse()) add(resist.name);
  for (const element of [...(item['element'] ?? [])].reverse()) add(element);
  for (const ailment of [...(item['ailments'] ?? [])].reverse()) add(ailment.name);
  if (item['exclusiveUnits']) {
    add(
      `Only ${exclusiveUnitsShown(item, units)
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
      parts[parts.length - 1] += item['allowUseOf'].map(() => `|${t.allowUseOf}${item['allowUseOf']}`).join('');
    } else add(`${t.allowUseOf}${item['allowUseOf']}`);
  }
  if (item['mpRefresh']) add(t.recoverMp(item['mpRefresh']));
  if (item['drawAttacks']) add(t.drawAttacks(item['drawAttacks']));
  for (const text of item['special'] ?? []) add(text);
  const wielding = (key: 'singleWielding' | 'singleWieldingOneHanded' | 'dualWielding' | 'oneWeaponMastery', suffix: string): void => {
    for (const stat of baseStats) {
      if (item[key]?.[stat]) add(t.increaseEquipment(stat.toUpperCase(), item[key]![stat], suffix));
    }
  };
  wielding('singleWielding', t.whenSingleWielding);
  if (item['singleWielding']?.accuracy) add(t.accuracySingle(item['singleWielding'].accuracy));
  wielding('singleWieldingOneHanded', t.whenSingleWieldingOneHanded);
  if (item['singleWieldingOneHanded']?.accuracy) add(t.accuracySingleOneHanded(item['singleWieldingOneHanded'].accuracy));
  wielding('dualWielding', t.whenDualWielding);
  wielding('oneWeaponMastery', t.whenOneWeapon);
  if (item['chainMastery']) add(t.chainCap(item['chainMastery']));
  for (const killer of item['killers'] ?? []) add(`killer ${killer.name}`);
  if (item['accuracy']) add(t.accuracy(item['accuracy']));
  if (item['jumpDamage']) add(t.jumpDamage(item['jumpDamage']));
  if (item['lbDamage']) add(t.lbDamage(item['lbDamage']));
  if (item['lbFillRate']) add(t.lbFillRate(item['lbFillRate']));
  if (item['lbPerTurn']) {
    const { min, max } = item['lbPerTurn'];
    add(t.lbPerTurn(min === max ? `${min}` : `${min}-${max}`));
  }
  if (item['evoMag']) add(t.evoMag(item['evoMag']));
  for (const esper of Object.keys(item['esperStatsBonus'] ?? {})) {
    const hp = item['esperStatsBonus']![esper].hp;
    add(esper === 'all' ? t.espersBonus(hp) : t.esperBonus(esper, hp));
  }
  if (item['guts']) {
    const { chance, ifHpOver, time } = item['guts'];
    add(t.guts(chance, ifHpOver, time));
  }
  for (const key of Object.keys(item['evokeDamageBoost'] ?? {})) {
    const value = item['evokeDamageBoost']![key];
    add(key === 'all' ? t.allSummonDamage(value) : t.summonDamage(value, key));
  }
  const effects = (skill: Skill): string => skill.effects.map((e) => e.desc).join(', ');
  for (const skill of item['skills'] ?? []) add(`skill ${skill.name}: ${effects(skill)}`);
  for (const skill of item['autoCastedSkills'] ?? []) {
    add(`${t.castAtStartOfBattle}${skill.name}: ${effects(skill)}`);
  }
  for (const { skill } of item['startOfTurnSkills'] ?? [])
    add(`${t.castAtStartOfTurn}${skill.name}: ${effects(skill)}`);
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

/** What a word of a search looks for: the text itself, a `*` standing for a number (or a range of numbers). */
export const tokenRegExp = (token: string): RegExp =>
  new RegExp(escapeRegExp(token).replace('\\*', '\\d+(-\\d+)?'), 'i');

/** Does the item contain all the words? */
export function containsText(text: string, item: Item): boolean {
  return searchTokens(text).every((token) => tokenRegExp(token).test(item.searchString ?? ''));
}

/** Has the item the stat (a flat value, a % value, a static value, or one of the stats made of effects)? */
export function hasStat(stat: string, item: Item): boolean {
  return !!(
    fieldsOf(item)[stat] ||
    statsOf(item)[stat + '%'] ||
    item['staticStats']?.[stat] ||
    (stat === 'inflict' && (item['element'] || item['ailments'] || item['killers'])) ||
    (stat === 'resist' && item['resist']) ||
    // many items give accuracy only with one weapon
    (stat === 'accuracy' && (item['singleWielding']?.accuracy || item['singleWieldingOneHanded']?.accuracy)) ||
    // the skills of the item say it only in their text (Clash of Wills items)
    (stat === 'morale' && JSON.stringify(item).includes('Increase morale by')) ||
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
/** The type filter value of the EX abilities, next to the item types (its icon is `equipment-exAbility`). */
export const EX_ABILITY_FILTER = 'exAbility';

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
  /** leave out the items Global does not have: Japan (`server: 'JP'`) and Exvius Offline (`server: 'Offline'`) */
  excludeJapan?: boolean;
  /** only the items of these versions (`GAME_VERSIONS`; none: all); a JP or Exvius Offline item that is owned is shown all the same */
  versions?: readonly string[];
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
  if (query.excludeJapan && item['server'] && !query.owned?.[item.id]) return false;
  if (query.versions?.length && !query.versions.includes(versionOf(item)) && !(item['server'] && query.owned?.[item.id])) return false;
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
      !!item['killers']?.some((x) => x.name === k && enough(x.magical, query.killersMin)),
    )
  ) {
    return false;
  }
  if (
    !matchValues(query.physicalKillers, query.killersAnd, (k) =>
      !!item['killers']?.some((x) => x.name === k && enough(x.physical, query.killersMin)),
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
  // "exAbility" is not a type: it narrows the others (the EX abilities are materia)
  const types = query.types ?? [];
  const itemTypes = types.filter((t) => t !== EX_ABILITY_FILTER);
  if (!matchValues(itemTypes, false, (t) => t === item.type)) return false;
  if (types.includes(EX_ABILITY_FILTER) && !item.exAbility) return false;
  if (query.unit && !unitCanUse(item, query.unit)) return false;
  if (query.onlyOwned && !query.onlyOwned[item.id]) return false;
  return true;
}

/** The exclusive unit, roles and sex of an item must fit the unit (an item without them fits every unit). */
function unitCanUse(item: Item, unit: NonNullable<ItemQuery['unit']>): boolean {
  if (item['exclusiveUnits'] && !isExclusiveUnit(item['exclusiveUnits'], unit)) return false;
  if (!hasItemRoles(item, unit.roles)) return false;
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
  if (statsOf(item)[stat] && stat !== 'evade') value = statsOf(item)[stat]!;
  if (percentageStat && statsOf(item)[stat + '%']) value += baseStat * (statsOf(item)[stat + '%']! / 100);
  if (staticStats && item['staticStats']?.[stat]) value += item['staticStats'][stat];
  if (fieldsOf(item)[stat] && stat === 'evade') {
    if (item['evade']!.physical) value = item['evade']!.physical;
    if (item['evade']!.magical && item['evade']!.magical > value) value = item['evade']!.magical;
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

/**
 * Filters the items and computes the value to sort by, on copies: the items are shared by the pages, and a field
 * written on one version of an item changes which version the Builder picks (`findBestItemVersion` counts the fields).
 */
export function filterItems(
  items: readonly Item[],
  query: ItemQuery,
  options: Parameters<typeof calculateValue>[2] = {},
): Item[] {
  const stat = query.stat ?? '';
  return items
    .filter((item) => itemMatches(item, query))
    .map((item) => ({
      ...item,
      calculatedValue: calculateValue(item, stat, { ...options, ailments: query.ailments, elements: query.elements }),
    }));
}

/**
 * Sorts by the computed value, then by item type, then by name; the TMR / STMR and the Vision Card of the unit come first.
 * `unitIds`: the unit and, after it, the other form of a Brave Shift unit (the form shares the TMR / STMR of the unit).
 */
export function sortItems(items: Item[], unitIds: string | readonly string[] = []): Item[] {
  const ids = typeof unitIds === 'string' ? [unitIds] : unitIds;
  // `tmrUnit` and `stmrUnit` are an id, `vc` the ids of the units of a Vision Card
  const rank = (item: Item, field: 'tmrUnit' | 'stmrUnit' | 'vc'): number => {
    const value = [item[field]].flat();
    const index = ids.findIndex((id) => value.includes(id));
    return index < 0 ? ids.length : index;
  };
  return items.sort((a, b) => {
    for (const field of ['tmrUnit', 'stmrUnit', 'vc'] as const) {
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
  return !hasItemRoles(item, unit.roles);
}

/** The name as used in the picture class of an Esper (`img-esper-<name>`). */
export const escapeName = (name: unknown): string => String(name).replace(/[+%&': ().]/g, '_');

/** The names of the units, each once, with their Japan versions (`variantOf`, see `isExclusiveUnit`). */
export function exclusiveUnitNames(
  ids: readonly string[],
  units: Readonly<Record<string, { name: string; variantOf?: string }>>,
): string[] {
  const variants = Object.keys(units).filter((id) => ids.includes(units[id].variantOf ?? ''));
  return [...new Set([...ids, ...variants].map((id) => units[id]?.name ?? id))];
}

/** One unit-exclusive bonus of an item: the fields it changes, and the units that get it (none: the roles in the bonus). */
export interface ExclusiveBonus {
  units: string[];
  bonus: Item;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
// the search text names the exclusive units: the Builder and the Inventory add it to the shared data of the page
const NOT_A_BONUS = new Set(['exclusiveUnits', 'searchString', 'allRoles']);

/**
 * The versions of an item with a unit-exclusive bonus get their plain version and every bonus of the item
 * (`exclusiveBonuses`), each with its units, to show them apart. Versions with the same bonus are one, with all
 * their units. Left out: an empty unit list (nobody gets it) and a version that only adds up smaller bonuses (Onion
 * Sword: the bonus of the Onion Knight plus the FFIII one, whose unit list in the data is the whole FFIII one).
 * A unit list that all have a role bonus of the item shows its total (`unitData`: every Warrior of Light is a
 * physical tank, so their Sword of Light bonus is DEF+1000).
 */
export function withExclusiveBonus(
  items: readonly Item[],
  unitData: Readonly<Record<string, { roles?: readonly (string | null)[] }>> = {},
): Item[] {
  const plains = new Map<string, Item[]>();
  const exclusives = new Map<string, Item[]>();
  for (const item of items) {
    const map = item['exclusiveUnits'] ? exclusives : plains;
    map.set(item.id, [...(map.get(item.id) ?? []), item]);
  }
  // an item for some units only (Orange Jakkesaet: FFBE units): its widest version, holding the others, is the plain one
  for (const [id, list] of exclusives) {
    if (plains.has(id) || list.length < 2) continue;
    const widest = list.reduce((a, b) => (b['exclusiveUnits']!.length > a['exclusiveUnits']!.length ? b : a));
    if (!list.every((item) => item['exclusiveUnits']!.every((unit: string) => widest['exclusiveUnits']!.includes(unit))))
      continue;
    plains.set(id, [widest]);
    exclusives.set(
      id,
      list.filter((item) => item !== widest),
    );
  }
  // a version for some roles is a bonus over the version for all, when there is one (Lord of Light's Helmet)
  const withRoles = new Set<string>();
  for (const [id, list] of plains) {
    const forAll = list.filter((item) => !item['exclusiveRoles']);
    if (!forAll.length || forAll.length === list.length) continue;
    withRoles.add(id);
    plains.set(id, forAll);
    exclusives.set(id, [...list.filter((item) => item['exclusiveRoles']), ...(exclusives.get(id) ?? [])]);
  }
  // a number shows what it adds (ATK 20% over a plain 10%: +10%)
  // shortcut: another changed field is shown whole (a list with one more resist shows them all), fine for the current data
  const changes = (item: Item, base: Item): Item =>
    ({
      type: item.type,
      ...Object.fromEntries(
        Object.entries(item)
          .filter(([key, value]) => !NOT_A_BONUS.has(key) && !same(value, fieldsOf(base)[key]))
          .map(([key, value]) => {
            const was = fieldsOf(base)[key];
            return typeof value === 'number' && typeof was === 'number' ? [key, value - was] : [key, value];
          }),
      ),
    }) as Item;
  const size = (bonus: Item): number => Object.keys(bonus).length;
  const distance = (a: Item, b: Item): number =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((key) => !NOT_A_BONUS.has(key) && !same(fieldsOf(a)[key], fieldsOf(b)[key]))
      .length;
  // the plain version it differs least from (Aya's dress with a gun: the plain one with a gun)
  const baseOf = (item: Item): Item | undefined =>
    (plains.get(item.id) ?? []).reduce<Item | undefined>(
      (best, plain) => (!best || distance(item, plain) < distance(item, best) ? plain : best),
      undefined,
    );
  const bonusesById = new Map<string, ExclusiveBonus[]>();
  const bonusesOf = (id: string): ExclusiveBonus[] => {
    if (bonusesById.has(id)) return bonusesById.get(id)!;
    const all: ExclusiveBonus[] = [];
    const list = exclusives.get(id) ?? [];
    // what a unit list gets: its version with the most roles they all have, its own bonus plus the role bonuses
    const totals = new Map<string, Item>();
    for (const item of list) {
      const ids: string[] = item['exclusiveUnits'] ?? [];
      if (!withRoles.has(id) || !ids.length || !item['exclusiveRoles']) continue;
      if (!ids.every((unit) => hasItemRoles(item, unitData[unit]?.roles))) continue;
      const kept = totals.get(JSON.stringify(ids));
      if (!kept || item['exclusiveRoles'].length > kept['exclusiveRoles']!.length) totals.set(JSON.stringify(ids), item);
    }
    for (const item of list) {
      const base = baseOf(item);
      const units: string[] = item['exclusiveUnits'] ?? []; // none: a bonus for roles, kept in the bonus
      const total = totals.get(JSON.stringify(units));
      // else only sums, of the bonuses of each role (allRoles) or of a unit and a role bonus, each shown apart
      const sum = item['allRoles'] || (withRoles.has(id) && units.length && item['exclusiveRoles']);
      if (!base || (total ? item !== total : sum) || (item['exclusiveUnits'] && !units.length)) continue;
      const bonus = changes(item, base);
      if (size(bonus) === 1) continue; // only its type: nothing more than the plain version
      const kept = all.find((other) => same(other.bonus, bonus));
      if (kept) kept.units = [...new Set([...kept.units, ...units])];
      else all.push({ units: [...new Set(units)], bonus });
    }
    const bonuses = all.filter(
      (one) =>
        !Object.entries(one.bonus).every(([key, value]) =>
          all.some((other) => size(other.bonus) < size(one.bonus) && same(fieldsOf(other.bonus)[key], value)),
        ),
    );
    bonusesById.set(id, bonuses);
    return bonuses;
  };
  return items.map((item) => {
    // the version for all shows the bonuses of the roles itself (Runda's Shield has no version for units)
    const base = item['exclusiveUnits']
      ? baseOf(item)
      : withRoles.has(item.id) && !item['exclusiveRoles']
        ? item
        : undefined;
    if (!base) return item;
    return { ...item, baseVersion: base, exclusiveBonuses: bonusesOf(item.id) };
  });
}
