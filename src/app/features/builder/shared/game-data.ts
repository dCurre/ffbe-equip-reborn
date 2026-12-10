import type { Item } from '../../../game/helpers/item';
import type { ItemEnchantments } from '../../../../core/builder/build-types';

/** The game data the builder works on, filled once when the page starts. */
export class GameData {
  data: Item[] = [];
  /** `data` without the items that only the Japan version has */
  globalData: Item[] = [];
  enchantments: ItemEnchantments = {};
  /** every Esper: the owned ones (saved in the Esper page) first, then the default ones the user does not have */
  espers: Item[] = [];
  /** `espers` as the Global version has them (the Japan-only boards and nodes left out): the "JP excluded" source */
  globalEspers: Item[] = [];
  /** the ids of the Espers the user owns; null when the user saved none (the Espers are not told apart) */
  ownedEsperIds: ReadonlySet<string> | null = null;

  /** the Espers of the source chosen in the page */
  espersFor(source: string): Item[] {
    if (source === 'global') return this.globalEspers;
    // owned equipment only: the default (max) Espers the user does not have stay out
    if (source === 'owned' && this.ownedEsperIds) return this.espers.filter((esper) => this.ownedEsperIds!.has(esper.id));
    return this.espers;
  }
}
