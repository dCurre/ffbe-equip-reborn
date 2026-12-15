import { Item } from '../../game/models/item.model';
import { ItemEntry } from './inventory-model';

/** An item of the game that is used up (not equipment): a row of `consumables.json`. */
export interface Consumable {
  id: string;
  name: string;
  icon?: string;
  desc?: string;
  /** the kind, one of `STRINGS.inventory.consumableGroups` */
  group: string;
  /** Elvlin's English name of a Japanese-named item (a machine translation: searched, never shown) */
  alt?: string;
  /** only Japan has it (the name can be English: Elvlin's) */
  jp?: boolean;
  /** `Offline`: made by Elvlin for Exvius Offline (the card shows its badge) */
  server?: string;
}

/** A consumable as a line of the inventory, the same as an equipment or a materia, with its quantity. */
export const consumableEntry = (consumable: Consumable, count: number): ItemEntry => ({
  key: consumable.id,
  item: {
    id: consumable.id,
    name: consumable.name,
    type: 'consumable',
    access: [],
    icon: consumable.icon,
    description: consumable.desc,
    group: consumable.group,
    server: consumable.server,
  } as Item,
  ownedNumber: count,
  owned: count > 0,
  enhanced: false,
  enhancementPos: 0,
});
