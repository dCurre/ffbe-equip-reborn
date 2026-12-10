import { combineTwoItems } from '../../../core/builder/item-combination';
import { weaponList } from '../../../core/constants/item-types';
import { ExclusiveBonus, fieldsOf, Item } from './item';
import type { BuildItem } from '../../../core/builder/build-types';
import { itemEffects } from './item-effects';
import { itemStats } from './item-stats';

/** A vision card of `visionCards.json`: its base values and, for each level, what that level adds. */
export interface VisionCard extends Item {
  levels: Record<string, unknown>[];
}

/** The card instance at a level: the base values with the values of that level (`level` is 1-based). */
export function cardInstance(card: VisionCard, level: number): Item {
  const instance = combineTwoItems(card, card.levels[level - 1] as BuildItem) as Item;
  instance.level = level;
  return instance;
}

/**
 * Every way a card can be used: for each conditional bonus of a level, with it and without it. A bonus that needs
 * equipped types gives them to its variant (`equipedConditions`), which the Builder checks as for items.
 */
function combinations(
  item: Item,
  conditionals: Record<string, unknown>[],
  found: (item: Item) => void,
  index = 0,
): void {
  if (index === conditionals.length) {
    found(item);
    return;
  }
  combinations(item, conditionals, found, index + 1);
  const conditional = conditionals[index];
  const had = (item['equipedConditions'] as string[] | undefined) ?? [];
  const wants = (conditional['equipedConditions'] as string[] | undefined) ?? [];
  const types = [...new Set([...had, ...wants])];
  // a list of weapons reads "one of them" (`areConditionOK`): two weapon bonuses together are marked `equipedAll`, both needed
  // (a unit has two hands: three weapons can never all be equipped)
  const bothWeapons = had.length && wants.length && types.length > had.length && types.every((type) => weaponList.includes(type));
  if (bothWeapons && types.length > 2) return;
  const combined = combineTwoItems(item, conditional as BuildItem) as Item;
  if (types.length) combined['equipedConditions'] = types;
  if (bothWeapons) combined['equipedAll'] = true;
  for (const field of [
    'exclusiveUnits',
    'exclusiveSex',
    'max7StarUnit',
    'exclusiveRoles',
    'chainMastery',
    'singleWielding',
  ]) {
    if (conditional[field]) fieldsOf(combined)[field] = conditional[field];
  }
  // both bonuses only for the units of both lists
  const units = item['exclusiveUnits'] as string[] | undefined;
  if (units && conditional['exclusiveUnits']) {
    combined['exclusiveUnits'] = units.filter((id) => (conditional['exclusiveUnits'] as string[]).includes(id));
    if (!(combined['exclusiveUnits'] as string[]).length) return;
  }
  combinations(combined, conditionals, found, index + 1);
}

/** The cards as items of `data`: one for each level (and conditional), with the id `<card>-<level>`. */
export function cardsAsItems(cards: Readonly<Record<string, VisionCard>>): Item[] {
  const items: Item[] = [];
  for (const card of Object.values(cards)) {
    card.levels.forEach((levelValues, index) => {
      // the card itself has no stats: the level gives them all (guts, chainMastery... that combineTwoItems does not add)
      const instance = JSON.parse(JSON.stringify({ ...card, ...levelValues })) as Item;
      instance.id = `${card.id}-${index + 1}`;
      instance.level = index + 1;
      const conditionals = (levelValues['conditional'] as Record<string, unknown>[] | undefined) ?? [];
      // each level keeps its own stats (the old site gave every level those of the last one)
      combinations(instance, conditionals, (found) => items.push(found));
    });
  }
  return items;
}

/**
 * For the Encyclopedia: each card shows its version with no conditional bonus, and every conditional bonus apart
 * (`exclusiveBonuses`, as `withExclusiveBonus` for items), whatever it needs: units, sex, role or equipped types.
 * A conditional with nothing to show (`max7StarUnit` alone) is left out.
 */
export function withCardBonuses(items: readonly Item[]): Item[] {
  // the first version of each level is the one with no bonus (`combinations`)
  const plains = new Map<string, Item>();
  for (const item of items) if (!plains.has(item.id)) plains.set(item.id, item);
  return items.map((item) => {
    const bonuses = ((item['conditional'] ?? []) as Record<string, unknown>[])
      .map(({ exclusiveUnits = [], ...bonus }): ExclusiveBonus => ({
        units: exclusiveUnits as string[],
        bonus: { type: item.type, ...bonus } as Item,
      }))
      .filter(({ bonus }) => itemStats(bonus).some((stat) => stat.text) || itemEffects(bonus).length);
    return bonuses.length ? { ...item, baseVersion: plains.get(item.id), exclusiveBonuses: bonuses } : item;
  });
}
