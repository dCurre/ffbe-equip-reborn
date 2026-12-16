import { maxLevelByRarity, type Rarity } from '../../../core/constants/unit-restrictions';
import { multicastsMagic } from '../../../core/formula/formula-queries';
import { containsText, searchTokens, tokenRegExp } from '../../game/helpers/item';
import type { UnitData } from '../../game/models/unit.model';
import type { RarityPair } from '../../shared/components/rarity-filter/rarity-filter';
import { searchName } from '../../shared/helpers/search-name';
import { isOwned } from '../../shared/services/inventory';
import type { Item } from '../../game/helpers/item';
import type {
  Amounts,
  Effect,
  LimitBurst,
  OwnSkill,
  SearchData,
  Skill,
  SkillEntry,
  SkillId,
} from '../../../core/skill-data';
import { versionOf } from '../../game/helpers/game-version';
import { bool, fields, finite, text, textsOr } from '../../shared/helpers/unknown-values';

/** The kinds of skill a filter looks into, and where the skill acts. */
export type SkillType = 'actives' | 'passives' | 'lb' | 'counter';
export type TargetArea = 'SELF' | 'ST' | 'AOE';

/** One filter: the values asked for, in which skills and for which targets, and the least value (a threshold). */
export interface Criteria {
  values: string[];
  skillTypes: string[];
  targetAreaTypes: string[];
  threshold: number | null;
}

export type CriteriaKey =
  | 'elements'
  | 'buffs'
  | 'ailments'
  | 'physicalKillers'
  | 'magicalKillers'
  | 'imperils'
  | 'physicalElementDamageBoosts'
  | 'magicalElementDamageBoosts'
  | 'weaponImperils'
  | 'breaks'
  | 'imbues'
  | 'tankAbilities'
  | 'mitigation'
  | 'racialMitigations'
  | 'morale';

export type AllCriteria = Record<CriteriaKey, Criteria>;

export interface SkillFilter {
  /** `none`, a chain family, or `chainTag` (a skill that chains by itself) */
  chainFamily: string;
  multicastCount: number;
  excludeUnlockedMulticast: boolean;
  targetAreaTypes: string[];
  skillTypes: string[];
}

export interface UnitSearchState {
  searchText: string;
  baseRarity: string[];
  maxRarity: string[];
  skillFilter: SkillFilter;
  criteria: AllCriteria;
  types: string[];
  series: string[];
  roles: string[];
  onlyOwned: boolean;
  /** with `onlyOwned`: each unit is searched and shown at the highest rarity owned */
  ownedRank: boolean;
  /** only the units of these versions of the game (`GAME_VERSIONS`); none: all of them */
  versions: string[];
  fullyDisplayedUnits: string[];
  /** the unit picked in the list, and the rarity it is shown at ('': none, its max one) */
  unit: string;
  form: string;
}

const ALL_AREAS = ['SELF', 'ST', 'AOE'];

const criteria = (skillTypes: string[], threshold: number | null = null, areas = ALL_AREAS): Criteria => ({
  values: [],
  skillTypes,
  targetAreaTypes: areas,
  threshold,
});

export const defaultSkillFilter = (): SkillFilter => ({
  chainFamily: 'none',
  multicastCount: 1,
  excludeUnlockedMulticast: false,
  targetAreaTypes: ['ST', 'AOE'],
  skillTypes: ['actives', 'lb'],
});

export const defaultCriteria = (): AllCriteria => ({
  imperils: criteria(['actives', 'lb', 'counter'], null),
  breaks: criteria(['actives', 'lb', 'counter']),
  elements: criteria(['actives', 'passives', 'lb', 'counter']),
  buffs: criteria(['actives', 'lb', 'counter']),
  ailments: criteria(['actives', 'passives', 'lb', 'counter']),
  imbues: criteria(['actives', 'lb']),
  physicalKillers: criteria(['actives', 'passives', 'lb']),
  magicalKillers: criteria(['actives', 'passives', 'lb']),
  physicalElementDamageBoosts: criteria(['actives', 'lb', 'counter'], null),
  magicalElementDamageBoosts: criteria(['actives', 'lb', 'counter'], null),
  weaponImperils: criteria(['actives', 'lb', 'counter'], null),
  tankAbilities: criteria(['actives', 'passives', 'lb']),
  mitigation: criteria(['actives', 'passives', 'lb']),
  racialMitigations: criteria(['actives', 'lb']),
  morale: criteria(['actives', 'passives', 'lb']),
});

