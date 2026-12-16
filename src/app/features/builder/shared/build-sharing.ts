import {
  ESPER_SLOT,
  ITEM_AND_VISION_CARD_SLOTS,
  linkedItemSlot,
  VISION_CARD_SLOT,
} from '../../../../core/builder/slots';
import { signal, type WritableSignal } from '@angular/core';
import type { ActivatedRoute, Router } from '@angular/router';
import { baseStats, elementList } from '../../../../core/constants/base-lists';
import { itemEnhancementLabels } from '../../../../core/constants/item-enhancement-labels';
import { typeList, weaponList } from '../../../../core/constants/item-types';
import type { DataStorage } from '../../../../core/builder/data-storage';
import type { BuildItem, ItemStats } from '../../../../core/builder/build-types';
import { findBestItemVersion } from '../../../../core/builder/item-conditions';
import { applyEnhancements } from '../../../../core/builder/item-combination';
import { getPlaceHolder } from '../../../../core/builder/item-entry';
import { calculateStatValue } from '../../../../core/builder/stat-calculation';
import { formulaToString } from '../../../../core/formula/formula-text';
import { parseFormula } from '../../../../core/formula/formula-parser';
import { formulaErrorReason } from './formula-error';
import { copyToClipboard } from '../../../shared/helpers/clipboard';
import { ShareLinkState } from '../../../shared/state/share-link-state';
import type { Inventory } from '../../../shared/services/inventory';
import type { LinkStore } from '../../../shared/services/link-store';
import type { Toast } from '../../../shared/services/toast';
import { enemy, int } from './build-inputs';
import type { BuilderState, EquipmentSource } from './builder-state';
import type { CustomGoal } from './custom-goal';
import type { GameData } from './game-data';
import { formulaByGoal } from './goal';
import type { ItemActions } from './item-actions';
import {
  ADDITIONAL_FILTERS,
  oldLinkToData,
  shortLinkToData,
  stateData,
  unitState,
  type LinkData,
  type LinkItem,
  type LinkUnit,
  type OldLink,
  type SharedData,
  type SharedUnit,
  type ShortLink,
} from './state-hash';
import type { UnitLoader } from './unit-loader';
import { STRINGS } from '../../../strings/en';

/** The link of a build, its text, and the opening of a link. */
export class BuildSharing {
  // --- Sharing ---

  readonly share = new ShareLinkState();
  readonly textOpen = signal(false);
  readonly textValue = signal('');
  readonly imageOpen = signal(false);
  readonly imageUnits = signal<SharedUnit[]>([]);

  constructor(
    private readonly s: BuilderState,
    private readonly game: GameData,
    private readonly dataStorage: DataStorage,
    private readonly toast: Toast,
    private readonly linkStore: LinkStore,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly inventory: Inventory,
    private readonly loader: UnitLoader,
    private readonly items: ItemActions,
    private readonly customGoal: CustomGoal,
  ) {}

  /** The unit of the tab as a link keeps it. */
  private unitData(): SharedUnit {
    this.s.refresh();
    const build = this.s.build();
    const state = unitState(build);
    if (this.s.lbLevel()) state.lbLevel = int(this.s.lbLevel());
    if (build.hasBraveShift()) {
      build.braveShift();
      state.braveShiftedUnit = unitState(build);
      build.braveShift();
    }
    return state;
  }

  /** The data of the link: the units (this tab, or all the tabs), the enemy and the options of this tab. */
  linkData(all: BuildSharing[]): SharedData {
    const units = all.filter((tab) => tab.s.unit()).map((tab) => tab.unitData());
    const build = this.s.build();
    const foe = enemy(this.s);
    const monster = {
      ...this.s.monsterInfo(),
      races: foe.races,
      atk: foe.atk,
      mag: foe.mag,
      elementalResist: foe.elementalResists,
      def: foe.def,
      spr: foe.spr,
      breaks: foe.breaks,
      buffs: foe.buffs,
      breakability: foe.breakability,
      imperils: foe.imperils,
      damageResists: foe.damageResists,
      attackFormula: formulaToString(this.s.monsterAttackFormula()),
    };
    const data = stateData(
      units,
      monster,
      this.s.source(),
      ADDITIONAL_FILTERS.filter((name) => this.filters[name]()),
    );
    // the leader as the position among the units: without one, the first
    const leader = all.filter((tab) => tab.s.unit()).findIndex((tab) => tab.s.leader());
    return { ...data, ...(leader > 0 && { leader }), ...(this.s.morale() && { morale: true }), ...(this.s.legacy().length && { legacy: [...this.s.legacy()] }) };
  }

