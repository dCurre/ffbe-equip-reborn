import type { BuildItem } from '../../../../core/builder/build-types';
import type { Item } from '../../../game/helpers/item';
import { STRINGS } from '../../../strings/en';
import type { Legacy, LegacyValues } from '../../../shared/services/legacy';

/** A skill, as a unit file or an item holds it. */
interface Swappable {
  id?: string | number;
  effects?: unknown;
  mpCost?: number;
}

type Fields = Record<string, unknown>;

/** What each object changed here was before: the data is shared, the switch turns off again. */
const originals = new WeakMap<object, Fields>();

function restore(target: object): void {
  const before = originals.get(target);
  if (!before) return;
  for (const [key, value] of Object.entries(before)) {
    if (value === undefined) delete (target as Fields)[key];
    else (target as Fields)[key] = value;
  }
  originals.delete(target);
}

/** `changes`: field -> value, `undefined` to take the field away. */
function change(target: object, changes: Fields): void {
  const fields = target as Fields;
  originals.set(target, Object.fromEntries(Object.keys(changes).map((key) => [key, fields[key]])));
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete fields[key];
    else fields[key] = value;
  }
}

/** The effects and MP of the reworked skills, the old ones with `values`, today's without. */
export function swapSkills(skills: readonly Swappable[] | undefined, values: LegacyValues | null): void {
  for (const skill of skills ?? []) {
    restore(skill);
    const old = values?.skills[String(skill.id)];
    if (old) change(skill, { effects: old.effects, ...(old.mpCost !== undefined && { mpCost: old.mpCost }) });
  }
}

/** The object each copy with old values was made from. */
const todays = new WeakMap<object, object>();

/**
 * The item as `values` has it: a copy with the old stats and skills, or the item of today. Never changed in place: the
 * page and the calculations keep what they read of an item object.
 */
export function withLegacy<T extends Item | BuildItem>(item: T, values: LegacyValues | null): T {
  const base = (todays.get(item) ?? item) as T;
  const old = values?.items[String(base['id'])];
  const skills = base['skills'] as Swappable[] | undefined;
  const reworked = !!values && !!skills?.some((skill) => values.skills[String(skill.id)]);
  // `lines` are texts only; a value of 0 is a stat the item did not have
  const fields = Object.entries(old ?? {}).filter(([key]) => key !== 'lines');
  if (!fields.length && !reworked) return base;
  const copy = { ...base } as Fields;
  for (const [key, value] of fields) {
    if (value) copy[key] = value;
    else delete copy[key];
  }
  if (reworked) {
    copy['skills'] = skills!.map((skill) => {
      const before = values!.skills[String(skill.id)];
      return before ? { ...skill, effects: before.effects, ...(before.mpCost !== undefined && { mpCost: before.mpCost }) } : skill;
    });
  }
  todays.set(copy, base);
  return copy as T;
}

/** The skill or item without the old values, whether they are on or not. */
export function today<T extends object>(object: T): T {
  return (todays.get(object) ?? { ...object, ...originals.get(object) }) as T;
}

/** The old values of the chosen ids only (skills and items share no id); null when none is chosen. */
export function pickLegacy(values: LegacyValues, ids: readonly string[]): LegacyValues | null {
  if (!ids.length) return null;
  const pick = <T>(all: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(all).filter(([id]) => ids.includes(id)));
  return { skills: pick(values.skills), items: pick(values.items), removed: pick(values.removed) };
}

/** The skills of a unit, as its file has them. */
interface UnitSkills<T extends Named> {
  actives: T[];
  magics: T[];
  passives: T[];
}

/** The unit whose skills are read: a form has the rarity it was chosen by. */
interface Learner {
  id?: string | number;
  max_rarity: string | number;
}

/** The skills the unit learns at its rarity that `removed` says it did not have yet. */
export function notYetLearned<T extends Named>(
  skills: UnitSkills<T>,
  unit: Learner,
  removed: (id: string) => boolean,
): T[] {
  return [...skills.actives, ...skills.magics, ...skills.passives].filter(
    (skill) =>
      (unit.max_rarity === 'NV' || Number(skill.rarity) <= Number(unit.max_rarity)) && removed(String(skill.id)),
  );
}

