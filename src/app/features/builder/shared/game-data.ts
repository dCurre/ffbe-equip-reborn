import type { Item } from '../../../game/helpers/item';
import type { BuildItem, CoreEsper, ItemEnchantments } from '../../../../core/builder/build-types';
import { getEsperItem } from '../../../../core/builder/item-conditions';
import type { LeaderSkill } from '../../../../core/builder/leader-skill';
import type { LegacyValues } from '../../../shared/services/legacy';
import { withLegacy } from './legacy-apply';
import { esperSkills, type EsperBoard, type EsperSummon } from '../../espers/esper-model';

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
  /** the boards, by Esper name: the abilities an Esper teaches */
  esperBoards: Record<string, EsperBoard> = {};
  /** the leader skills, by the id the units have */
  leaderSkills: Record<string, LeaderSkill> = {};
  /** the evocation of each rarity, by Esper name */
  esperSummons: Record<string, EsperSummon[]> = {};

  /** the old values of the reworks while the switch is on */
  private legacy: LegacyValues | null = null;

  /** Gives the items, their skills and the Espers their values before the reworks (`values`), or today's (null). */
  setLegacy(values: LegacyValues | null): void {
    this.legacy = values;
    // new lists and new objects for what changes: the page reads them again
    const update = (items: Item[]) => items.map((item) => withLegacy(item, values));
    this.data = update(this.data);
    this.globalData = this.data.filter((item) => !item['server']);
    this.espers = update(this.espers);
    this.globalEspers = update(this.globalEspers);
  }

  /** An item of a build as the switch says. */
  current<T extends Item | BuildItem>(item: T): T {
    return withLegacy(item, this.legacy);
  }

  /** the Espers of the source chosen in the page */
  espersFor(source: string): Item[] {
    if (source === 'global') return this.globalEspers;
    // owned equipment only: the default (max) Espers the user does not have stay out
    if (source === 'owned' && this.ownedEsperIds) return this.espers.filter((esper) => this.ownedEsperIds!.has(esper.id));
    return this.espers;
  }

  /** An Esper as a build holds it, with the abilities of its learned nodes. */
  esperItem(esper: CoreEsper): BuildItem {
    const item = getEsperItem({ ...esper, skills: esperSkills(esper, this.esperBoards[esper.name], this.esperSummons[esper.name]) });
    return withLegacy(item, this.legacy);
  }
}
