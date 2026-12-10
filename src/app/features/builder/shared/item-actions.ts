import {
  ESPER_SLOT,
  EX_ABILITY_SLOT,
  ITEM_AND_VISION_CARD_SLOTS,
  ITEM_SLOTS,
  MATERIA_SLOTS,
  VISION_CARD_SLOT,
} from '../../../../core/builder/slots';
import { computed, signal } from '@angular/core';
import { baseStats } from '../../../../core/constants/base-lists';
import { bodyList, headList, shieldList, typeList, weaponList } from '../../../../core/constants/item-types';
import type { BuildItem, Slot } from '../../../../core/builder/build-types';
import type { UnitBuild } from '../../../../core/builder/unit-build';
import type { DataStorage } from '../../../../core/builder/data-storage';
import { findBestItemVersion, getEsperItem } from '../../../../core/builder/item-conditions';
import { addToStat, applyEnhancements } from '../../../../core/builder/item-combination';
import { isStackable, isTwoHanded } from '../../../../core/builder/item-values';
import { jsonCopy } from '../../../../core/json-copy';
import type { Item } from '../../../game/helpers/item';
import type { Inventory } from '../../../shared/services/inventory';
import type { Toast } from '../../../shared/services/toast';
import type { BuilderState } from './builder-state';
import type { GameData } from './game-data';
import { readItemOptions } from './build-inputs';
import type { ItemPicker, PickerBehavior, PickerContext } from '../item-picker/item-picker';
import { STRINGS } from '../../../strings/en';

/** What the user does with the items of the build: choose, pin, remove, exclude, include, enhance. */
export class ItemActions {
  // --- Choosing items ---

  readonly pickerBehavior = signal<PickerBehavior>('equip');
  readonly pickerTypes = signal<readonly string[]>([]);
  /** the slot the item picker chooses for (-1: none, or the first free one) */
  readonly pickerSlot = signal(-1);

  readonly pickerContext = computed<PickerContext>(() => {
    this.s.tick();
    return {
      items: this.s.source() === 'global' ? this.game.globalData : this.game.data,
      espers: this.game.espersFor(this.s.source()),
      build: this.s.build(),
      units: this.s.units(),
      enchantments: this.game.enchantments,
      owned: (item) => {
        if (this.inventory.status() !== 'loaded') return null;
        if (item.type === 'esper') {
          const ids = this.game.ownedEsperIds;
          return ids ? { total: ids.has(item.id) ? 1 : 0, available: ids.has(item.id) ? 1 : 0 } : null;
        }
        if (!item.id) return { total: 0, available: 0 };
        // a card without its level (`<card>`) is what is owned at any level
        if (item.type === 'visionCard' && !item.id.includes('-')) return this.dataStorage.getOwnedCardNumber(item.id);
        const { total, available } = this.dataStorage.getOwnedNumber(item);
        return { total, available };
      },
      ownedEnhancements: (itemId) =>
        this.inventory.status() === 'loaded' ? (this.inventory.items().enchantments?.[itemId] ?? []) : [],
    };
  });

  constructor(
    private readonly s: BuilderState,
    private readonly game: GameData,
    private readonly dataStorage: DataStorage,
    private readonly toast: Toast,
    private readonly inventory: Inventory,
    private readonly picker: () => ItemPicker | undefined,
  ) {}

  /** The window that chooses the item of a slot. */
  openSlot(slot: number): void {
    const build = this.s.build();
    if (!build.unit) return;
    // the item of the slot is the one being replaced: it does not count (it may be what gives the dual wield)
    const types = build.prepareEquipable(slot)[slot];
    build.prepareEquipable(); // back to what the build allows as it is
    if (!types.length) {
      this.toast.show(STRINGS.itemActions.nothingCanBeAdded, 'warn');
      return;
    }
    this.openPicker('equip', types, slot);
  }

