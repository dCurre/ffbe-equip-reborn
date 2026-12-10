import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hasStat, type Item } from '../../game/helpers/item';
import { defaultCriteria, matchesCriteria, type SearchUnit } from './unit-search-model';

const search: SearchUnit[] = JSON.parse(readFileSync('public/ALL/unitSearch.json', 'utf8'));
const items: Item[] = JSON.parse(readFileSync('public/ALL/data.json', 'utf8'));

describe('the morale filters (Clash of Wills)', () => {
  it('find the units whose skills increase the morale, at the threshold', () => {
    const filter = { ...defaultCriteria().morale, values: ['moraleFill'] };
    const unit = search.find((u) => u.id === '401002705')!; // an active gives 650
    expect(matchesCriteria(filter, unit, null)).toBe(true);
    expect(matchesCriteria({ ...filter, threshold: 700 }, unit, null)).toBe(false);
    expect(search.filter((u) => matchesCriteria(filter, u, null)).length).toBeGreaterThan(50);
  });

  it('find the items that increase the morale, not the ones that only read it', () => {
    const helm = items.find((i) => i.id === '1100000501')!; // Celestite Helm of Will: Galvanized Morale
    expect(hasStat('morale', helm)).toBe(true);
    expect(hasStat('morale', items.find((i) => i.name === 'Morale Talisman')!)).toBe(false);
  });
});