/** The +1 and +2 of the skills in `hidden`, and what only they unlock. */
function withTheirs<T extends Named>(all: readonly T[], hidden: readonly T[]): Set<T> {
  const found = new Set(hidden);
  const ids = () => new Set([...found].map((skill) => String(skill.id)));
  const upgrades = new Set(
    hidden.flatMap((skill) => [1, 2].map((level) => `${(skill.name ?? '').replace(/\+$/, '')} +${level}`)),
  );
  for (const skill of all) if (upgrades.has(skill.name ?? '')) found.add(skill);
  // an unlocked skill has no rarity: it is learned with the ones that give it
  for (let size = 0; size !== found.size; ) {
    size = found.size;
    const gone = ids();
    for (const skill of all) {
      if (skill.rarity === undefined && skill.unlockedBy?.every((id) => gone.has(String(id)))) found.add(skill);
    }
  }
  return found;
}

/**
 * Takes out of the skills of the unit the ones it did not have yet (all back with null); returns the passives taken out.
 */
export function hideSkills<T extends Named>(skills: UnitSkills<T>, unit: Learner, values: LegacyValues | null): T[] {
  restore(skills);
  const direct = values
    ? notYetLearned(skills, unit, (id) => !!values.removed[id]?.includes(String(unit.id)))
    : [];
  if (!direct.length) return [];
  const hidden = withTheirs([...skills.actives, ...skills.magics, ...skills.passives], direct);
  const passives = skills.passives.filter((skill) => hidden.has(skill));
  const kept = (all: T[]) => all.filter((skill) => !hidden.has(skill));
  change(skills, { actives: kept(skills.actives), magics: kept(skills.magics), passives: kept(skills.passives) });
  return passives;
}

/** A passive as the unit file has it. */
export interface PassiveSkill {
  id?: string | number;
  name?: string;
  level?: number;
  effects: { effect: Fields | null }[];
}

/** The one of `entries` a passive was added to: the one learned at its level, else the one without a level. */
function entryOf(
  entries: readonly object[],
  effect: Fields,
  passive: PassiveSkill,
  holds: (entry: Fields) => boolean,
): Fields | undefined {
  const condition = JSON.stringify(effect['equipedConditions']);
  const candidates = (entries as Fields[]).filter(
    (entry) => JSON.stringify(entry['equipedConditions']) === condition && holds(entry),
  );
  const level = effect['levelCondition'] ?? passive.level;
  return candidates.find((e) => e['levelCondition'] === level) ?? candidates.find((e) => e['levelCondition'] === undefined);
}

/**
 * Takes `part` out of `total`: numbers are subtracted, objects field by field, lists (resistances, killers) name by
 * name, the rest (a replaced LB) goes.
 */
function subtract(total: Fields, part: Fields): void {
  for (const [key, value] of Object.entries(part)) {
    if (key === 'equipedConditions' || key === 'levelCondition') continue;
    const sum = total[key];
    if (typeof value === 'number') {
      const rest = (sum as number) - value;
      if (rest) total[key] = rest;
      else delete total[key];
    } else if (Array.isArray(value) && Array.isArray(sum) && value.every((v) => v && typeof v === 'object')) {
      for (const { name, ...numbers } of value as Fields[]) {
        const at = sum.findIndex((item: Fields) => item['name'] === name);
        if (at < 0) continue;
        subtract(sum[at] as Fields, numbers);
        if (Object.keys(sum[at] as Fields).length === 1) sum.splice(at, 1);
      }
      if (!sum.length) delete total[key];
    } else if (key !== 'replaceLb' && sum && typeof value === 'object') {
      subtract(sum as Fields, value as Fields);
      if (!Object.keys(sum).length) delete total[key];
    } else delete total[key];
  }
}

/** Takes the passives the unit did not have yet out of its `entries` (a copy of the data of the unit). */
export function removePassives(entries: readonly object[], passives: readonly PassiveSkill[]): void {
  for (const passive of passives) {
    for (const { effect } of passive.effects) {
      if (!effect) continue;
      const entry = entryOf(entries, effect, passive, (e) => Object.keys(effect).every((key) => e[key] !== undefined));
      if (entry) subtract(entry, effect);
    }
  }
}

const percents = (effect: Fields): [string, number][] =>
  Object.entries(effect).filter(([key]) => key.endsWith('%')) as [string, number][];

/**
 * The reworked passives of a unit: its `entries` hold them added to the other bonuses of the same condition, so the
 * difference between today's values and the old ones is taken out. `entries` must be a copy of the data of the unit.
 * `enhanced`: the names of the passives the unit has at +1 or +2 (not reworked).
 */
