import { savedView, saveView } from './inventory-view';

describe('inventory view', () => {
  afterEach(() => localStorage.clear());

  it('opens as a first visit when nothing, or nothing readable, was saved', () => {
    expect(savedView()).toMatchObject({ tab: 'equipment', onlyOwned: false, types: [], sorts: {} });
    localStorage.setItem('inventoryView', '{broken');
    expect(savedView().tab).toBe('equipment');
    localStorage.setItem(
      'inventoryView',
      JSON.stringify({ tab: 'x', onlyOwned: 'yes', stmrMoogle: 'a', types: [1, 'sword'], sorts: { materia: { stat: 'x' } } }),
    );
    expect(savedView()).toMatchObject({ tab: 'equipment', onlyOwned: false, stmrMoogle: 0, types: ['sword'], sorts: {} });
  });

  it('gives back what was saved, but never the tools tab', () => {
    const view = { ...savedView(), tab: 'materia', onlyOwned: true, sorts: { materia: { stat: 'name', ascending: true } } };
    saveView(view);
    expect(savedView()).toEqual(view);
    saveView({ ...view, tab: 'settings' });
    expect(savedView().tab).toBe('materia');
  });
});
