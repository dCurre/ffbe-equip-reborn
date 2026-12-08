import { Component, computed, input, signal } from '@angular/core';
import { Item } from '../../helpers/item';
import { esperIcon } from '../../helpers/esper-icon';
import { Icon } from '../../../shared/components/icon/icon';
import { STRINGS } from '../../../strings/en';

/** The picture of an item (its icon, or the sprite of its type) with the "EX ability" / "not stackable" / "two handed" marks. */
@Component({
  imports: [Icon],
  selector: 'app-item-picture',
  host: { class: 'td type' },
  templateUrl: './item-picture.html',
  styleUrl: './item-picture.css',
})
export class ItemPicture {
  protected readonly t = STRINGS.itemPicture;
  readonly item = input.required<Item>();

  // every EX ability is not stackable too: its own mark says more
  protected readonly notStackable = computed(
    () => !this.item().exAbility && !!this.item().special?.includes('notStackable'),
  );
  protected readonly twoHanded = computed(() => !!this.item().special?.includes('twoHanded'));
  /** an icon file that does not load (missing from the site): the picture of the type instead */
  protected readonly brokenIcon = signal<string | null>(null);
  /** an Esper of the Builder without a rarity is at its maximum */
  protected readonly icon = computed(() => esperIcon(this.item().name, this.item().rarity ?? 3));
}
