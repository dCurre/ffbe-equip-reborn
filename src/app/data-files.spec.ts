import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Rarity } from '../core/constants/unit-restrictions';

// The pages read these files with `response.json() as T`: nothing else checks that the data is what the types say.

type Check = (value: unknown) => boolean;

const text: Check = (value) => typeof value === 'string';
const flag: Check = (value) => typeof value === 'boolean';
const list =
  (of: Check): Check =>
  (value) =>
    Array.isArray(value) && value.every(of);
const record: Check = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const numbers: Check = (value) => record(value) && Object.values(value as object).every((n) => typeof n === 'number');
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || check(value);
const shape =
  (fields: Record<string, Check>): Check =>
  (value) =>
    record(value) && Object.entries(fields).every(([field, check]) => check((value as Record<string, unknown>)[field]));

/** every value of `Rarity`: the compiler asks for a new one here too */
const rarities: Record<Rarity, true> = { 1: true, 2: true, 3: true, 4: true, 5: true, 6: true, 7: true, NV: true };
const rarity: Check = (value) => typeof value === 'string' && Object.hasOwn(rarities, value);

const read = (name: string): Record<string, unknown> => JSON.parse(readFileSync(`public/ALL/${name}.json`, 'utf8'));

/** `id.field` of every field that is not what it should be (the first ones: a broken file has thousands) */
function wrong(records: object, fields: Record<string, Check>): string[] {
  const found: string[] = [];
  for (const [key, entry] of Object.entries(records) as [string, Record<string, unknown>][]) {
    for (const [field, check] of Object.entries(fields)) {
      if (!check(entry[field])) found.push(`${entry['id'] ?? key}.${field}: ${JSON.stringify(entry[field])}`);
    }
  }
  expect(Object.keys(records).length).toBeGreaterThan(0);
  return found.slice(0, 20);
}

/** the fields of `UnitData` */
const unit: Record<string, Check> = {
  id: text,
  name: text,
  jpname: optional(text),
  wikiEntry: optional(text),
  min_rarity: rarity,
  max_rarity: rarity,
  sex: text,
  roles: optional(list((role) => role === null || text(role))),
  equip: list(text),
  variantOf: optional(text),
  braveShift: optional(text),
  braveShifted: optional(text),
  nvPlus: optional(flag),
  fragmentId: optional(text),
};

describe('the data files', () => {
  it('units.json', () => {
    expect(wrong(read('units'), { ...unit, stats: shape({ maxStats: numbers, pots: numbers }) })).toEqual([]);
  });

  it('unitsWithSkill.json', () => {
    expect(
      wrong(read('unitsWithSkill'), {
        id: text,
        name: text,
        max_rarity: rarity,
        equip: list(text),
        actives: list(record),
        passives: list(record),
        magics: list(record),
        lb: shape({ name: text, minEffects: list(record), maxEffects: list(record) }),
      }),
    ).toEqual([]);
  });

  it('unitSearch.json', () => {
    expect(
      wrong(read('unitSearch'), {
        id: text,
        minRarity: rarity,
        maxRarity: rarity,
        NVA: optional(shape({ baseRarity: rarity })),
        nvPlus: optional(flag),
        equip: list(text),
        passives: record,
        actives: record,
        lb: record,
        counter: record,
      }),
    ).toEqual([]);
  });

  it('releasedUnits.json', () => {
    expect(wrong(read('releasedUnits'), { type: text, name: text, jpname: optional(text) })).toEqual([]);
  });

  it('data.json', () => {
    expect(wrong(read('data'), { id: text, name: text, type: text, access: list(text) })).toEqual([]);
  });
});
