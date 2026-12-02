import { is7StarOrNV, isNV, isNVA } from '../../../core/constants/unit-restrictions';
import { isOwned, OwnedUnit } from '../../shared/services/inventory';
import type { Card } from './unit-card/unit-card';
import type { LinkedUnit } from './unit-export';
import {
  canAwaken,
  canRemove,
  copiesByRarity,
  exCounts,
  GameUnit,
  initialOf,
  RarityParts,
  rarityParts,
  sortByRarity,
  TrustItem,
  unitImage,
  unlockedTrust,
} from './unit-model';

/** The cards under one heading of the Units page. */
export interface Group {
  /** the id of the group */
  id: string;
  title: string;
  rarity?: RarityParts;
  cards: Card[];
}

export interface HistoryEntry {
  date: string;
  sources: { type: string; units?: string[] }[];
}

/** What the collection says about one unit. */
export interface CardData {
  owned: OwnedUnit | undefined;
  /** the collection of a shared link */
  readOnly: boolean;
  /** the TMR and STMR items of the unit */
  tmr: TrustItem | undefined;
  stmr: TrustItem | undefined;
  fragments: number;
}

export function buildCard(unit: GameUnit, data: CardData): Card {
  const { owned, readOnly } = data;
  // what the stylesheet reads (`classes`) and what the card reads: each worked out once
  const sevenStars = !isNV(unit) && !!owned?.sevenStar;
  const awakenable = canAwaken(unit, owned);
  const farmable = (owned?.farmable ?? 0) > 0;
  const farmableStmr = (owned?.farmableStmr ?? 0) > 0;
  const timeLimited = unit.summon_type === 'event';
  const canStmr = is7StarOrNV(unit);
  const classes = [
    isOwned(owned) ? 'owned' : 'notOwned',
    owned?.tmrMoogles ? 'tmrMoogles' : '',
    farmable ? 'farmable' : '',
    farmableStmr ? 'farmableStmr' : '',
    awakenable ? 'awakenable' : '',
    timeLimited ? 'timeLimited' : '',
    sevenStars ? 'sevenStars' : 'notSevenStars',
    isNV(unit) ? 'NV' : 'notNV',
    isNVA(unit) ? 'NVA' : 'notNVA',
    canStmr ? 'showStmr' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const unlocked = unlockedTrust(owned);
  // a shared collection keeps only the numbers unlocked
  const shared: LinkedUnit | undefined = owned;
  const trust = (item: TrustItem | undefined, shared: number, mine: { unlocked: number; copies: number }) =>
    item || readOnly
      ? { name: item?.name ?? '', item, farmed: readOnly ? shared : mine.unlocked, total: mine.copies }
      : null;
  return {
    unit,
    classes,
    image: unitImage(unit, owned),
    rarity: rarityParts(unit.min_rarity, unit.max_rarity),
    timeLimited,
    name: unit.name,
    nv: owned?.nv ?? 0,
    hasEx: unit.max_rarity === 'NV',
    canRaiseEx: unit.max_rarity === 'NV' && !!owned?.nv && exCounts(owned)[3] < owned.nv,
    copies: copiesByRarity(unit, owned),
    moogles: owned?.tmrMoogles ?? [],
    fragments: data.fragments,
    tmr: trust(data.tmr, shared?.farmed ?? 0, unlocked.tmr),
    stmr: trust(data.stmr, shared?.farmedStmr ?? 0, unlocked.stmr),
    sevenStars,
    canAwaken: awakenable,
    canRemove: canRemove(unit, owned),
    owned: isOwned(owned),
    favourite: !!owned?.favourite,
    farmable,
    farmableStmr,
    canStmr,
  };
}

/** One heading for each "min of max" rarity. */
export function rarityGroups(units: readonly GameUnit[], card: (unit: GameUnit) => Card): Group[] {
  const groups: Group[] = [];
  for (const unit of sortByRarity(units)) {
    const max = unit.max_rarity;
    // only a unit born NV can reach NV+: those have their own heading
    const id = `rarity-${unit.min_rarity}-of-${max}${unit.nvPlus ? '-plus' : ''}`;
    let group = groups[groups.length - 1];
    if (group?.id !== id) {
      const rarity = rarityParts(unit.min_rarity, max);
      if (unit.nvPlus && rarity.icon === 'crystal-NV') rarity.icon = 'crystal-NVPlus';
      group = { id, title: id, rarity, cards: [] };
      groups.push(group);
    }
    group.cards.push(card(unit));
  }
  return groups;
}

/** The units (already sorted by `name`) with one heading for each first letter. */
export function letterGroups(
  units: readonly GameUnit[],
  name: (unit: GameUnit) => string,
  card: (unit: GameUnit) => Card,
): Group[] {
  const groups: Group[] = [];
  for (const unit of units) {
    const letter = initialOf(name(unit));
    if (groups[groups.length - 1]?.title !== letter) groups.push({ id: `letter-${letter}`, title: letter, cards: [] });
    groups[groups.length - 1].cards.push(card(unit));
  }
  return groups;
}

/** One heading for each date with a banner that has some of the units shown. */
export function historyGroups(
  history: readonly HistoryEntry[],
  shown: ReadonlySet<string>,
  cards: ReadonlyMap<string, Card>,
): Group[] {
  const groups: Group[] = [];
  for (const { date, sources } of history) {
    const found = sources
      .filter((source) => source.type === 'banner')
      .flatMap((source) => source.units ?? [])
      .flatMap((id) => (shown.has(id) ? (cards.get(id) ?? []) : []));
    if (found.length) groups.push({ id: date, title: date, cards: found });
  }
  return groups;
}

/** The groups cut after `limit` cards. */
export function firstCards(groups: readonly Group[], limit: number): Group[] {
  const first: Group[] = [];
  let left = limit;
  for (const group of groups) {
    if (left <= 0) break;
    first.push(left >= group.cards.length ? group : { ...group, cards: group.cards.slice(0, left) });
    left -= group.cards.length;
  }
  return first;
}
