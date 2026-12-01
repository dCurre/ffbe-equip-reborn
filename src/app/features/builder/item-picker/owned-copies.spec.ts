import { describe, expect, it } from 'vitest';
import { Item } from '../../../game/helpers/item';
import { withOwnedCopies } from './owned-copies';

describe('withOwnedCopies', () => {
  it('adds each different enhanced copy after its item', () => {
    const items = [{ id: '1', type: 'staff' }, { id: '2', type: 'staff' }] as Item[];
    const copies = [['mag_15'], ['mag_15'], [], ['atk_20']];
    const result = withOwnedCopies(items, (id) => (id === '1' ? copies : []), {});
    expect(result.map((item) => [item.id, item['enhancements']])).toEqual([
      ['1', undefined],
      ['1', ['mag_15']],
      ['1', ['atk_20']],
      ['2', undefined],
    ]);
    expect(result[1]['mag%']).toBe(15);
  });

  it('leaves out the item when every owned copy is enhanced', () => {
    const items = [{ id: '1', type: 'staff' }] as Item[];
    const rows = (total: number) =>
      withOwnedCopies(items, () => [['mag_15'], ['mag_15']], {}, () => total).map((item) => !!item['enhancements']);
    expect(rows(2)).toEqual([true]);
    expect(rows(3)).toEqual([false, true]);
    expect(withOwnedCopies(items, () => [], {}, () => 0)).toEqual(items);
  });
});