export const defaultState = (): UnitSearchState => ({
  searchText: '',
  baseRarity: [],
  maxRarity: [],
  skillFilter: defaultSkillFilter(),
  criteria: defaultCriteria(),
  types: [],
  series: [],
  roles: [],
  onlyOwned: false,
  ownedRank: false,
  versions: [],
  fullyDisplayedUnits: [],
  unit: '',
  form: '',
});

/** The property of the unit data a filter looks into (none: the data of the skill itself). */
export const UNIT_PROPERTY: Record<CriteriaKey, string | null> = {
  elements: 'elementalResist',
  buffs: 'statsBuff',
  ailments: 'ailmentResist',
  physicalKillers: 'physicalKillers',
  magicalKillers: 'magicalKillers',
  imperils: 'imperil',
  physicalElementDamageBoosts: 'physicalElementDamageBoost',
  magicalElementDamageBoosts: 'magicalElementDamageBoost',
  weaponImperils: 'weaponImperil',
  breaks: 'break',
  imbues: 'imbue',
  tankAbilities: null,
  mitigation: null,
  racialMitigations: null,
  morale: null,
};

/** A filter that also accepts a value of 0 (a cover, a mitigation...). */
const ACCEPT_ZERO: CriteriaKey[] = ['mitigation', 'racialMitigations', 'tankAbilities'];

/** The filters in the order they sort the results. */
const SORT_ORDER: CriteriaKey[] = [
  'physicalKillers',
  'magicalKillers',
  'imperils',
  'physicalElementDamageBoosts',
  'magicalElementDamageBoosts',
  'weaponImperils',
  'breaks',
  'elements',
  'buffs',
  'ailments',
  'tankAbilities',
  'mitigation',
  'racialMitigations',
  'morale',
];

/** The order the filters are checked. */
const FILTER_ORDER: CriteriaKey[] = [
  'elements',
  'buffs',
  'ailments',
  'physicalKillers',
  'magicalKillers',
  'mitigation',
  'racialMitigations',
  'imperils',
  'physicalElementDamageBoosts',
  'magicalElementDamageBoosts',
  'weaponImperils',
  'breaks',
  'imbues',
  'tankAbilities',
  'morale',
];

/** A unit of `unitSearch.json`: what the filters look into, not a `UnitData`. */
export interface SearchUnit {
  id: string;
  game_id?: number | string;
  minRarity: Rarity;
  maxRarity: Rarity;
  /** An NV unit that can be enhanced to NV+ (`unitSearch.json`). */
  nvPlus?: boolean;
  /** an NV+ unit the user has as plain NV (set by the owned rank) */
  plainNv?: boolean;
  NVA?: { baseRarity: Rarity };
  equip: string[];
  passives: SearchData;
  /** by target area: `SELF`, `ST`, `AOE` */
  actives: Record<string, SearchData>;
  lb: Record<string, SearchData>;
  counter: Record<string, SearchData>;
}

/** The kinds of skill whose search data is split by target area. */
type AreaSkills = 'actives' | 'lb' | 'counter';

/** A unit with all its skills (`unitsWithSkill.json`). */
export interface SkillUnit extends UnitData {
  actives: OwnSkill[];
  passives: OwnSkill[];
  magics: OwnSkill[];
  lb: LimitBurst;
  searchString?: string;
  /** at a lower rarity: the resistances the Builder data gives it, the innate ones included */
  formResist?: Effect['resist'];
  /** the enhancement levels the user does not have ("Only owned rarity"): shown, not searched */
  locked?: { actives: OwnSkill[]; passives: OwnSkill[]; magics: OwnSkill[] };
}

export interface Result {
  searchData: SearchUnit;
  unit: SkillUnit;
}

export interface SearchContext {
  searchUnits: readonly SearchUnit[];
  units: Readonly<Record<string, SkillUnit>>;
  released: Readonly<Record<string, unknown>>;
  owned?: Readonly<Record<string, { number?: number; sevenStar?: number; nv?: number }>>;
}

const includeAll = <T>(array1: readonly T[], array2: readonly T[]): boolean => array2.every((v) => array1.includes(v));
const matches = <T>(array1: readonly T[], array2: readonly T[]): boolean => array1.some((v) => array2.includes(v));

/** Does the object have all the keys with a positive value? Racial mitigations are asked by race. */
function containAllKeyPositive(
  object: SearchData | undefined,
  array: readonly string[],
  acceptZero = false,
): object is SearchData {
  if (!object) return false;
  if (object.racialMitigations && object.racialMitigations.race.some((race) => array.includes(race))) return true;
  for (let index = array.length; index--;) {
    const key = array[index];
    if (!(key in object) || (object[key] as number) < 0 || (!acceptZero && object[key] === 0)) return false;
  }
  return true;
}

