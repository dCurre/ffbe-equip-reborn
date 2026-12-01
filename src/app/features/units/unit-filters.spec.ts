import { signal } from '@angular/core';
import { UnitFilters } from './unit-filters';

describe('UnitFilters', () => {
  it('counts each choice, and clears them all', () => {
    const filters = new UnitFilters(signal([]));
    filters.toggleOnlyOwned(true);
    filters.onlySevenStar.set(true);
    filters.selectedBase.set(['3', '5']);
    filters.pickLetter(['R']);
    expect(filters.active()).toBe(5);

    filters.toggleOnlyOwned(false); // the 7★ choice is among the owned ones
    expect(filters.active()).toBe(3);

    filters.clear();
    expect(filters.active()).toBe(0);
  });

  it('shows only the favourite units', () => {
    const filters = new UnitFilters(signal([]));
    const unit = { id: '1', min_rarity: '5', max_rarity: '7' } as never;
    filters.onlyFavourites.set(true);
    expect(filters.passes(unit, { number: 1, farmable: 0 })).toBe(false);
    expect(filters.passes(unit, { number: 1, farmable: 0, favourite: true })).toBe(true);
    filters.clear();
    expect(filters.passes(unit, undefined)).toBe(true);
  });

  it('keeps one letter at a time', () => {
    const filters = new UnitFilters(signal([]));
    filters.pickLetter(['R']);
    filters.pickLetter(['R', 'F']);
    expect(filters.selectedLetters()).toEqual(['F']);
    expect(filters.passesLetter('Fina')).toBe(true);
    expect(filters.passesLetter('Rain')).toBe(false);
    filters.pickLetter([]);
    expect(filters.passesLetter('Rain')).toBe(true);
  });
});
