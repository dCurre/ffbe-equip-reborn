import { Component, computed, input, output, signal } from '@angular/core';
import { ExclusiveBonus, exclusiveUnitNames, Item } from '../../../game/helpers/item';
import { iconInfo } from '../../../shared/components/icon/icon-map';
import { ItemUnits } from '../../../game/models/item-context.model';
import { itemStats } from '../../../game/helpers/item-stats';
import { sortedValue } from '../../../game/components/item-line/item-line';
import { Icon } from '../../../shared/components/icon/icon';
import { OfflineBadge } from '../../../shared/components/offline-badge/offline-badge';
import { RarityStars } from '../../../shared/components/rarity-stars/rarity-stars';
import { STRINGS } from '../../../strings/en';

/** The items found, one row each to pick: picture, name, type and rarity, how many are owned, the value of the stat asked. */
@Component({
  selector: 'app-item-list',
  imports: [Icon, OfflineBadge, RarityStars],
  templateUrl: './item-list.html',
  styleUrls: ['../../../shared/styles/result-list.css', './item-list.css'],
})
export class ItemList {
  protected readonly t = STRINGS.itemList;
  readonly items = input.required<readonly Item[]>();
  /** the stat the items are sorted by: its value is a column (none: no column) */
  readonly stat = input('');
  /** how many of an item the user owns (none: not logged in) */
  readonly owned = input<(item: Item) => number | null>(() => null);
  readonly selected = input<Item>();
  /** to name the units an exclusive bonus is for */
  readonly units = input<ItemUnits>({});
  readonly picked = output<Item>();
  /** the icon files that do not load (missing from the site): their rows show the picture of the type */
  protected readonly brokenIcons = signal(new Set<string>(), { equal: () => false });

  protected readonly rows = computed(() =>
    this.items().map((item) => ({
      item,
      value: this.stat() ? sortedValue(item, this.stat()) : '',
      owned: this.owned()(item),
      // the stats tell apart the items of the same name (a TMR and the grades of a recipe); the bonus is in the detail
      stats: itemStats(item['baseVersion'] ?? item)
        .map((stat) => stat.text)
        .join(''),
      bonusFor: ((item['exclusiveBonuses'] ?? []) as ExclusiveBonus[])
        .flatMap(({ units, bonus }) =>
          units.length
            ? exclusiveUnitNames(units, this.units())
            : [bonus['exclusiveSex'], ...(bonus['exclusiveRoles'] ?? [])].filter(Boolean).map(
                (name) => iconInfo(`restriction-${name}`)?.title ?? name,
              ),
        )
        .join(', '),
    })),
  );
  protected readonly statName = computed(() => this.stat().toUpperCase());
}