/** The part of the data a filter looks into (a list for the imbues). */
const partOf = (data: SearchData, property: string | null): SearchData | undefined =>
  property ? (data[property] as SearchData | undefined) : data;

const amount = (data: SearchData, key: string): number => data[key] as number;

/** Do the skills of the unit have what the filter asks for? */
export function matchesCriteria(
  filter: Criteria,
  unit: SearchUnit,
  property: string | null,
  acceptZero = false,
): boolean {
  if (filter.values.length === 0) return true;
  const collected: unknown[] = [];
  for (let i = filter.skillTypes.length; i--;) {
    const skillType = filter.skillTypes[i];
    if (skillType === 'passives') {
      const passive = partOf(unit.passives, property);
      if (containAllKeyPositive(passive, filter.values, acceptZero)) {
        if (!filter.threshold || filter.values.every((value) => amount(passive, value) >= filter.threshold!))
          return true;
      }
      continue;
    }
    for (let j = filter.targetAreaTypes.length; j--;) {
      const data = partOf(unit[skillType as AreaSkills][filter.targetAreaTypes[j]], property);
      if (Array.isArray(data)) {
        collected.push(...data);
        if (includeAll(collected, filter.values)) return true;
      } else if (containAllKeyPositive(data, filter.values, acceptZero)) {
        if (!filter.threshold) return true;
        const found: number[] = [];
        if (data.racialMitigations) {
          for (const race of data.racialMitigations.race) {
            const at = filter.values.indexOf(race);
            if (at !== -1) found.push(data.racialMitigations.mitigation[at]);
          }
        }
        const ok =
          found.length > 0
            ? found.every((v) => v >= filter.threshold!)
            : filter.values.every((v) => amount(data, v) >= filter.threshold!);
        if (ok) return true;
      }
    }
  }
  return false;
}

/** The best value a filter finds for one asked value (used to sort). */
function getValue(unit: SearchUnit, property: string | null, filter: Criteria, index: number): number {
  let result = 0;
  for (let i = filter.skillTypes.length; i--;) {
    const skillType = filter.skillTypes[i];
    if (skillType === 'passives') {
      const passive = partOf(unit.passives, property);
      if (passive?.[filter.values[index]]) result = Math.max(result, amount(passive, filter.values[index]));
      continue;
    }
    for (let j = filter.targetAreaTypes.length; j--;) {
      const skill = partOf(unit[skillType as AreaSkills][filter.targetAreaTypes[j]], property);
      if (skill?.racialMitigations) {
        const { race, mitigation } = skill.racialMitigations;
        if (filter.values[index] && race.some((r) => filter.values.includes(r))) {
          result = Math.max(result, mitigation[index]);
        }
      }
      if (result === 0 && skill?.[filter.values[index]]) result = Math.max(result, amount(skill, filter.values[index]));
    }
  }
  return result;
}

export function sortResults(results: Result[], state: UnitSearchState): Result[] {
  return results.sort((a, b) => {
    for (const key of SORT_ORDER) {
      const filter = state.criteria[key];
      if (filter.values.length === 0) continue;
      let value1 = 0;
      let value2 = 0;
      for (let i = filter.values.length; i--;) {
        value1 += getValue(a.searchData, UNIT_PROPERTY[key], filter, i);
        value2 += getValue(b.searchData, UNIT_PROPERTY[key], filter, i);
      }
      if (value1 !== value2) return value1 > value2 ? -1 : 1;
    }
    return a.unit.name.localeCompare(b.unit.name);
  });
}

/**
 * The skills of a unit learned at a rarity (a number) and a level. A skill another one gives (`unlockedBy`, no rarity of its
 * own, e.g. Double Gestalt of Lightning from Lightning Fast) is learned when a skill of the unit that gives it is.
 */
export function learnedSkills(
  skills: Pick<SkillUnit, 'actives' | 'magics' | 'passives'>,
  rarity: number,
  level: number,
): Pick<SkillUnit, 'actives' | 'magics' | 'passives'> {
  const byId = new Map<string, OwnSkill>();
  for (const skill of [...skills.actives, ...skills.magics, ...skills.passives]) byId.set(String(skill.id), skill);
  const learned = (skill: OwnSkill, seen: Set<OwnSkill> = new Set()): boolean => {
    if (skill.rarity === undefined && skill.unlockedBy) {
      seen.add(skill);
      return skill.unlockedBy.some((id) => {
        const giver = byId.get(String(id));
        return !!giver && !seen.has(giver) && learned(giver, seen);
      });
    }
    // the rarity is a number here ('NV' is left out first), compared as the data gives it
    return (
      skill.rarity !== 'NV' &&
      (skill.rarity as number) <= rarity &&
      skill.level! <= maxLevelByRarity[skill.rarity!] &&
      ((skill.rarity as number) < rarity || rarity > 6 || skill.level! <= level)
    );
  };
  return {
    actives: skills.actives.filter((s) => learned(s)),
    magics: skills.magics.filter((s) => learned(s)),
    passives: skills.passives.filter((s) => learned(s)),
  };
}