  /** The window of the enhancements of the weapon of a slot (pinning it with them). */
  enhanceSlot(slot: number): void {
    const build = this.s.build();
    const item = build.fixedItems[slot] ?? build.build[slot];
    if (!item) return;
    this.pickerSlot.set(slot);
    this.openEnhancements(item as Item);
  }

  /** Why an item of an owned-items build is worth a look: a TMR to farm, an STMR to get or a trial reward (the old marker). */
  farmHint(slot: number, item: Slot): string | null {
    const build = this.s.build();
    if (!item || item.placeHolder || !ITEM_SLOTS.includes(slot) || !this.dataStorage.onlyUseOwnedItems) return null;
    let used = (this.dataStorage.alreadyUsedItems?.[item.id!] as number | undefined) ?? 0;
    for (let i = 0; i < slot; i++) {
      const other = build.build[i];
      if (other && !build.fixedItems[i] && other.id && other.id === item.id) used++;
    }
    const owned = this.dataStorage.getOwnedNumber(item);
    if (owned.totalOwnedNumber > used || owned.total <= used) return null;
    const units = this.s.units();
    if (item.tmrUnit) return STRINGS.itemActions.tmrToFarm(units[item.tmrUnit]?.name);
    if (item.stmrUnit) return STRINGS.itemActions.stmrToAcquire(units[item.stmrUnit]?.name);
    if (item.access?.includes('trial')) return STRINGS.itemActions.trialReward;
    return null;
  }

  /** The window that chooses the items to exclude from the builds, or to always allow. */
  openList(kind: 'exclude' | 'include'): void {
    const build = this.s.build();
    if (!build.unit) {
      this.toast.show(STRINGS.itemActions.pleaseSelectAUnit, 'warn');
      return;
    }
    build.prepareEquipable();
    const types = kind === 'include' ? typeList : [...new Set(ITEM_SLOTS.flatMap((slot) => build.equipable[slot]))];
    this.openPicker(kind, types, -1);
  }

  private openPicker(behavior: PickerBehavior, types: readonly string[], slot: number): void {
    this.pickerBehavior.set(behavior);
    this.pickerTypes.set(types);
    this.pickerSlot.set(slot);
    readItemOptions(this.s, this.dataStorage, this.inventory);
    this.dataStorage.calculateAlreadyUsedItems([this.s.build()], 0);
    this.picker()?.show();
  }

  onPicked(event: { item: Item; enhancements?: unknown }): void {
    const build = this.s.build();
    const { item, enhancements } = event;
    let resolved: BuildItem = item;
    if (item.type !== 'esper') {
      const base = this.dataStorage.allItemVersions[item.id]?.[0] ?? item['originalItem'] ?? item;
      resolved = findBestItemVersion(
        build.build,
        base,
        this.dataStorage.itemWithVariation,
        build.unit!,
        this.game.enchantments,
      );
      if (Array.isArray(enhancements) && enhancements.length) {
        resolved = applyEnhancements(
          resolved,
          enhancements.map((e) => (e === 'rare' ? 'rares' : e)),
          this.game.enchantments,
        );
      }
    }
    this.fixItem(resolved, this.pickerSlot());
  }

  /** Which slot an item goes to, among the free ones (the old `getFixedItemItemSlot`); -1: none. */
  private freeSlotFor(item: BuildItem, equipable: string[][], fixed: Slot[]): number {
    const type = item.type!;
    if (weaponList.includes(type)) {
      if (fixed[0] && fixed[1]) return -1;
      if (!fixed[0]) return 0;
      return !this.s.forceDoubleHand() && equipable[1].includes(type) ? 1 : -1;
    }
    if (shieldList.includes(type)) return fixed[1] ? -1 : 1;
    if (headList.includes(type)) return fixed[2] ? -1 : 2;
    if (bodyList.includes(type)) return fixed[3] ? -1 : 3;
    if (type === 'accessory') return fixed[4] && fixed[5] ? -1 : fixed[4] ? 5 : 4;
    if (type === 'materia' && item.exAbility) {
      return equipable[EX_ABILITY_SLOT]?.length && !fixed[EX_ABILITY_SLOT] ? EX_ABILITY_SLOT : -1;
    }
    if (type === 'materia') return MATERIA_SLOTS.find((i) => !fixed[i]) ?? -1;
    if (type === 'visionCard') return VISION_CARD_SLOT;
    if (type === 'esper') return ESPER_SLOT;
    return -1;
  }