  /** The item filters of the page by their name in the links. */
  private get filters(): Record<(typeof ADDITIONAL_FILTERS)[number], WritableSignal<boolean>> {
    return {
      includeEasilyObtainableItems: this.s.includeEasyItems,
      includeChocoboItems: this.s.includeChocoboItems,
      includeTMROfOwnedUnits: this.s.includeTmrOfOwnedUnits,
      includeTmrMoogles: this.s.includeTmrMoogles,
      includeFarmableStmr: this.s.includeFarmableStmr,
      includeTrialRewards: this.s.includeTrialRewards,
      exludeEvent: this.s.excludeEvent,
      excludePremium: this.s.excludePremium,
      excludeTMR5: this.s.excludeTmr5,
      excludeSTMR: this.s.excludeStmr,
    };
  }

  /** `all`: the tabs to put in the link, this one included (by default only this one). */
  async openShare(all: BuildSharing[] = [this]): Promise<void> {
    if (!this.s.unit()) return;
    try {
      const data = this.linkData(all);
      // the one who opens a shared link does not have the owner's items (the old page did the same); a saved team keeps the source
      const id = await this.linkStore.save({ ...data, itemSelector: { ...data.itemSelector, mainSelector: 'all' } });
      const url = new URL('builder', document.baseURI);
      this.share.show(`${url.href}#${id}`);
    } catch {
      this.toast.show(STRINGS.buildSharing.failedToGenerateUrl, 'error');
    }
  }

  openText(all: BuildSharing[] = [this]): void {
    if (!this.s.unit()) return;
    this.textValue.set(
      all
        .filter((tab) => tab.s.unit())
        .map((tab) => tab.buildText())
        .join('\n\n'),
    );
    this.textOpen.set(true);
  }

  openImage(all: BuildSharing[] = [this]): void {
    if (!this.s.unit()) return;
    // the picture gives a row to the EX ability slot of the NV+ units only
    const units = this.s.units();
    const withNvPlus = (unit: SharedUnit | undefined) => unit && { ...unit, nvPlus: !!units[unit.id]?.nvPlus };
    this.imageUnits.set(
      this.linkData(all).units.map((unit) => ({
        ...withNvPlus(unit)!,
        braveShiftedUnit: withNvPlus(unit.braveShiftedUnit),
      })),
    );
    this.imageOpen.set(true);
  }

  private buildText(): string {
    const build = this.s.build();
    this.s.refresh();
    const names = [
      STRINGS.slots.rightHand,
      STRINGS.slots.leftHand,
      STRINGS.slots.head,
      STRINGS.slots.body,
      STRINGS.slots.accessory + ' 1',
      STRINGS.slots.accessory + ' 2',
      STRINGS.slots.materia + ' 1',
      STRINGS.slots.materia + ' 2',
      STRINGS.slots.materia + ' 3',
      STRINGS.slots.materia + ' 4',
      STRINGS.slots.visionCard,
      STRINGS.slots.esper,
      STRINGS.slots.exAbility,
    ];
    const rarity = build.unit!.sixStarForm ? 6 : build.unit!.max_rarity;
    let text = `${build.unit!.name} ${rarity}★  \n`;
    // the order of the screen: the EX ability after the materia, the esper last
    for (const slot of [...ITEM_AND_VISION_CARD_SLOTS, ESPER_SLOT]) text += this.itemAsText(names[slot], slot);
    text += `${STRINGS.buildSharing.total}: ${baseStats.map((stat) => `${stat.toUpperCase()}:${Math.floor(calculateStatValue(build.build, stat, build).total)}`).join(', ')}`;
    return text;
  }