const RARITIES: Rarity[] = ['1', '2', '3', '4', '5', '6', '7', 'NV'];

/** The rarities a unit can be seen at, from its base one to its max one (Lightning: 5★, 6★, 7★, NV). */
export const unitForms = (unit: UnitData): Rarity[] =>
  RARITIES.slice(RARITIES.indexOf(unit.min_rarity), RARITIES.indexOf(unit.max_rarity) + 1);

/**
 * The unit at a lower rarity: the skills learned up to its max level, its picture. The LB stays the one of the max rarity:
 * the data has no other.
 */
export function unitAtForm(unit: SkillUnit, form: Rarity): SkillUnit {
  if (form === unit.max_rarity) return unit;
  return { ...unit, max_rarity: form, ...learnedSkills(unit, Number(form), maxLevelByRarity[form]) };
}

/** The user owns the unit, or the unit it was brave shifted from. */
export function isOwnedUnit(unit: SearchUnit, context: SearchContext): boolean {
  // a [JP] version is owned when the unit it is a version of is
  const globalId = (id: string): string => context.units[id]?.variantOf ?? id;
  if (isOwned(context.owned?.[globalId(unit.id)])) return true;
  const shifted = context.units[unit.id]?.braveShifted;
  return !!shifted && isOwned(context.owned?.[globalId(shifted)]);
}

function matchesSeries(series: readonly string[], unit: SearchUnit): boolean {
  if (series.length === 0) return true;
  const wanted = series.toString().split(',');
  return !!unit.game_id && wanted.includes(unit.game_id.toString());
}

function matchesChain(unit: SearchUnit, filter: SkillFilter): boolean {
  for (let i = filter.skillTypes.length; i--;) {
    for (let j = filter.targetAreaTypes.length; j--;) {
      const chains = unit[filter.skillTypes[i] as AreaSkills][filter.targetAreaTypes[j]].chain;
      if (chains?.includes(filter.chainFamily)) return true;
    }
  }
  return false;
}

/** Multicast: the unit has a skill that multicasts the chaining skills the same number of times. */
function matchesMulticast(unit: SkillUnit, filter: SkillFilter): boolean {
  const actives = unit.actives.concat(unit.passives);
  const chainingActives = unit.actives.filter(
    (skill) => skill.chainFamily === filter.chainFamily || (filter.chainFamily === 'chainTag' && skill.chainTag),
  );
  const chainingMagics = unit.magics.filter((skill) => skill.chainFamily === filter.chainFamily);
  for (const active of actives) {
    if (filter.excludeUnlockedMulticast && active.unlockedBy && !isAutocastedAtStart(unit, active)) continue;
    for (const entry of active.effects) {
      const multicast = entry.effect?.multicast;
      if (!multicast || multicast.time !== filter.multicastCount) continue;
      // a multicast casts the magics of its colours only, `magic` being every colour but blue (Livid Shantotto's Chainspell)
      let skills: OwnSkill[] = chainingMagics.filter((m) => multicastsMagic(multicast.type, m.magic));
      if (multicast.type.includes('allSkills')) {
        skills = skills.concat(chainingActives.filter((s) => !multicast.excludedSkills?.some((x) => x.id === s.id)));
      } else if (multicast.type.includes('skills')) {
        skills = skills.concat(chainingActives.filter((s) => multicast.skills!.some((x) => x.id === s.id)));
      }
      if (skills.length > 0) return true;
    }
  }
  return false;
}

/** The skill is unlocked by a passive that casts a skill at the start of the battle (so it is usable on turn 1). */
function isAutocastedAtStart(unit: SkillUnit, skill: Skill): boolean {
  return unit.passives.some((passive) =>
    passive.effects.some((e) => e.effect?.autoCastedSkill && skill.unlockedBy!.includes(e.effect.autoCastedSkill.id)),
  );
}

function matchesSkill(unit: SearchUnit, full: SkillUnit, filter: SkillFilter): boolean {
  return matchesChain(unit, filter) && (filter.multicastCount === 1 || matchesMulticast(full, filter));
}

/** An NVA unit is found by both its bases: NV and the one it was born with. */
const basesOf = (unit: SearchUnit): string[] => (unit.NVA ? [unit.minRarity, unit.NVA.baseRarity] : [unit.minRarity]);

