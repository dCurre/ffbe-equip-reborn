import type { UnitData } from './unit.model';

/** every unit by id, to name the units a TMR belongs to */
export type ItemUnits = Readonly<Record<string, Pick<UnitData, 'name' | 'jpname' | 'wikiEntry' | 'variantOf' | 'server'>>>;

/** the enchantments (`itemEnchants.json`), to name the rare enhancements of an item */
export type ItemEnchantments = Readonly<Record<string, { effects: string }>>;
