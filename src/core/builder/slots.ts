// The slots of a build (`build` and `fixedItems`): 0-1 hands, 2 head, 3 body, 4-5 accessories, 6-9 materia, 10 vision
// card, 11 esper, 12 EX ability (NV+ units only), then the active passives. Share links and saved teams store these
// numbers: never renumber them.

export const MATERIA_SLOTS = [6, 7, 8, 9];
export const VISION_CARD_SLOT = 10;
export const ESPER_SLOT = 11;
export const EX_ABILITY_SLOT = 12;
/** The number of equipped slots: the active passives start at this index. */
export const EQUIPPED_SLOT_COUNT = 13;
/** The slots of inventory items: equipment, materia and EX ability. */
export const ITEM_SLOTS = [0, 1, 2, 3, 4, 5, ...MATERIA_SLOTS, EX_ABILITY_SLOT];
/** Every equipped slot but the esper. */
export const ITEM_AND_VISION_CARD_SLOTS = [...ITEM_SLOTS, VISION_CARD_SLOT];

/** An EX ability goes only in the EX ability slot, and a materia that is not one never goes there. */
export const fitsMateriaSlot = (item: { type?: string; exAbility?: boolean }, slot: number): boolean =>
  !!item.exAbility === (slot === EX_ABILITY_SLOT);

/**
 * The slot of a materia read from a link: an EX ability saved in a materia slot (a link from before the EX ability slot)
 * moves to the EX ability slot when the unit has it free, else it is dropped (-1). Other items keep their slot.
 */
export function linkedItemSlot(
  item: { type?: string; exAbility?: boolean },
  slot: number,
  equipable: string[][],
  fixedItems: unknown[],
): number {
  if (item.type !== 'materia' || slot < 0 || fitsMateriaSlot(item, slot)) return slot;
  return item.exAbility && equipable[EX_ABILITY_SLOT]?.length && !fixedItems[EX_ABILITY_SLOT] ? EX_ABILITY_SLOT : -1;
}