/** A unit that reaches NV+ is under it, not under NV. */
const maxOf = (unit: SearchUnit): string => (unit.nvPlus ? 'NV+' : unit.maxRarity);

/** The base and max of the released units, for the rarity filter. */
export function rarityPairs(units: readonly SearchUnit[], released: Record<string, unknown>): RarityPair[] {
  return units
    .filter((unit) => released[unit.id])
    .flatMap((unit) => basesOf(unit).map((base) => [base, maxOf(unit)] as const));
}

/** The units that have what the search asks for. */
export function filterUnits(state: UnitSearchState, context: SearchContext): Result[] {
  const result: Result[] = [];
  const text = state.searchText;
  for (const unit of context.searchUnits) {
    if (!context.released[unit.id]) continue;
    // logged out: no units to keep, the saved choice waits for the login
    if (state.onlyOwned && context.owned && !isOwnedUnit(unit, context)) continue;
    if (state.versions.length && !state.versions.includes(versionOf(context.units[unit.id]))) continue;
    if (state.baseRarity.length && !basesOf(unit).some((base) => state.baseRarity.includes(base))) continue;
    if (state.maxRarity.length && !state.maxRarity.includes(maxOf(unit))) continue;
    const full = context.units[unit.id];
    if (state.skillFilter.chainFamily !== 'none' && !matchesSkill(unit, full, state.skillFilter)) continue;
    if (state.roles.length && !state.roles.some((role) => full.roles?.includes(role))) continue;
    if (state.types.length && !includeAll(unit.equip, state.types)) continue;
    if (
      !FILTER_ORDER.every((key) =>
        matchesCriteria(state.criteria[key], unit, UNIT_PROPERTY[key], ACCEPT_ZERO.includes(key)),
      )
    )
      continue;
    if (!matchesSeries(state.series, unit)) continue;
    if (text.length > 0 && !containsText(text, full as unknown as Item)) continue;
    result.push({ searchData: unit, unit: full });
  }
  return result;
}

/** Nothing asked: no result is shown. */
export function hasSearch(state: UnitSearchState): boolean {
  return !!(
    state.searchText.length ||
    state.series.length ||
    state.roles.length ||
    state.versions.length ||
    state.types.length ||
    state.baseRarity.length ||
    state.maxRarity.length ||
    state.skillFilter.chainFamily !== 'none' ||
    Object.values(state.criteria).some((c) => c.values.length)
  );
}

/** Whether two states give the same results: opening all the skills of a unit only changes how it is drawn. */
export function sameSearch(a: UnitSearchState, b: UnitSearchState): boolean {
  return (Object.keys(b) as (keyof UnitSearchState)[]).every(
    (key) => key === 'fullyDisplayedUnits' || key === 'unit' || key === 'form' || a[key] === b[key],
  );
}

// --- Which skills of a unit are shown ---

const matchesOneToken = (text: string, skillText: string): boolean =>
  searchTokens(text).some((token) => tokenRegExp(token).test(skillText));

/** A line of a skill that has an effect. */
type FilledEntry = SkillEntry & { effect: Effect };

const isTargetShown = (filter: Criteria, entry: FilledEntry, type: string): boolean =>
  type === 'passives' || filter.targetAreaTypes.includes(entry.effect.area!);

/** Does an effect give some of the asked amounts, all of them at the threshold? */
const matchesAmounts = (amounts: Amounts | undefined, f: Criteria): boolean =>
  !!amounts &&
  matches(f.values, Object.keys(amounts)) &&
  (!f.threshold || f.values.every((name) => amounts[name] >= f.threshold!));

/** Does an effect give killers of the asked races, at the asked threshold for the physical or magical kind? */
const matchesKillers = (e: FilledEntry, f: Criteria, kind: 'physical' | 'magical'): boolean =>
  !!e.effect.killers &&
  matches(
    f.values,
    e.effect.killers.map((k) => k.name),
  ) &&
  (!f.threshold || e.effect.killers.every((k) => !f.values.includes(k.name) || (!!k[kind] && k[kind] >= f.threshold!)));

