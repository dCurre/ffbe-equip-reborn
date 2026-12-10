import { Component, computed, input, output, signal } from '@angular/core';
import { EX_ABILITY_SLOT } from '../../../../core/builder/slots';
import { weaponList } from '../../../../core/constants/item-types';
import { ItemLine } from '../../../game/components/item-line/item-line';
import { Alert } from '../../../shared/components/alert/alert';
import { Button } from '../../../shared/components/button/button';
import { DropdownMenu, MenuItem } from '../../../shared/components/dropdown-menu/dropdown-menu';
import { Icon } from '../../../shared/components/icon/icon';
import { ProgressBar } from '../../../shared/components/progress-bar/progress-bar';
import { Item } from '../../../game/helpers/item';
import { ItemSummary } from '../../../game/components/item-summary/item-summary';
import { enemy } from '../shared/build-inputs';
import type { BuildSharing } from '../shared/build-sharing';
import type { GameData } from '../shared/game-data';
import type { ItemActions } from '../shared/item-actions';
import type { OptimizerRunner } from '../shared/optimizer-runner';
import { BuildResultStats } from '../build-result-stats/build-result-stats';
import { resultStats } from '../shared/result-stats';
import { StatePanel } from '../shared/state-panel';
import { STRINGS } from '../../../strings/en';
import { KO_FI_URL } from '../../../layout/site-footer/site-footer';

/** The slots of a build, in the order shown (the EX ability slot after the materia). */
const SLOTS = [
  { index: 0, name: STRINGS.slots.rightHand, icon: 'slot-hand' },
  { index: 1, name: STRINGS.slots.leftHand, icon: 'slot-hand', mirror: true },
  { index: 2, name: STRINGS.slots.head, icon: 'slot-head' },
  { index: 3, name: STRINGS.slots.body, icon: 'slot-body' },
  { index: 4, name: STRINGS.slots.accessory, icon: 'slot-accessory' },
  { index: 5, name: STRINGS.slots.accessory, icon: 'slot-accessory' },
  { index: 6, name: STRINGS.slots.materia, icon: 'slot-materia' },
  { index: 7, name: STRINGS.slots.materia, icon: 'slot-materia' },
  { index: 8, name: STRINGS.slots.materia, icon: 'slot-materia' },
  { index: 9, name: STRINGS.slots.materia, icon: 'slot-materia' },
  { index: EX_ABILITY_SLOT, name: STRINGS.slots.exAbility, icon: 'equipment-exAbility' },
  { index: 10, name: STRINGS.slots.visionCard, icon: 'slot-visionCard' },
  { index: 11, name: STRINGS.slots.esper, icon: 'slot-esper' },
];

/** The build button, the items of the build and its totals. */
@Component({
  selector: 'app-build-result',
  imports: [Alert, Button, DropdownMenu, Icon, ItemLine, ItemSummary, ProgressBar, BuildResultStats],
  templateUrl: './build-result.html',
  styleUrl: './build-result.css',
})
export class BuildResult extends StatePanel {
  protected readonly t = STRINGS.buildResult;
  protected readonly koFiUrl = KO_FI_URL;
  readonly items = input.required<ItemActions>();
  readonly sharing = input.required<BuildSharing>();
  /** The sharing of every tab: the "all units" link and text. */
  readonly allSharing = input<BuildSharing[]>([]);
  readonly runner = input.required<OptimizerRunner>();
  readonly game = input.required<GameData>();
  readonly ready = input.required<boolean>();
  readonly build = output<void>();
  readonly workers = output<string>();
  readonly help = output<void>();

  protected readonly slots = SLOTS;
  protected readonly exAbilitySlot = EX_ABILITY_SLOT;

  /** The best build found: the lines of the slots, the totals of the stats and the value of the goal. */
  protected readonly result = computed(() => {
    this.s.tick();
    const build = this.s.build();
    if (!build.unit || !build.build?.length) return null;
    const variation = this.s.goalVariation() as 'min' | 'avg' | 'max';
    return resultStats(build, enemy(this.s), variation);
  });
  protected readonly lines = computed(() => {
    this.s.tick();
    const build = this.s.build();
    // only NV+ units have the EX ability slot
    const slots = build.unit?.nvPlus ? SLOTS : SLOTS.filter((slot) => slot.index !== EX_ABILITY_SLOT);
    return slots.map((slot) => {
      let item = build.build?.[slot.index] ?? build.fixedItems?.[slot.index] ?? null;
      if (item?.type === 'unavailable') item = null;
      return {
        slot,
        item: item as Item | null,
        pinned: !!build.fixedItems?.[slot.index],
        weapon: !!item && weaponList.includes(item.type!),
        hint: this.items().farmHint(slot.index, item),
      };
    });
  });
  protected readonly shareItems = computed<MenuItem[]>(() => {
    const all = this.allSharing();
    const items: MenuItem[] = [
      { label: STRINGS.buildResult.linkThisUnitOnly, run: () => this.sharing().openShare() },
      { label: STRINGS.buildResult.textThisUnitOnly, run: () => this.sharing().openText() },
      { label: STRINGS.buildResult.imageThisUnitOnly, run: () => this.sharing().openImage() },
    ];
    if (all.length > 1) {
      items.push(
        { label: STRINGS.buildResult.linkAllUnits, run: () => this.sharing().openShare(all) },
        { label: STRINGS.buildResult.textAllUnits, run: () => this.sharing().openText(all) },
        { label: STRINGS.buildResult.imageAllUnits, run: () => this.sharing().openImage(all) },
      );
    }
    return items;
  });
  protected readonly clearItems = computed<MenuItem[]>(() => [
    { label: STRINGS.buildResult.clearNotPinnedItems, run: () => this.items().clearItems(true) },
    { label: STRINGS.buildResult.clearAllItemsFor, run: () => this.items().clearItems(false) },
  ]);

  /** The concise lines show the picture and the name of the items, the detailed ones all their effects. */
  protected readonly concise = signal(true);

  /** Enter/Space on the row itself opens the slot; keys pressed on a link or button inside it keep their own job. */
  protected slotKey(event: Event, index: number): void {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    this.items().openSlot(index);
  }
}
