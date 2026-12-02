/** The sexes an item can be limited to (`exclusiveSex`). */
export const sexList = ['female', 'male'] as const;

/** The roles of a unit (`roles`), and the roles an item can be limited to (`exclusiveRoles`). */
export const roleList = [
  'physicalAttacker',
  'magicalAttacker',
  'physicalTank',
  'magicalTank',
  'healer',
  'support',
  'debuffer',
] as const;

export type Sex = (typeof sexList)[number];
export type Role = (typeof roleList)[number];
/** The rarity of a unit as the data files write it (`min_rarity`, `max_rarity`); NV+ is the flag `nvPlus`, not a rarity. */
export type Rarity = '1' | '2' | '3' | '4' | '5' | '6' | '7' | 'NV';

/** The highest level of each rarity (a skill asking more is never learned at it). */
export const maxLevelByRarity: Record<string, number> = { 1: 15, 2: 30, 3: 40, 4: 60, 5: 80, 6: 100, 7: 120, NV: 120 };

/** Born NV. */
export const isNV = (unit: { min_rarity?: Rarity } | undefined): boolean => unit?.min_rarity === 'NV';
/** Born lower and awakened to NV. */
export const isNVA = (unit: { min_rarity?: Rarity; max_rarity: Rarity }): boolean => unit.max_rarity === 'NV' && !isNV(unit);
export const is7StarOrNV = (unit: { max_rarity: Rarity }): boolean => unit.max_rarity === '7' || unit.max_rarity === 'NV';

/** Who can equip an item: the sexes first, then the roles (the order of the filters and of the icons). */
export const restrictionList: readonly string[] = [...sexList, ...roleList];
