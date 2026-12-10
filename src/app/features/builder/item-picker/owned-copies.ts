import { applyEnhancements } from '../../../../core/builder/item-combination';
import type { ItemEnchantments } from '../../../../core/builder/build-types';
import { Item } from '../../../game/helpers/item';

/** The enhancements of each enhanced copy the user owns of an item. */
export type OwnedEnhancements = (itemId: string) => readonly (readonly (string | number)[])[];

/**
 * Each item followed by the enhanced copies the user owns of it (equal copies once). With `ownedTotal` (only what is owned
 * is listed) the item itself is left out when every copy of it is enhanced.
 */
export function withOwnedCopies(
  items: readonly Item[],
  owned: OwnedEnhancements,
  enchantments: ItemEnchantments,
  ownedTotal?: (item: Item) => number,
): Item[] {
  return items.flatMap((item) => {
    const enhanced = owned(item.id).filter((copy) => copy.length);
    const copies = new Map(
      enhanced.map((copy) => [JSON.stringify(copy), copy.map((e) => (e === 'rare' ? 'rares' : e))]),
    );
    const rows = [...copies.values()].map((copy) => applyEnhancements(item, copy, enchantments) as Item);
    const allEnhanced = !!ownedTotal && enhanced.length > 0 && enhanced.length >= ownedTotal(item);
    return allEnhanced ? rows : [item, ...rows];
  });
}