export function oldPassives(
  entries: readonly object[],
  passives: readonly PassiveSkill[],
  values: LegacyValues,
  enhanced: ReadonlySet<string> = new Set(),
): void {
  for (const passive of passives) {
    const old = values.skills[String(passive.id)];
    if (!old || enhanced.has(passive.name ?? '')) continue;
    passive.effects.forEach(({ effect }, index) => {
      const before = old.effects[index]?.effect as Fields | null | undefined;
      if (!effect || !before) return;
      const entry = entryOf(entries, effect, passive, (e) =>
        percents(effect).every(([key, value]) => (e[key] as number) >= value),
      );
      if (!entry) return;
      for (const [key, value] of percents(effect)) {
        const result = (entry[key] as number) - value + ((before[key] as number | undefined) ?? 0);
        if (result) entry[key] = result;
        else delete entry[key];
      }
    });
  }
}

/** One thing the rework changed: as it is, and as it was. */
export interface LegacyChange {
  current?: string;
  old: string;
}

/** Something with an old value. */
export interface LegacyEntry {
  id: string;
  name: string;
  icon?: string;
  changes: LegacyChange[];
}

interface Named {
  id?: string | number;
  name?: string;
  icon?: string;
  rarity?: unknown;
  unlockedBy?: readonly (string | number)[];
}

const NONE = '-';

/** `current` is left out when it cannot be told apart (the object with the old values is not one of ours). */
function difference(current: string, old: string): LegacyChange[] {
  return current === old ? [] : [{ current, old }];
}

function skillChanges(lookup: Pick<Legacy, 'old'>, skill: Named): LegacyChange[] {
  const old = lookup.old(String(skill.id))!;
  const now = today(skill) as Named & { effects?: { desc?: string }[]; mpCost?: number };
  const count = Math.max(old.effects.length, now.effects?.length ?? 0);
  const changes = Array.from({ length: count }, (_, i) =>
    difference(now.effects?.[i]?.desc ?? NONE, old.effects[i]?.desc ?? NONE),
  ).flat();
  if (old.mpCost !== undefined) changes.push(...difference(`${now.mpCost ?? 0} MP`, `${old.mpCost} MP`));
  return changes.length ? changes : old.effects.map((effect) => ({ old: effect.desc }));
}

/** A stat of an item as text: no value and 0 are both a stat it does not have. */
function fieldText(key: string, value: unknown): string {
  if (!value) return NONE;
  if (key !== 'damageVariance') return String(value);
  const { min, max } = value as { min: number; max: number };
  return `${Math.round(min * 100)}-${Math.round(max * 100)}%`;
}

function itemChanges(lookup: Pick<Legacy, 'item'>, item: Named): LegacyChange[] {
  const { lines, ...fields } = lookup.item(String(item.id))!;
  const now = today(item) as Record<string, unknown>;
  const changes = Object.entries(fields).flatMap(([key, value]) => {
    const label = key === 'damageVariance' ? STRINGS.legacy.damageVariance : key.toUpperCase();
    const [current, old] = [now[key], value].map((v) => `${label} ${fieldText(key, v)}`);
    return current === old ? [{ old }] : [{ current, old }];
  });
  return [...changes, ...(lines ?? []).map((old) => ({ old }))];
}

/**
 * What has an old value in calculations among the chosen skills, the passives and the equipment, then the skills the unit
 * did not have yet (`hidden`).
 */
export function legacyNames(
  lookup: Pick<Legacy, 'old' | 'item'>,
  skills: readonly Named[],
  items: readonly (Named | null | undefined)[],
  hidden: readonly Named[] = [],
): LegacyEntry[] {
  // a passive with no effect (Last Stand) and an item with texts only change nothing
  const reworked = skills.filter((skill) => lookup.old(String(skill.id))?.effects.some((e) => e.effect));
  const equipped = items.filter((item) => item && Object.keys(lookup.item(String(item.id)) ?? {}).some((key) => key !== 'lines'));
  const entry = (named: Named, changes: LegacyChange[]) =>
    [String(named.id), { id: String(named.id), name: named.name ?? '', icon: named.icon, changes }] as const;
  return [
    ...new Map([
      ...reworked.map((skill) => entry(skill, skillChanges(lookup, skill))),
      ...equipped.map((item) => entry(item!, itemChanges(lookup, item!))),
      ...hidden.map((skill) => entry(skill, [{ old: STRINGS.legacy.notLearned }])),
    ]).values(),
  ];
}
