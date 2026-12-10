import { afterEach, describe, expect, it } from 'vitest';
import type { ServerContext } from '../../../shared/services/server-context';
import { BuilderState } from './builder-state';
import { savedUnitFilters, saveUnitFilter } from './unit-list-filters';

afterEach(() => localStorage.clear());

describe('the unit list checkboxes kept in the browser', () => {
  it('start as the Builder always had them when nothing was saved', () => {
    expect(savedUnitFilters()).toEqual({ onlyNvUnits: true, onlyNvPlusUnits: false, onlyOwnedUnits: false });
  });

  it('keep each choice, and leave the others as they were', () => {
    saveUnitFilter('onlyNvUnits', false);
    saveUnitFilter('onlyNvPlusUnits', true);
    expect(savedUnitFilters()).toEqual({ onlyNvUnits: false, onlyNvPlusUnits: true, onlyOwnedUnits: false });
    saveUnitFilter('onlyOwnedUnits', true);
    expect(savedUnitFilters()).toEqual({ onlyNvUnits: false, onlyNvPlusUnits: true, onlyOwnedUnits: true });
  });

  it('ignore a saved value that cannot be read, or one of another kind', () => {
    localStorage.setItem('builderUnitFilters', 'not json');
    expect(savedUnitFilters().onlyNvUnits).toBe(true);
    localStorage.setItem('builderUnitFilters', JSON.stringify({ onlyNvUnits: 'no', onlyOwnedUnits: true }));
    expect(savedUnitFilters()).toEqual({ onlyNvUnits: true, onlyNvPlusUnits: false, onlyOwnedUnits: true });
  });

  it('are what a new page of the Builder starts with', () => {
    saveUnitFilter('onlyNvUnits', false);
    saveUnitFilter('onlyOwnedUnits', true);
    const s = new BuilderState({} as unknown as ServerContext);
    expect([s.onlyNvUnits(), s.onlyNvPlusUnits(), s.onlyOwnedUnits()]).toEqual([false, false, true]);
  });
});