/** Does an effect match the filter of the given key? */
const EFFECT_MATCHERS: Record<CriteriaKey, (entry: FilledEntry, filter: Criteria) => boolean> = {
  elements: (e, f) =>
    !!e.effect.resist &&
    matches(
      f.values,
      e.effect.resist.map((r) => r.name),
    ) &&
    (!f.threshold || e.effect.resist.every((d) => !f.values.includes(d.name) || d.percent >= f.threshold!)),
  buffs: (e, f) => matchesAmounts(e.effect.statsBuff, f),
  ailments: (e, f) =>
    !!e.effect.resist &&
    matches(
      f.values,
      e.effect.resist.map((r) => r.name),
    ),
  physicalKillers: (e, f) => matchesKillers(e, f, 'physical'),
  magicalKillers: (e, f) => matchesKillers(e, f, 'magical'),
  imperils: (e, f) => matchesAmounts(e.effect.imperil, f),
  physicalElementDamageBoosts: (e, f) => matchesAmounts(e.effect.physicalElementDamageBoost, f),
  magicalElementDamageBoosts: (e, f) => matchesAmounts(e.effect.magicalElementDamageBoost, f),
  weaponImperils: (e, f) => {
    // one value for one weapon type, or for a list of them
    const imperil = e.effect.weaponImperil;
    if (!imperil || !matches(f.values, [imperil.weaponType].flat())) return false;
    return !f.threshold || imperil.value >= f.threshold;
  },
  breaks: (e, f) => matchesAmounts(e.effect.break, f),
  imbues: (e, f) => !!e.effect.imbue && matches(f.values, e.effect.imbue),
  mitigation: (e, f) =>
    matches(f.values, Object.keys(e.effect)) &&
    (!f.threshold || f.values.every((m) => (e.effect[m] as number) >= f.threshold!)),
  racialMitigations: (e, f) =>
    !!e.effect.racialMitigations &&
    matches(f.values, e.effect.racialMitigations.race) &&
    (!f.threshold || e.effect.racialMitigations.mitigation.every((v) => v >= f.threshold!)),
  morale: (e, f) =>
    typeof e.effect['moraleFill'] === 'number' && (!f.threshold || e.effect['moraleFill'] >= f.threshold),
  tankAbilities: (e, f) =>
    matches(f.values, Object.keys(e.effect)) ||
    (f.values.includes('physicalAoeCover') && e.effect.aoeCover?.type === 'physical') ||
    (f.values.includes('magicalAoeCover') && e.effect.aoeCover?.type === 'magical'),
};

/** The skill itself matches the search: its name, a description, or one of its effects. */
function mustDisplaySkill(state: UnitSearchState, effects: SkillEntry[], type: string, skillName?: string): boolean {
  if (skillName && matchesOneToken(state.searchText, skillName)) return true;
  for (let j = effects.length; j--;) {
    const entry = effects[j];
    if (entry.desc && matchesOneToken(state.searchText, entry.desc)) return true;
    const effect = entry.effect;
    if (!effect) continue;
    const filled = entry as FilledEntry;
    if (state.types.length > 0 && effect.equipedConditions && matches(effect.equipedConditions, state.types))
      return true;
    for (const key of Object.keys(EFFECT_MATCHERS) as CriteriaKey[]) {
      const filter = state.criteria[key];
      if (filter.values.length === 0 || !filter.skillTypes.includes(type) || !isTargetShown(filter, filled, type))
        continue;
      if (EFFECT_MATCHERS[key](filled, filter)) return true;
    }
    for (const random of effect.randomlyUse ?? []) {
      if (mustDisplaySkill(state, random.skill.effects, type)) return true;
    }
    if (effect.cooldownSkill && mustDisplaySkill(state, effect.cooldownSkill.effects, type)) return true;
    if (effect.counterSkill && mustDisplaySkill(state, effect.counterSkill.effects, 'counter')) return true;
    if (effect.autoCastedSkill && mustDisplaySkill(state, effect.autoCastedSkill.effects, type)) return true;
  }
  return false;
}

/** The skill is shown because it chains (or because a multicast skill can cast it). */
function mustDisplayForChain(
  state: UnitSearchState,
  skill: { chainFamily?: string; chainTag?: boolean },
  effects: SkillEntry[],
  type: string,
  multicast: string[] = [],
): boolean {
  const filter = state.skillFilter;
  const chains =
    filter.chainFamily !== 'none' &&
    (skill.chainFamily === filter.chainFamily || (skill.chainTag && filter.chainFamily === 'chainTag')) &&
    (filter.multicastCount === 1 || multicast.length > 0);
  for (let j = effects.length; j--;) {
    const entry = effects[j];
    if (
      entry.effect?.damage &&
      chains &&
      filter.skillTypes.includes(type) &&
      filter.targetAreaTypes.includes(entry.effect.area!)
    ) {
      return true;
    }
    if (
      entry.effect?.cooldownSkill &&
      mustDisplayForChain(state, entry.effect.cooldownSkill, entry.effect.cooldownSkill.effects, type, multicast)
    ) {
      return true;
    }
    for (const random of entry.effect?.randomlyUse ?? []) {
      if (mustDisplayForChain(state, random.skill, random.skill.effects, type, multicast)) return true;
    }
  }
  return false;
}