  /** Puts an item in a slot of the build and pins it (the old `fixItem`). */
  fixItem(item: BuildItem, slotParam = -1, pin = true): void {
    const build = this.s.build();
    build.prepareEquipable();
    let slot = slotParam;
    if (slot === -1) slot = this.freeSlotFor(item, build.equipable, build.fixedItems);
    if (slot === -1) {
      const partial = build.getPartialDualWield();
      if (
        weaponList.includes(item.type!) &&
        build.fixedItems[0] &&
        !build.fixedItems[1] &&
        partial?.includes(item.type!)
      ) {
        slot = 1;
      } else {
        this.toast.show(STRINGS.itemActions.noMoreSlotAvailable, 'warn');
        return;
      }
    }
    if (isTwoHanded(item) && build.build[1 - slot]) {
      this.toast.show(STRINGS.itemActions.tryingToEquipA, 'error');
      return;
    }
    if (!isStackable(item) && MATERIA_SLOTS.some((i) => i !== slot && build.build[i]?.id === item.id)) {
      this.toast.show(STRINGS.itemActions.thisMateriaIsNot, 'error');
      return;
    }
    if (build.build[slot] && build.build[slot]!.id !== item.id) this.removeItemAt(slot);
    build.fixItem(pin ? item : null, slot);
    build.setItem(item, slot);
    if (ITEM_AND_VISION_CARD_SLOTS.includes(slot)) {
      // the other items take their best version with the new one
      for (const index of ITEM_AND_VISION_CARD_SLOTS) {
        const other = build.build[index];
        if (index === slot || !other || other.placeHolder) continue;
        const best = findBestItemVersion(
          build.build,
          other,
          this.dataStorage.itemWithVariation,
          build.unit!,
          this.game.enchantments,
        );
        if (build.fixedItems[index]) build.fixedItems[index] = best;
        build.build[index] = best;
      }
    }
    adaptEsperMastery(this.s.build());
    this.s.recalculateApplicableSkills();
    this.picker()?.open.set(false);
    this.enhancingOpen.set(false);
    this.s.refresh();
  }

  /** Removes the item of a slot, and the items that were allowed only by it (the old `removeItemAt`). */
  removeItem(slot: number): void {
    this.removeItemAt(slot);
    this.s.refresh();
  }

  private removeItemAt(slot: number): void {
    const build = this.s.build();
    build.fixedItems[slot] = null;
    build.build[slot] = null;
    build.prepareEquipable();
    for (const index of ITEM_AND_VISION_CARD_SLOTS) {
      const item = build.build[index];
      if (!item || item.placeHolder) continue;
      if (!build.equipable[index].includes(item.type!)) {
        this.removeItemAt(index);
      } else {
        build.build[index] = findBestItemVersion(
          build.build,
          item,
          this.dataStorage.itemWithVariation,
          build.unit!,
          this.game.enchantments,
        );
        if (build.fixedItems[index]) build.fixedItems[index] = build.build[index];
      }
    }
    adaptEsperMastery(this.s.build());
    this.s.recalculateApplicableSkills();
  }

  /** Empties the build: all the items, or only the ones that are not pinned. */
  clearItems(keepPinned: boolean): void {
    const build = this.s.build();
    for (let slot = 0; slot < build.build.length; slot++) {
      if (!keepPinned || build.fixedItems[slot] == null) this.removeItemAt(slot);
    }
    this.s.refresh();
  }

