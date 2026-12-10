/** The user's collection as the Drive files keep it: the builder reads it to know what can be used. */

/** What the user owns of one unit (`number` = 6* or under, `farmable` = TMR still to farm; the others only for 7* / NV units). */
export interface OwnedUnit {
  number: number;
  farmable: number;
  sevenStar?: number;
  farmableStmr?: number;
  nv?: number;
  /** the base copies by exact rarity ("1" … "6"); valid only while it adds up to `number` (see `copiesByRarity`) */
  base?: Record<string, number>;
  /** how many of the `nv` copies are NV+ */
  nvPlus?: number;
  /** the NV copies at each EX level (EX0 to EX3); valid only while it adds up to `nv` (see `exCounts`) */
  exCopies?: number[];
  /** how many of the `exCopies` of each level are NV+; valid only while it adds up to `nvPlus` (see `nvPlusExCounts`) */
  nvPlusEx?: number[];
  /** the highest EX level of the NV copies */
  exRank?: number;
  tmrMoogles?: number[];
  favourite?: boolean;
}

export type OwnedUnits = Record<string, OwnedUnit>;

/** The item counts by item id, plus the two sub-objects stored next to them. */
export interface ItemInventory {
  enchantments: Record<string, string[][]>;
  /** the level of each copy of a vision card (none: level 1) */
  visionCardsLevels: Record<string, (number | null)[]>;
  [itemId: string]: number | Record<string, string[][]> | Record<string, (number | null)[]>;
}
