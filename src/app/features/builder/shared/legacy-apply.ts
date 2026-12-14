import type { BuildItem } from '../../../../core/builder/build-types';
import type { Item } from '../../../game/helpers/item';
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

/** The old values of the chosen ids only (skills and items share no id); null when none is chosen. */
export function pickLegacy(values: LegacyValues, ids: readonly string[]): LegacyValues | null {
  if (!ids.length) return null;
  const pick = <T>(all: Record<string, T>): Record<string, T> =>
    Object.fromEntries(Object.entries(all).filter(([id]) => ids.includes(id)));
  return { skills: pick(values.skills), items: pick(values.items) };
}

/** A passive as the unit file has it. */
export interface PassiveSkill {
  id?: string | number;
  name?: string;
  level?: number;
  effects: { effect: Fields | null }[];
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
      const condition = JSON.stringify(effect['equipedConditions']);
      const candidates = (entries as Fields[]).filter(
        (entry) =>
          JSON.stringify(entry['equipedConditions']) === condition &&
          percents(effect).every(([key, value]) => (entry[key] as number) >= value),
      );
      // the entry learned at the level of the passive, else the one without a level
      const level = effect['levelCondition'] ?? passive.level;
      const entry =
        candidates.find((e) => e['levelCondition'] === level) ?? candidates.find((e) => e['levelCondition'] === undefined);
      if (!entry) return;
      for (const [key, value] of percents(effect)) {
        const result = (entry[key] as number) - value + ((before[key] as number | undefined) ?? 0);
        if (result) entry[key] = result;
        else delete entry[key];
      }
    });
  }
}

/** What has an old value in calculations among the chosen skills, the passives and the equipment. */
export function legacyNames(
  lookup: Pick<Legacy, 'old' | 'item'>,
  skills: readonly { id?: string | number; name?: string }[],
  items: readonly ({ id?: string | number; name?: string } | null | undefined)[],
): { id: string; name: string }[] {
  // a passive with no effect (Last Stand) and an item with texts only change nothing
  const reworked = skills.filter((skill) => lookup.old(String(skill.id))?.effects.some((e) => e.effect));
  const equipped = items.filter((item) => item && Object.keys(lookup.item(String(item.id)) ?? {}).some((key) => key !== 'lines'));
  const found = [...reworked, ...equipped].map((named) => [String(named!.id), named!.name ?? ''] as const);
  return [...new Map(found)].map(([id, name]) => ({ id, name }));
}
