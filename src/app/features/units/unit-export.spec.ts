import { describe, expect, it } from 'vitest';
import type { Rarity } from '../../../core/constants/unit-restrictions';
import { collectionCsv, collectionText, sharedCollection } from './unit-export';
import type { GameUnit } from './unit-model';

const unit = (id: string, name: string, min: Rarity, max: Rarity): GameUnit => ({
  id,
  name,
  min_rarity: min,
  max_rarity: max,
  sex: 'male',
  equip: [],
  stats: { maxStats: {}, pots: {} },
});

const units = [unit('1', 'Sakura', '3', '5'), unit('2', 'Rain', '5', '7'), unit('3', 'Lasswell', '5', '7'), unit('4', 'Fina', '4', '6')];
const owned = {
  '1': { number: 1, farmable: 1 },
  '2': { number: 2, farmable: 0, sevenStar: 1, farmableStmr: 1 },
  '3': { number: 0, farmable: 0, nv: 1, exRank: 2 },
};

describe('unit exports', () => {
  it('writes the owned units as CSV, the highest rarity first', () => {
    expect(collectionCsv(units, owned).split('\n').slice(1)).toEqual([
      '"3";"Lasswell";5;7;0;0;1;1;0;0',
      '"2";"Rain";5;7;2;1;3;0;0;1',
      '"1";"Sakura";3;5;1;0;0;0;1;0',
      '',
    ]);
  });

  it('writes the names by base rarity, with the number of copies', () => {
    expect(collectionText(units, owned)).toBe('Base 5★  \nLasswell, Rain x2\n\nBase 3★  \nSakura');
  });

  it('shares the copies and what they unlocked, nothing still to farm', () => {
    const shared = sharedCollection(units, owned);
    expect(Object.keys(shared)).toEqual(['1', '2', '3']);
    for (const [id, copy] of Object.entries(shared)) {
      const mine = owned[id as keyof typeof owned] as { number: number; farmable: number; sevenStar?: number; nv?: number };
      expect(copy.farmable).toBe(0);
      expect(copy.farmed).toBe(Math.max(0, mine.number + (mine.sevenStar ?? 0) + (mine.nv ?? 0) - mine.farmable));
    }
    expect(shared['2'].farmedStmr).toBe(0); // its only 7★ copy has the STMR still to farm
  });
});
