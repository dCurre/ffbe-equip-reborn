import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { ExclusiveBonus, exclusiveUnitNames, Item } from '../../../game/helpers/item';
import { ItemEnchantments, ItemUnits } from '../../../game/models/item-context.model';
import { sortedValue } from '../../../game/components/item-line/item-line';
import { ItemAccess } from '../../../game/components/item-access/item-access';
import { ItemName } from '../../../game/components/item-name/item-name';
import { ItemPicture } from '../../../game/components/item-picture/item-picture';
import { ItemSpecial } from '../../../game/components/item-special/item-special';
import { LegacyNote } from '../../../game/components/legacy/legacy';
import { Legacy } from '../../../shared/services/legacy';
import { itemStats } from '../../../game/helpers/item-stats';
import { Button } from '../../../shared/components/button/button';
import { ChoiceGroup } from '../../../shared/components/choice-group/choice-group';
import { Icon } from '../../../shared/components/icon/icon';
import { STRINGS } from '../../../strings/en';

/** the names shown of a long unit list before "and N more" (one more name is shown, not hidden) */
const SHOWN_NAMES = 5;

/** The item picked in the list: its picture, name and stats, the value of the stat asked, its effects and where it comes from. */
@Component({
  selector: 'app-item-detail',
  imports: [Button, ChoiceGroup, Icon, ItemAccess, ItemName, ItemPicture, ItemSpecial, LegacyNote],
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
  private readonly legacy = inject(Legacy);
  /** the item as it was before the rework: off again for another item */
  protected readonly old = linkedSignal<Item, boolean>({ source: this.item, computation: () => false });
  private readonly oldValues = computed(() => this.legacy.item(this.shown()['id']));
  /** what is not a field of the item: the skills it gives that were reworked */
  protected readonly oldLines = computed(() => {
    const item = this.shown();
    const given = [...(item['skills'] ?? []), ...(item['autoCastedSkills'] ?? [])] as { id: string; name: string }[];
    return [
      ...(this.oldValues()?.lines ?? []),
      ...given.flatMap(({ id, name }) => {
        const lines = this.legacy.skill(id);
        return lines.length ? [`${name}: ${lines.join('; ')}`] : [];
      }),
    ];
  });
  protected readonly versions = computed(() =>
    this.oldValues() || this.oldLines().length
      ? [
          { value: 'old', label: STRINGS.legacy.label, tooltip: STRINGS.legacy.hint },
          { value: 'current', label: STRINGS.legacy.current },
        ]
      : [],
  );
  protected readonly viewed = computed<Item>(() =>
    this.old() ? ({ ...this.shown(), ...this.oldValues() } as Item) : this.shown(),
  );

  /** the bonuses whose whole unit list is open (a long one shows its first names) */
  protected readonly opened = linkedSignal<Item, ReadonlySet<number>>({
    source: this.item,
    computation: () => new Set(),
  });
  protected readonly bonuses = computed(() =>
    ((this.item()['exclusiveBonuses'] ?? []) as ExclusiveBonus[]).map(({ units, bonus }, index) => {
      const names = exclusiveUnitNames(units, this.units());
      const open = this.opened().has(index) || names.length <= SHOWN_NAMES + 1;
      return {
        bonus,
        who: (open ? names : names.slice(0, SHOWN_NAMES)).join(', '),
        more: names.length > SHOWN_NAMES + 1 ? names.length - SHOWN_NAMES : 0,
        open,
        stats: itemStats(bonus).filter((stat) => stat.text),
      };
    }),
  );

  protected toggle(index: number): void {
    const opened = new Set(this.opened());
    if (!opened.delete(index)) opened.add(index);
    this.opened.set(opened);
  }
  protected readonly value = computed(() => sortedValue(this.item(), this.stat()));
  protected readonly statName = computed(() => this.stat().toUpperCase());
}
