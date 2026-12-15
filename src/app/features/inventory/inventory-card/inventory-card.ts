import { Component, input, output } from '@angular/core';
import { weaponList } from '../../../../core/constants/item-types';
import { ItemAccess } from '../../../game/components/item-access/item-access';
import { ItemName } from '../../../game/components/item-name/item-name';
import { ItemPicture } from '../../../game/components/item-picture/item-picture';
import { Enchantments, ItemEntry } from '../inventory-model';
import { Button } from '../../../shared/components/button/button';
import { Icon } from '../../../shared/components/icon/icon';
import { rarityPictureId } from '../../../shared/helpers/unit-picture';
import { STRINGS } from '../../../strings/en';

/** One item of the inventory: how many are owned, the buttons to change them, and what the tab adds (the STMR recipe). */
@Component({
  selector: 'app-inventory-card',
  imports: [Button, ItemPicture, ItemName, ItemAccess, Icon],
  templateUrl: './inventory-card.html',
  styleUrls: ['../../../shared/styles/collection-card.css', './inventory-card.css'],
})
export class InventoryCard {
  protected readonly t = STRINGS.inventoryCard;
  readonly line = input.required<ItemEntry>();
  readonly tab = input.required<string>();
  /** the state classes of the card, computed by the page (they depend on the whole inventory) */
  readonly classes = input.required<string>();
  readonly enchantments = input.required<Enchantments>();
  readonly stmrUnitName = input('');
  /** a consumable of the game: its quantity can be typed */
  readonly consumable = input(false);
  readonly add = output<void>();
  readonly remove = output<void>();
  readonly enhance = output<void>();
  readonly levelChange = output<1 | -1>();
  /** the quantity typed (a consumable) */
  readonly countChange = output<number>();

  /** whether the card has one of the state classes of the page */
  protected has(state: string): boolean {
    return this.classes().split(' ').includes(state);
  }

  protected typed(target: EventTarget | null): void {
    const value = parseInt((target as HTMLInputElement).value, 10);
    this.countChange.emit(Number.isNaN(value) ? 0 : Math.max(0, value));
  }

  protected canEnhance(): boolean {
    // an enhancement belongs to a copy the user has
    return !!this.line().ownedNumber && weaponList.includes(this.line().item.type);
  }

  protected stmrImage(): string {
    return `img/units/unit_icon_${rarityPictureId(this.line().item['stmrUnit']!, 7)}.png`;
  }

  protected range(count: number | undefined): number[] {
    return Array.from({ length: count ?? 0 }, (_, i) => i);
  }
}
