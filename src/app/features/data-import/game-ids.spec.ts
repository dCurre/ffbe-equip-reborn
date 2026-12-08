import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importUnits } from '../units/unit-import';
import { GameUnit, TrustItem } from '../units/unit-model';
import { GameIds, toSiteIds } from './save-import';

const read = <T>(name: string): T => JSON.parse(readFileSync(`public/ALL/${name}.json`, 'utf8'));
const ids = read<GameIds>('gameIds');
const units = read<Record<string, GameUnit>>('units');
const released = read<Record<string, unknown>>('releasedUnits');
const items = read<TrustItem[]>('data');

describe('the ids of FFBE Offline (gameIds.json)', () => {
  it('gives each id of the game one meaning', () => {
    for (const { same, other } of [ids.units, ids.items]) {
      expect(same.filter((id) => id in other)).toEqual([]);
    }
  });

  it('translates only to items the site has', () => {
    const known = new Set(
      [...items, ...Object.values(read<Record<string, { id: string }>>('visionCards'))].map((i) => i.id),
    );
    expect([...ids.items.same, ...Object.values(ids.items.other)].filter((id) => !known.has(id))).toEqual([]);
  });

  it('matches the confirmed translations', () => {
    const confirmed: Record<keyof GameIds, Record<string, [string, string]>> = JSON.parse(
      readFileSync('tools/ids/confirmed.json', 'utf8'),
    );
    for (const kind of ['units', 'items'] as const) {
      for (const [gameId, [siteId]] of Object.entries(confirmed[kind])) {
        expect(toSiteIds([{ id: gameId }], ids[kind]).known).toEqual([{ id: siteId }]);
      }
    }
  });

  it('translates only to units the import accepts', () => {
    const releasedUnits = Object.values(units).filter((unit) => !unit.braveShifted && released[unit.id]);
    const file = Object.values(ids.units.other).map((id) => ({ id, level: 1, tmr: 1000 }));
    expect(importUnits(file, { server: 'GL', releasedUnits, units, items }).messages).toEqual([]);
  });

  it('imports the copies and the Japan forms of a save, never another unit with the same id', () => {
    // Rain (a copy), Rain -Revenge of the Lost Nation- NV+, Shiloh NV+, then Kaito 7★, which on the site is Yoshikiri
    const save = ['800000105', '891000001', '342000327', '401008507'].map((id) => ({ id, level: 1, tmr: 1000 }));
    const { known, unknown } = toSiteIds(save, ids.units);
    const releasedUnits = Object.values(units).filter((unit) => !unit.braveShifted && released[unit.id]);
    const { owned, messages } = importUnits(known, { server: 'GL', releasedUnits, units, items });
    expect(unknown).toEqual(['401008507']);
    expect(messages).toEqual([]);
    expect(Object.keys(owned).sort()).toEqual(['100000102', '100045207', '342000307']);
    expect(owned['342000307'].nvPlus).toBe(1);
  });

  it('refuses an item that is another one on the site under the same id', () => {
    expect(toSiteIds([{ id: '301002400' }], ids.items).unknown).toEqual(['301002400']); // the Global Deathstroke
  });
});
