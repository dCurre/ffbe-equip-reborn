import { Component, input, output } from '@angular/core';
import { weaponList } from '../../../../core/constants/item-types';
import { ItemAccess } from '../../../game/components/item-access/item-access';
import { ItemName } from '../../../game/components/item-name/item-name';
import { ItemPicture } from '../../../game/components/item-picture/item-picture';
import { ItemEntry } from '../inventory-model';
import { Button } from '../../../shared/components/button/button';
import { Icon } from '../../../shared/components/icon/icon';
import { pictureId } from '../../../shared/helpers/unit-picture';
import { STRINGS } from '../../../strings/en';

/* eslint-disable @typescript-eslint/no-explicit-any -- the enchantments of the game are open */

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
  readonly enchantments = input.required<any>();
  readonly stmrUnitName = input('');
  readonly add = output<void>();
  readonly remove = output<void>();
  readonly enhance = output<void>();
  readonly levelChange = output<1 | -1>();

  /** whether the card has one of the state classes of the page */
  protected has(state: string): boolean {
    return this.classes().split(' ').includes(state);
  }

  protected canEnhance(): boolean {
    // an enhancement belongs to a copy the user has
    return !!this.line().ownedNumber && weaponList.includes(this.line().item.type);
  }

  protected stmrImage(): string {
    const unitId = pictureId(this.line().item['stmrUnit']);
    return `img/units/unit_icon_${unitId.substring(0, unitId.length - 1)}7.png`;
  }

  protected range(count: number | undefined): number[] {
    return Array.from({ length: count ?? 0 }, (_, i) => i);
  }
}
