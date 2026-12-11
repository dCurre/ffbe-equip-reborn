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

/** `Monster.source`, `MonsterSource` of the events model */
const monsterSources = new Set(['datamine', 'datamineJp', 'table', 'tableWiki', 'wiki', 'wikiResists', 'builderList', 'offline', 'unknown']);
const monsterRaces = new Set(['aquatic', 'beast', 'bird', 'bug', 'demon', 'dragon', 'human', 'machine', 'plant', 'spirit', 'stone', 'undead']);
const nonEmpty: Check = (value) => text(value) && (value as string).length > 0;
const positive: Check = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const count: Check = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const races: Check = (value) => list((race) => monsterRaces.has(race as string))(value);
/** the trait lists of a monster: elements, `break` stats... are text, the others are records */
const traits: Check = (value) => record(value) && Object.values(value as object).every((v) => Array.isArray(v));

describe('the monster files', () => {
  it('monstersAll.json', () => {
    expect(
      wrong(read('monstersAll'), {
        name: nonEmpty,
        hp: positive,
        def: positive,
        spr: positive,
        // one monster of the wiki (Rapps, Da-chao Statue) has no MP, ATK or MAG
        mp: optional(count),
        atk: optional(count),
        mag: optional(count),
        races,
        traits: optional(traits),
        locations: (value) =>
          Array.isArray(value) && value.length > 0 && value.every((l) => shape({ tab: text, trial: text, dungeon: text })(l)),
      }),
    ).toEqual([]);
  });

  it('monstersAll_<language>.json: one name per monster, in the same order', () => {
    const count = (read('monstersAll') as unknown as unknown[]).length;
    for (const language of ['de', 'es', 'fr', 'ko', 'zh']) {
      const names = read(`monstersAll_${language}`) as unknown as unknown[];
      expect(names.length, language).toBe(count);
      expect(names.filter((name) => !text(name)).length, language).toBe(0);
    }
  });

  it('dungeonMonsters.json: the monsters', () => {
    const { monsters } = read('dungeonMonsters') as { monsters: unknown[] };
    const nullable: Check = (value) => value === null || count(value);
    expect(
      wrong(monsters as object, {
        name: nonEmpty,
        hp: nullable,
        atk: nullable,
        def: nullable,
        mag: nullable,
        spr: nullable,
        races,
        traits: record,
        source: (value) => monsterSources.has(value as string),
        icon: optional(text),
      }),
    ).toEqual([]);
  });

  it('dungeonMonsters.json: missions and battles point to existing monsters', () => {
    const { monsters, missions, battles } = read('dungeonMonsters') as {
      monsters: unknown[];
      missions: Record<string, unknown>;
      battles: Record<string, unknown>;
    };
    const index: Check = (value) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < monsters.length;
    const wrongMissions = Object.entries(missions).filter(([, ids]) => !list(index)(ids)).map(([id]) => id);
    // a battle is a list of lists of monsters, the hints of the wiki (`BattleHints`), or only how many battles there are
    const wrongBattles = Object.entries(battles)
      .filter(([, value]) => !(count(value) || list(list(index))(value) || shape({ count: count, last: list(index), earlier: list(index) })(value)))
      .map(([id]) => id);
    expect(wrongMissions.slice(0, 20)).toEqual([]);
    expect(wrongBattles.slice(0, 20)).toEqual([]);
  });
});
