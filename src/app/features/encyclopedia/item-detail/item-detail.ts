import { Component, computed, input } from '@angular/core';
import { exclusiveUnitNames, Item } from '../../../game/helpers/item';
import { ItemEnchantments, ItemUnits } from '../../../game/models/item-context.model';
import { sortedValue } from '../../../game/components/item-line/item-line';
import { ItemAccess } from '../../../game/components/item-access/item-access';
import { ItemName } from '../../../game/components/item-name/item-name';
import { ItemPicture } from '../../../game/components/item-picture/item-picture';
import { ItemSpecial } from '../../../game/components/item-special/item-special';
import { itemStats } from '../../../game/helpers/item-stats';
import { STRINGS } from '../../../strings/en';

/** The item picked in the list: its picture, name and stats, the value of the stat asked, its effects and where it comes from. */
@Component({
  selector: 'app-item-detail',
  imports: [ItemAccess, ItemName, ItemPicture, ItemSpecial],
  templateUrl: './item-detail.html',
  styleUrls: ['../../../shared/styles/result-detail.css', './item-detail.css'],
})
export class ItemDetail {
  protected readonly t = STRINGS.itemDetail;
  readonly item = input.required<Item>();
  /** the stat the items are sorted by (none: no value shown) */
  readonly stat = input('');
  readonly units = input<ItemUnits>({});
  readonly enchantments = input<ItemEnchantments>();
  readonly accessToRemove = input<readonly string[]>([]);
  /** how many the user owns (none: not logged in) */
  readonly owned = input<number | null>(null);

  /** an item with a unit-exclusive bonus shows its plain version, then the bonus apart */
  protected readonly shown = computed<Item>(() => this.item()['baseVersion'] ?? this.item());
  protected readonly bonus = computed<Item | undefined>(() => this.item()['exclusiveBonus']);
  protected readonly bonusStats = computed(() => {
    const bonus = this.bonus();
    return bonus ? itemStats(bonus).filter((stat) => stat.text) : [];
  });
  protected readonly bonusUnits = computed(() => exclusiveUnitNames(this.item(), this.units()));
  protected readonly value = computed(() => sortedValue(this.item(), this.stat()));
  protected readonly statName = computed(() => this.stat().toUpperCase());
}