/** The ids of the skills of a unit to show (`lb` for the limit burst): the ones that match the search. */
export function skillsToDisplay(unit: SkillUnit, state: UnitSearchState): string[] {
  if (state.fullyDisplayedUnits.includes(unit.id)) {
    return [...unit.passives, ...unit.actives, ...unit.magics].map((s) => s.id).concat('lb');
  }
  const filter = state.skillFilter;
  const result: string[] = [];
  const multicastSkills: Record<string, string[]> = {};
  const multicastMagic: Record<string, string[]> = {};
  if (filter.multicastCount > 1) {
    for (const skill of unit.actives.concat(unit.passives)) {
      if (filter.excludeUnlockedMulticast && skill.unlockedBy && !isAutocastedAtStart(unit, skill)) continue;
      for (const entry of skill.effects) {
        const multicast = entry.effect?.multicast;
        if (!multicast || multicast.time !== filter.multicastCount) continue;
        multicastSkills[skill.id] = unit.actives
          .filter((s) => {
            if (multicast.excludedSkills?.some((x) => x.id === s.id)) return false;
            return multicast.type.includes('allSkills') || !!multicast.skills?.some((x) => s.id === x.id);
          })
          .map((s) => s.id);
        multicastMagic[skill.id] = ['white', 'green', 'black'].filter((color) =>
          multicastsMagic(multicast.type, color),
        );
      }
    }
  }
  const chained: string[] = [];
  if (
    mustDisplayForChain(state, unit.lb, unit.lb.maxEffects, 'lb') ||
    mustDisplaySkill(state, unit.lb.maxEffects, 'lb', unit.lb.name)
  ) {
    result.push('lb');
  }
  for (const passive of unit.passives)
    if (mustDisplaySkill(state, passive.effects, 'passives', passive.name)) result.push(passive.id);
  for (const active of unit.actives) {
    const multicast = Object.keys(multicastSkills).filter((id) => multicastSkills[id].includes(active.id));
    if (mustDisplayForChain(state, active, active.effects, 'actives', multicast)) {
      chained.push(active.id);
      result.push(active.id);
    } else if (mustDisplaySkill(state, active.effects, 'actives', active.name)) result.push(active.id);
  }
  for (const magic of unit.magics) {
    const multicast = Object.keys(multicastMagic).filter((id) => multicastMagic[id].includes(magic.magic!));
    if (mustDisplayForChain(state, magic, magic.effects, 'actives', multicast)) {
      if (!chained.includes(magic.magic!)) chained.push(magic.magic!);
      result.push(magic.id);
    } else if (mustDisplaySkill(state, magic.effects, 'actives', magic.name)) result.push(magic.id);
  }
  if (filter.multicastCount > 1) {
    for (const id of chained) {
      for (const skillId of Object.keys(multicastSkills)) {
        if (multicastSkills[skillId].includes(id) && !result.includes(skillId)) result.push(skillId);
      }
      for (const skillId of Object.keys(multicastMagic)) {
        if (multicastMagic[skillId].includes(id) && !result.includes(skillId)) result.push(skillId);
      }
    }
  }
  return result;
}

/** Is this line of a skill one of those that put the skill among the ones shown? */
export function matchesEffect(
  state: UnitSearchState,
  skill: { chainFamily?: string; chainTag?: boolean },
  entry: SkillEntry,
  type: string,
): boolean {
  const casts = state.skillFilter.multicastCount;
  if (casts > 1 && entry.effect?.multicast?.time === casts) return true;
  // under a multicast the chaining skills show their damage as the others do
  const single = { ...state, skillFilter: { ...state.skillFilter, multicastCount: 1 } };
  return mustDisplaySkill(state, [entry], type) || mustDisplayForChain(single, skill, [entry], type);
}

// --- The text the search box looks into ---

function skillSearchText(skill: Skill): string {
  let text = skill.name.toLowerCase();
  for (const entry of skill.effects) {
    if (entry.desc != null) text += `|${entry.desc.toLowerCase()}`;
    const effect = entry.effect;
    if (effect?.cooldownSkill) {
      text += `|Available turn ${effect.startTurn} (${effect.cooldownTurns} turns cooldown)|${skillSearchText(effect.cooldownSkill)}`;
    }
    if (effect?.counterSkill) {
      text += `|${effect.percent}% chance to counter ${effect.counterType} attacks with :|${skillSearchText(effect.counterSkill)}`;
    }
    if (effect?.autoCastedSkill) {
      text += `|Cast at the start of battle or when revived :|${skillSearchText(effect.autoCastedSkill)}`;
    }
  }
  return text;
}