  private itemAsText(prefix: string, slot: number): string {
    const build = this.s.build();
    const item = build.build[slot];
    if (!item) return '';
    let coefficient = 1;
    if (item.type === 'esper') {
      for (const other of build.build) {
        const bonus = other?.esperStatsBonus;
        if (!bonus) continue;
        if (bonus.all) coefficient += bonus.all.hp / 100;
        const esper = build.build[ESPER_SLOT];
        if (esper && bonus[esper.id!]) coefficient += bonus[esper.id!].hp / 100;
      }
      coefficient = Math.min(3, coefficient);
    }
    const parts: string[] = [];
    for (const stat of baseStats) {
      if ((item as ItemStats)[stat]) parts.push(`${stat.toUpperCase()}+${Math.floor((item as ItemStats)[stat]! * coefficient)}`);
      if ((item as ItemStats)[`${stat}%`]) parts.push(`${stat.toUpperCase()}+${(item as ItemStats)[`${stat}%`]}%`);
    }
    let line = `${prefix}: ${item.name} ${parts.join(', ')}`;
    if (item.enhancements) {
      const label = (e: string | number): string =>
        typeof e === 'number'
          ? this.game.enchantments[e]?.name
          : e === 'special_1'
            ? (itemEnhancementLabels.special_1 as Record<string, string>)[item.id!]
            : ((itemEnhancementLabels as unknown as Record<string, string>)[e] ?? e);
      line += ` (IW :${item.enhancements.map(label).join(', ')})`;
    }
    return `${line}  \n`;
  }

  copyText(): void {
    void copyToClipboard(this.textValue()).then((ok) => ok && this.toast.show(STRINGS.buildSharing.copied, 'success'));
  }

  // --- Opening a link ---

  /** `nextTab` gives a new tab for each unit of the link after the first (null: no more room). */
  async loadFromFragment(nextTab: () => BuildSharing | null): Promise<void> {
    const fragment = this.route.snapshot.fragment;
    if (!fragment) return;
    try {
      let data: LinkData;
      if (this.linkStore.isLinkId(fragment)) {
        data = await this.linkStore.load<LinkData>(fragment);
      } else if (this.linkStore.isOldLinkId(fragment)) {
        this.toast.show(STRINGS.buildSharing.thisLinkWasMade, 'error');
        return;
      } else {
        const parsed: unknown = JSON.parse(atob(fragment));
        if (Array.isArray(parsed)) {
          const result = shortLinkToData(parsed as ShortLink, this.s.units());
          if (result.error || !result.data) {
            this.toast.show(STRINGS.buildSharing.wrongLinkData(result.error), 'error');
            return;
          }
          if (result.warning) this.toast.show(result.warning, 'warn');
          data = result.data;
        } else {
          data = oldLinkToData(parsed as OldLink, (goal) => formulaToString(formulaByGoal[goal]));
        }
      }
      await this.loadData(data, nextTab);
      // the link is not kept in the address: a reload starts from an empty page
      this.router.navigate([], { fragment: undefined, queryParamsHandling: 'preserve', replaceUrl: true });
    } catch (error) {
      const reason = formulaErrorReason(error);
      this.toast.show(reason ? STRINGS.buildSharing.theGoalFormulaOf(reason) : STRINGS.buildSharing.thisBuildLinkDoes, 'error');
    }
  }

  /** Opens the data of a link: its first unit in this tab, the others in the tabs `nextTab` gives. */
  async loadData(data: LinkData, nextTab: () => BuildSharing | null): Promise<void> {
    await this.loadState(data, 0);
    for (let i = 1; i < (data.units?.length ?? 0); i++) {
      const tab = nextTab();
      if (!tab) break;
      await tab.loadState(data, i);
    }
  }