  toggleExclude(id: string): void {
    const build = this.s.build();
    if (this.s.excluded().includes(id)) {
      this.s.excluded.update((list) => list.filter((i) => i !== id));
      return;
    }
    for (const index of ITEM_AND_VISION_CARD_SLOTS) {
      if (build.build[index]?.id === id && build.fixedItems[index] == null) this.removeItemAt(index);
    }
    this.s.excluded.update((list) => [...list, id]);
    this.s.refresh();
  }

  toggleInclude(id: string): void {
    this.s.included.update((list) => (list.includes(id) ? list.filter((i) => i !== id) : [...list, id]));
  }

  pinItem(slot: number): void {
    const build = this.s.build();
    const item = build.build[slot];
    if (!item) return;
    build.fixItem(findBestItemVersion(build.build, item, this.dataStorage.itemWithVariation, build.unit!), slot);
    this.s.refresh();
  }

  unpinItem(slot: number): void {
    this.s.build().fixItem(null, slot);
    this.s.refresh();
  }

  // --- The enhancements of an item to pin ---

  readonly enhancingItem = signal<Item | null>(null);
  readonly enhancingOpen = signal(false);
  readonly enhancementValues = signal<(string | number)[]>([]);

  openEnhancements(item: Item): void {
    this.enhancingDefault.set(false);
    this.enhancingItem.set(item);
    this.enhancementValues.set([...((item['enhancements'] as (string | number)[] | undefined) ?? [])]);
    this.enhancingOpen.set(true);
  }

  /** The enhancements the TMR and STMR weapons get in the builds (the old "Weapon enhancement: Set default"). */
  readonly defaultEnhancements = signal<(string | number)[]>([]);
  readonly enhancingDefault = signal(false);

  openDefaultEnhancements(): void {
    this.enhancingItem.set(null);
    this.enhancingDefault.set(true);
    this.enhancementValues.set([...this.defaultEnhancements()]);
    this.enhancingOpen.set(true);
  }

  toggleEnhancement(value: string | number): void {
    const values = this.enhancementValues();
    if (values.includes(value)) {
      this.enhancementValues.set(values.filter((v) => v !== value));
    } else if (values.length >= 3) {
      this.toast.show(STRINGS.itemActions.noMoreThan3, 'warn');
    } else {
      this.enhancementValues.set([...values, value]);
    }
  }

  pinEnhanced(): void {
    if (this.enhancingDefault()) {
      this.defaultEnhancements.set(this.enhancementValues());
      this.dataStorage.setDefaultWeaponEnhancement(this.enhancementValues());
      this.enhancingOpen.set(false);
      return;
    }
    const item = this.enhancingItem();
    if (!item) return;
    const build = this.s.build();
    const base = this.dataStorage.allItemVersions[item.id]?.[0] ?? item['originalItem'] ?? item;
    const best = findBestItemVersion(
      build.build,
      base,
      this.dataStorage.itemWithVariation,
      build.unit!,
      this.game.enchantments,
    );
    this.fixItem(applyEnhancements(best, this.enhancementValues(), this.game.enchantments), this.pickerSlot());
  }
}

/**
 * The Esper takes the bonus of the types of equipment of the build (the old `adaptEsperMasteryToBuild`). Both forms of a
 * Brave Shift share the Esper but not the items: the form shown adapts it again.
 */
export function adaptEsperMastery(build: UnitBuild): void {
  if (!build.build[ESPER_SLOT]) return;
  let esper = getEsperItem(build.build[ESPER_SLOT].originalEsper!);
  const types = new Set(build.build.map((i) => i?.type));
  if (esper.conditional?.some((c) => types.has(c.equipedCondition))) {
    esper = jsonCopy(esper);
    for (const c of esper.conditional!.filter((c) => types.has(c.equipedCondition))) {
      for (const stat of baseStats) if (c[`${stat}%`]) addToStat(esper, `${stat}%`, c[`${stat}%`]!);
    }
  }
  build.build[ESPER_SLOT] = esper;
}