/** Sets the `searchString` of the units: their name and everything their skills say. */
export function prepareUnitSearch(units: Record<string, SkillUnit>): void {
  for (const unit of Object.values(units)) {
    let text = searchName(unit).toLowerCase();
    for (const skill of [...unit.magics, ...unit.actives, ...unit.passives]) text += `|${skillSearchText(skill)}`;
    text += `|${unit.lb.name.toLowerCase()}`;
    for (const effect of unit.lb.maxEffects) if (effect.desc != null) text += `|${effect.desc.toLowerCase()}`;
    unit.searchString = text;
  }
}

// --- The filters in the URL ---

/** The filters as they are saved in the `#...` of the URL (the same as the old site). */
export function stateToHash(state: UnitSearchState): string {
  const saved: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(state.criteria)) if (value.values.length > 0) saved[key] = value;
  if (state.series.length) saved['series'] = { values: state.series };
  if (state.searchText.length) saved['searchText'] = state.searchText;
  if (state.types.length) saved['equipmentTypes'] = state.types;
  if (state.roles.length) saved['roles'] = state.roles;
  if (state.baseRarity.length) saved['baseRarity'] = state.baseRarity;
  if (state.maxRarity.length) saved['maxRarity'] = state.maxRarity;
  if (state.skillFilter.chainFamily !== 'none') saved['skillFilter'] = state.skillFilter;
  if (state.fullyDisplayedUnits.length) saved['fullyDisplayedUnits'] = state.fullyDisplayedUnits;
  if (state.versions.length) saved['versions'] = state.versions;
  if (state.unit) saved['unit'] = state.unit;
  if (state.form) saved['form'] = state.form;
  // UTF-8 first: btoa takes only Latin-1 (a Japanese search text threw)
  return Object.keys(saved).length ? window.btoa(unescape(encodeURIComponent(JSON.stringify(saved)))) : '';
}

export function stateFromHash(hash: string): UnitSearchState {
  const state = defaultState();
  // what `stateToHash` writes; an edited URL can hold anything: a value of another kind is left out
  let saved: Record<string, unknown>;
  try {
    const decoded = window.atob(hash);
    try {
      saved = fields(JSON.parse(decodeURIComponent(escape(decoded))));
    } catch {
      saved = fields(JSON.parse(decoded)); // older links: Latin-1 text without the UTF-8 step
    }
  } catch {
    return state;
  }
  const rarities = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((v) => typeof v === 'string' || typeof v === 'number').map(String) : [];
  state.searchText = text(saved['searchText']) ?? state.searchText;
  const filter = fields(saved['skillFilter']);
  state.skillFilter = {
    chainFamily: text(filter['chainFamily']) ?? state.skillFilter.chainFamily,
    multicastCount: finite(filter['multicastCount']) ?? state.skillFilter.multicastCount,
    excludeUnlockedMulticast: bool(filter['excludeUnlockedMulticast']) ?? state.skillFilter.excludeUnlockedMulticast,
    targetAreaTypes: textsOr(filter['targetAreaTypes'], state.skillFilter.targetAreaTypes),
    skillTypes: textsOr(filter['skillTypes'], state.skillFilter.skillTypes),
  };
  if (saved['baseRarity']) state.baseRarity = rarities(saved['baseRarity']);
  if (saved['maxRarity']) state.maxRarity = rarities(saved['maxRarity']);
  state.types = textsOr(saved['equipmentTypes'], state.types);
  state.roles = textsOr(saved['roles'], state.roles);
  state.fullyDisplayedUnits = textsOr(saved['fullyDisplayedUnits'], state.fullyDisplayedUnits);
  state.versions = textsOr(saved['versions'], state.versions);
  state.unit = text(saved['unit']) ?? state.unit;
  state.form = text(saved['form']) ?? state.form;
  state.series = textsOr(fields(saved['series'])['values'], state.series);
  for (const key of Object.keys(state.criteria) as CriteriaKey[]) {
    const current = state.criteria[key];
    const value = fields(saved[key]);
    const threshold = value['threshold'];
    state.criteria[key] = {
      values: textsOr(value['values'], current.values),
      skillTypes: textsOr(value['skillTypes'], current.skillTypes),
      targetAreaTypes: textsOr(value['targetAreaTypes'], current.targetAreaTypes),
      threshold: threshold === null || Number.isFinite(threshold) ? (threshold as number | null) : current.threshold,
    };
  }
  return state;
}