  /** Fills the page with the data of a link (the old `loadStateHashAndBuild`). */
  private async loadState(data: LinkData, index: number): Promise<void> {
    const version = data.version ?? 0;
    this.s.leader.set((data.leader ?? 0) === index);
    this.s.morale.set(!!data.morale);
    this.s.legacy.set(data.legacy ?? []);
    this.game.setLegacy(await this.loader.legacyValues());
    this.dataStorage.setData(this.game.data);
    const selector = data.itemSelector;
    // the source "owned, available for expeditions" does not exist anymore: it opens as "owned"
    if (selector?.mainSelector === 'ownedAvailableForExpedition') selector.mainSelector = 'owned';
    if (selector?.mainSelector === 'owned' && this.inventory.status() !== 'loaded') {
      this.toast.show(STRINGS.buildSharing.thisBuildUsesYour, 'warn');
      return;
    }
    const monster = data.monster;
    if (monster) {
      this.s.races.set(monster.races ?? []);
      const { name, icon, offline } = monster;
      this.s.monsterInfo.set(name ? { name, icon, offline } : null);
      this.s.monster.set({
        atk: monster.atk ? String(monster.atk) : '',
        mag: monster.mag ? String(monster.mag) : '',
        def: monster.def ? String(monster.def) : '',
        spr: monster.spr ? String(monster.spr) : '',
      });
      const resists: Record<string, string> = {};
      const imperils: Record<string, string> = {};
      for (const element of elementList) {
        resists[element] = monster.elementalResist?.[element] ? String(monster.elementalResist[element]) : '';
        imperils[element] = monster.imperils?.[element] ? String(monster.imperils[element]) : '';
      }
      for (const weapon of weaponList) {
        imperils[weapon] = monster.imperils?.[weapon] ? String(monster.imperils[weapon]) : '';
      }
      const perStat = (values: Record<string, number> | undefined): Record<string, string> =>
        Object.fromEntries(
          ['atk', 'def', 'mag', 'spr'].map((stat) => [stat, values?.[stat] ? String(values[stat]) : '']),
        );
      this.s.monsterBreaks.set(perStat(monster.breaks));
      this.s.monsterBuffs.set(perStat(monster.buffs));
      this.s.monsterBreakability.set({ atk: true, def: true, mag: true, spr: true, ...monster.breakability });
      this.s.monsterResists.set(resists);
      this.s.monsterImperils.set(imperils);
      this.s.monsterDamageResists.set({
        physical: String(monster.damageResists?.physical || ''),
        magical: String(monster.damageResists?.magical || ''),
      });
    }
    if (selector) {
      this.s.source.set((selector.mainSelector ?? 'all') as EquipmentSource);
      for (const name of selector.additionalFilters ?? []) {
        (this.filters as Partial<Record<string, WritableSignal<boolean>>>)[name]?.set(true);
      }
    }
    const unit = data.units?.[index];
    if (!unit) return;
    const state = unit;
    if (!String(state.id).endsWith('7')) this.s.onlyNvUnits.set(false);
    let toSelect = String(state.id);
    if (/^\d$/.test(String(state.rarity)) && this.s.units()[state.id]?.[`${Number(state.rarity)}_form`])
      toSelect += `-${state.rarity}`;
    this.loader.pendingEnhancementLevels = state.enhancementLevels;
    await this.loader.choose(toSelect, false);
    if (!this.s.build().unit) return;
    if (monster?.attackFormula) {
      const attack = parseFormula(monster.attackFormula, null);
      this.s.monsterAttackFormula.set(attack);
      this.s.build().monsterAttackFormula = attack;
    }
    // one level for both Brave Shift forms, set before their goals: they can be the LB
    this.s.lbLevel.set(state.lbLevel ? String(state.lbLevel) : '');
    this.applyUnitState(state, version);
    if (state.braveShiftedUnit) {
      this.loader.braveShift();
      this.applyUnitState(state.braveShiftedUnit, version);
      this.loader.braveShift();
      // the page has one goal for both forms: the form shown gets its own back (a BS goal never chosen reads as P_DAMAGE)
      this.customGoal.applyFormula(parseFormula(state.goal, this.s.goalUnit() ?? null));
      this.s.refresh();
    }
  }

