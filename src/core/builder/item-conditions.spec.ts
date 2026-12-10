import { describe, expect, it } from 'vitest';
import { areConditionOK } from './item-conditions.js';
import type { BuildItem, Slot } from './build-types.js';

describe('areConditionOK with several weapons', () => {
  const sword: Slot = { id: '1', type: 'sword' };
  const gun: Slot = { id: '2', type: 'gun' };

  it('reads a list of weapons as any one of them', () => {
    const item: BuildItem = { equipedConditions: ['sword', 'gun'] };
    expect(areConditionOK(item, [sword, null])).toBe(true);
  });

  it('needs all of them with equipedAll', () => {
    const item: BuildItem = { equipedConditions: ['sword', 'gun'], equipedAll: true };
    expect(areConditionOK(item, [sword, null])).toBe(false);
    expect(areConditionOK(item, [sword, gun])).toBe(true);
  });
});

describe('areConditionOK with an "Any <type>" slot', () => {
  it('does not count a placeholder as an item of its type', () => {
    const anyKatana: Slot = { name: 'Any katana', type: 'katana', placeHolder: true };
    const anyHelm: Slot = { name: 'Any helm', type: 'helm', placeHolder: true };
    expect(areConditionOK({ equipedConditions: ['katana'] }, [anyKatana, null])).toBe(false);
    expect(areConditionOK({ equipedConditions: ['helm'] }, [null, null, anyHelm])).toBe(false);
    expect(areConditionOK({ equipedConditions: ['unarmed'] }, [anyKatana, null])).toBe(true);
  });
});
