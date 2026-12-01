// `public/ALL/importIds.json`: every id an import accepts and what it imports, for the developers of other projects (the
// "Save file format" page of the wiki). This test writes it: after a change of the data or of `gameIds.json`, delete the
// file and run the tests.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { itemEnhancementBySkillId } from '../../../core/constants/item-enhancement-skills';
import { isNV } from '../../../core/constants/unit-restrictions';
import { Item } from '../../game/helpers/item';
import { VisionCard } from '../../game/helpers/vision-cards';
import { Enchantments, importInventory } from '../inventory/inventory-model';
import { unitIdReader } from '../units/unit-import';
import { GameUnit } from '../units/unit-model';
import { GameIds, IdTable } from './save-import';

const read = <T>(name: string): T => JSON.parse(readFileSync(`public/ALL/${name}.json`, 'utf8'));
const ids = read<GameIds & { version: string }>('gameIds');
const units = read<Record<string, GameUnit>>('units');
const released = read<Record<string, unknown>>('releasedUnits');
const data = read<Item[]>('data');
const cards = Object.values(read<Record<string, VisionCard>>('visionCards'));

/**
 * One row for each meaning of an id: a list file takes the id as it is, a full save through `gameIds.json`, so the two can
 * import different things under the same id (or only one of them accepts it).
 */
function rows<T extends object>(candidates: Iterable<string>, table: IdTable, meaning: (id: string) => T | undefined) {
  const same = new Set(table.same);
  return [...new Set(candidates)].sort().flatMap((id) => {
    const target = table.other[id] ?? (same.has(id) ? id : undefined);
    const full = target ? meaning(target) : undefined;
    const list = meaning(id);
    if (full && JSON.stringify(full) === JSON.stringify(list)) return [{ id, ...full, fullSave: true, listFile: true }];
    return [
      ...(full ? [{ id, ...full, fullSave: true, listFile: false }] : []),
      ...(list ? [{ id, ...list, fullSave: false, listFile: true }] : []),
    ];
  });
}

function unitRows() {
  const releasedUnits = Object.values(units).filter((unit) => !unit.braveShifted && released[unit.id]);
  const copyOf = unitIdReader({ server: 'GL', releasedUnits, units });
  const meaning = (id: string) => {
    const copy = id.startsWith('9') ? undefined : copyOf(id);
    if (!copy) return undefined;
    const born = isNV(units[copy.base]);
    // a unit born NV also reads its Brave Shift (17) and an NV+ it does not have (27) as one more NV copy: not listed
    if (born && id !== copy.base && (id.endsWith('17') || (id.endsWith('27') && copy.kind === 'nv'))) return undefined;
    const label = {
      base: `${id.slice(-1)}★`,
      sevenStar: '7★',
      nv: born ? 'NV' : 'NVA',
      nvPlus: 'NV+',
    }[copy.kind];
    return { name: units[copy.base].name, copy: label, siteId: copy.base };
  };
  // every ending of the ids of the units, and the ids only the game has
  const prefixes = new Set(
    Object.keys(units)
      .filter((id) => /^\d+$/.test(id))
      .map((id) => id.slice(0, -2)),
  );
  const endings = [...prefixes].flatMap((prefix) =>
    Array.from({ length: 100 }, (_, end) => prefix + String(end).padStart(2, '0')),
  );
  return rows([...endings, ...ids.units.same, ...Object.keys(ids.units.other)], ids.units, meaning);
}

function itemRows() {
  const entries = new Map<string, { name: string; type: string }>([
    ...cards.map((card) => [card.id, { name: card.name, type: 'visionCard' }] as const),
    ...data.map((item) => [item.id, { name: item.name, type: item.type }] as const),
  ]);
  const candidates = [...entries.keys(), ...ids.items.same, ...Object.keys(ids.items.other)];
  const { inventory } = importInventory(
    [...new Set(candidates)].map((id) => ({ id, count: 1 })),
    data,
    cards,
    read<Enchantments>('itemEnchants'),
    itemEnhancementBySkillId,
    'GL',
  );
  return rows(candidates, ids.items, (id) =>
    typeof (inventory as Record<string, unknown>)[id] === 'number' ? { ...entries.get(id)!, siteId: id } : undefined,
  );
}

/** The consumables the site shows: the fragments that awaken a unit. */
function consumableRows() {
  const names: Record<string, Set<string>> = {};
  for (const unit of Object.values(units)) {
    if (!unit.fragmentId || unit.braveShifted || !/^\d+$/.test(unit.id)) continue;
    (names[unit.fragmentId] ??= new Set()).add(unit.name);
  }
  return Object.keys(names)
    .sort()
    .map((id) => ({ id, fragmentOf: [...names[id]].join(', ') }));
}

describe('the ids a developer can write (importIds.json)', () => {
  const catalogue = { version: ids.version, units: unitRows(), items: itemRows(), consumables: consumableRows() };
  const unit = (id: string) => catalogue.units.filter((row) => row.id === id);

  it('says what each id imports in each format', () => {
    const rain = { id: '100000105', name: 'Rain', copy: '5★', siteId: '100000102' };
    expect(unit('100000105')).toEqual([{ ...rain, fullSave: true, listFile: true }]);
    expect(unit('800000105')).toEqual([{ ...rain, id: '800000105', fullSave: true, listFile: false }]);
    expect(unit('312000517').map((row) => row.name)).toEqual(['Duran']);
    expect(unit('100031017')).toEqual([]); // the Brave Shift of a unit born NV
  });

  it('is published as it is built here', async () => {
    await expect(JSON.stringify(catalogue)).toMatchFileSnapshot(resolve('public/ALL/importIds.json'));
  });
});