  private applyUnitState(state: LinkUnit, version: number): void {
    const build = this.s.build();
    if (state.level) {
      build.level = state.level;
      this.s.level.set(String(state.level));
    }
    // a link without over levels (made before them) has none
    build.overLevel = state.overLevel ?? 0;
    this.s.overLevel.set(String(build.overLevel));
    if (state.exAwakening) {
      build.setExAwakeningLevel(state.exAwakening);
      this.s.exLevel.set(String(state.exAwakening));
    }
    this.s.innateElements.set(state.innateElements ?? []);
    this.s.recalculateApplicableSkills();
    (state.items ?? []).forEach((entry, index) => {
      if (!entry) return;
      // version 0: the id alone
      const linked = entry as LinkItem;
      let id = version >= 1 ? linked.id : (entry as string);
      const slot = version >= 1 ? linked.slot : -1;
      if (slot === VISION_CARD_SLOT && linked.level) id = `${id}-${linked.level}`;
      const enhancements = state.itemEnchantments?.[index] ?? undefined;
      const item = this.itemFromKey(id, enhancements);
      if (!item) return;
      const target = linkedItemSlot(item, slot, build.equipable, build.fixedItems);
      // -1 from a slot: an EX ability of an old link with no free EX ability slot, dropped
      if (target === -1 && slot !== -1) return;
      this.items.fixItem(item, target, version >= 2 ? linked.pinned : true);
    });
    if (state.esperId) {
      const pinned = version >= 2 ? state.esperPinned : true;
      const esper = state.esper ? this.game.esperItem(state.esper) : this.game.espers.find((e) => e.id === state.esperId);
      if (esper) this.items.fixItem(esper, ESPER_SLOT, pinned);
    }
    // after the items: the goal can be the ability of one of them
    this.customGoal.applyFormula(parseFormula(state.goal, this.s.goalUnit() ?? null));
    const pots: Record<string, string> = { ...this.s.pots() };
    const buffs: Record<string, string> = { ...this.s.buffs() };
    for (const stat of baseStats) {
      if (state.pots?.[stat] !== undefined) pots[stat] = String(state.pots[stat]);
      if (state.buffs?.[stat] !== undefined) buffs[stat] = state.buffs[stat] ? String(state.buffs[stat]) : '';
    }
    this.s.pots.set(pots);
    this.s.buffs.set(buffs);
    if (state.buffs) {
      if (state.buffs.lbFillRate) this.s.lbFillRate.set(String(state.buffs.lbFillRate));
      this.s.killerBuffs.set(
        Object.fromEntries(
          (state.buffs.killers ?? []).map((k) => [
            k.name,
            { physical: String(k.physical ?? ''), magical: String(k.magical ?? '') },
          ]),
        ),
      );
      this.s.elementBuffs.set(
        Object.fromEntries(Object.entries(state.buffs.elements ?? {}).map(([e, v]) => [e, String(v)])),
      );
    }
    if (state.lbShardsPerTurn) this.s.lbShards.set(String(state.lbShardsPerTurn));
    const mitigation = state.buffs?.mitigation || state.mitigation;
    if (mitigation)
      this.s.mitigations.set({
        physical: String(mitigation.physical || ''),
        magical: String(mitigation.magical || ''),
        global: String(mitigation.global || ''),
      });
    const drawAttacks = state.buffs?.drawAttacks || state.drawAttacks;
    if (drawAttacks) this.s.drawAttacks.set(String(drawAttacks));
    const lbDamage = state.buffs?.lbDamage || state.lbDamage;
    if (lbDamage) this.s.lbDamage.set(String(lbDamage));
    if (state.stack) this.s.stack.set(String(state.stack));
    this.s.refresh();
  }

  /** An item from its id (the old `fixItem` with a key): a placeholder, an Esper, or the best version of an item. */
  private itemFromKey(key: string, enhancements?: (string | number)[]): BuildItem | null {
    const build = this.s.build();
    if (typeList.includes(key)) return getPlaceHolder(key);
    if (key === 'unavailable') return { name: STRINGS.slots.unavailable, type: 'unavailable', placeHolder: true };
    const esper = this.game.espers.find((e) => e.id === key);
    if (esper) return esper;
    const base = this.dataStorage.allItemVersions[key]?.[0];
    if (!base) return null;
    const item = findBestItemVersion(
      build.build,
      base,
      this.dataStorage.itemWithVariation,
      build.unit!,
      this.game.enchantments,
    );
    return enhancements?.length
      ? applyEnhancements(
          item,
          enhancements.map((e) => (e === 'rare' ? 'rares' : e)),
          this.game.enchantments,
        )
      : item;
  }
}
