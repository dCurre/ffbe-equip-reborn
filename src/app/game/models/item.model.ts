import type { BuildItem } from '../../../core/builder/build-types';
import type { BaseStat } from '../../../core/constants/base-lists';
import type { Skill } from '../../../core/skill-data';

/**
 * An item of `data.json` (equipment, materia, esper, vision card...): the fields the engine reads (`BuildItem`), the
 * ones every item has, and the ones only the pages read.
 */
export interface Item extends BuildItem {
  id: string;
  name: string;
  type: string;
  access: string[];
  searchString?: string;
  calculatedValue?: number;
  rarity?: number;
  sortId?: number;
  wikiEntry?: string;
  eventNames?: string[];
  /** the units whose vision card this is */
  vc?: string[];
  accuracy?: number;
  mpRefresh?: number;
  evoMag?: number;
  drawAttacks?: number;
  ailments?: { name: string; percent: number }[];
  guts?: { chance: number; ifHpOver: number; time: number };
  /** the stats the item can lose to a break */
  breakability?: Partial<Record<BaseStat, boolean>>;
  /** a text of the condition of the item */
  condition?: string;
  skills?: Skill[];
  autoCastedSkills?: Skill[];
  startOfTurnSkills?: { chance: number; skill: Skill }[];
  counterSkills?: { chance: number; counter: string; maxTime?: number; skill: Skill }[];
  /** an enhanced copy: the item it is made from */
  originalItem?: Item;
  /** the encyclopedia: the item without its unit-exclusive bonuses, and those bonuses */
  baseVersion?: Item;
  exclusiveBonuses?: { units: string[]; bonus: Item }[];
  /** shown by the item name, set by no data of this site (the old site had them) */
  outclassedBy?: string;
  userPseudo?: string;
  /** a consumable: what it does */
  description?: string;
}
