import { describe, expect, it } from 'vitest';
import { fitsMateriaSlot, linkedItemSlot } from './slots.js';

describe('EX ability slot rules', () => {
  const ex = { type: 'materia', exAbility: true };
  const materia = { type: 'materia' };
  const nvPlus = Array.from({ length: 13 }, (_, slot) => (slot === 12 ? ['materia'] : []));
  const other = Array.from({ length: 13 }, () => [] as string[]);

  it('puts an EX ability only in slot 12, and the other materia never there', () => {
    expect(fitsMateriaSlot(ex, 12)).toBe(true);
    expect(fitsMateriaSlot(ex, 6)).toBe(false);
    expect(fitsMateriaSlot(materia, 6)).toBe(true);
    expect(fitsMateriaSlot(materia, 12)).toBe(false);
  });

  it('moves the EX ability of an old link from a materia slot to the free slot 12 of an NV+ unit, else drops it', () => {
    expect(linkedItemSlot(ex, 7, nvPlus, [])).toBe(12);
    const taken: unknown[] = [];
    taken[12] = ex;
    expect(linkedItemSlot(ex, 7, nvPlus, taken)).toBe(-1);
    expect(linkedItemSlot(ex, 7, other, [])).toBe(-1);
    expect(linkedItemSlot(materia, 12, nvPlus, [])).toBe(-1);
  });

  it('keeps the slot of everything else', () => {
    expect(linkedItemSlot(ex, 12, nvPlus, [])).toBe(12);
    expect(linkedItemSlot(materia, 8, other, [])).toBe(8);
    expect(linkedItemSlot({ type: 'sword' }, 0, other, [])).toBe(0);
    expect(linkedItemSlot(ex, -1, nvPlus, [])).toBe(-1);
  });
  it('loads a version 2 link from before the EX ability slot with every item in its slot', () => {
    // the items of a unit of such a link (and of a Drive saved team, same data): slots 0-10, the esper apart
    const oldLinkUnit = {
      items: [
        { id: 'sword', slot: 0, pinned: true },
        { id: 'shield', slot: 1, pinned: false },
        { id: 'hat', slot: 2, pinned: false },
        { id: 'clothes', slot: 3, pinned: false },
        { id: 'ring', slot: 4, pinned: false },
        { id: 'ring2', slot: 5, pinned: false },
        { id: 'materia1', slot: 6, pinned: false },
        { id: 'materia2', slot: 9, pinned: true },
        { id: 'card', slot: 10, pinned: false },
      ],
      esperId: 'Ifrit',
    };
    const types: Record<string, string> = { materia1: 'materia', materia2: 'materia', card: 'visionCard' };
    for (const equipable of [nvPlus, other]) {
      const slots = oldLinkUnit.items.map((entry) =>
        linkedItemSlot({ type: types[entry.id] ?? 'sword' }, entry.slot, equipable, []),
      );
      expect(slots).toEqual(oldLinkUnit.items.map((entry) => entry.slot));
    }
  });
});
