import { ESPER_SLOT, EX_ABILITY_SLOT, MATERIA_SLOTS, VISION_CARD_SLOT } from './slots.js';
import type {
  BaseValues,
  BuildItem,
  BuildValue,
  CoreUnit,
  Formula,
  Slot,
  StatInput,
  StatValues,
} from './build-types.js';
import { addInvolvedStats } from './involved-stats.js';
import { hasDualWield } from './item-values.js';
import { isDualWieldItem, UnitForm } from './unit-form.js';
import { baseStats, type BaseStat } from '../constants/base-lists.js';
import { bodyList, headList, shieldList, weaponList } from '../constants/item-types.js';
import { statGrowth } from '../constants/unit-growth.js';
import { maxLevelByRarity } from '../constants/unit-restrictions.js';

/** The share (%) of the growth from the minimum to the maximum stats at each level from 101 to 120. */
const statProgression = [71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 82, 84, 86, 88, 90, 92, 94, 96, 98, 100];

/**
 * The unit being built. Its state is in a `UnitForm`: the properties here are the ones of the form shown now, so a
 * Brave Shift swaps the form under the same object. The two forms share the esper and vision card slots and the pots.
 */
export class UnitBuild {
  form: UnitForm;
  exAwakeningLevel = -1;
  /** the boost (%) to the base stats of the leader skill of the team (see `leaderBoost`) */
  leaderBoost: Record<string, number> = {};
  private otherForm: UnitForm | null = null;
  private attackFormula: Formula | null = null;

  constructor(unit: CoreUnit | null = null, fixedItems?: Slot[], baseValues: BaseValues = {}) {
    this.form = new UnitForm(unit, fixedItems, baseValues);
  }

  // ----- forms -----

  braveShift(): void {
    const shown = this.form;
    this.form = this.otherForm!;
    this.otherForm = shown;
  }

  setBraveShift(form: UnitForm | null): void {
    this.otherForm = form;
  }

  getBraveshift(): UnitForm | null {
    return this.otherForm;
  }

  hasBraveShift(): boolean {
    return this.otherForm !== null;
  }

  // ----- unit and stats -----

  get unit(): CoreUnit | null {
    return this.form.unit;
  }

  setUnit(unit: CoreUnit | null): void {
    this.form.setUnit(unit);
  }

  get level(): number {
    return this.form.level;
  }

  set level(level: number) {
    this.form.level = level;
    this.updateStats();
  }

  setExAwakeningLevel(level: number): void {
    this.exAwakeningLevel = level;
    this.updateStats();
  }

  get overLevel(): number {
    return this.form.overLevel;
  }

  set overLevel(overLevel: number) {
    this.form.overLevel = overLevel;
    this.updateStats();
  }

  /** The stats of the unit at its level, over level and EX awakening level. */
  updateStats(): void {
    const unit = this.unit;
    if (!unit) return;
    // an NV+ unit is shown awakened: its own minimum and maximum stats and its own growth (130 levels)
    const plus = unit.nvPlus ? unit.stats.plus : undefined;
    const { minStats, maxStats } = plus ?? unit.stats;
    const stats: StatValues = { ...maxStats };
    const top = plus ? 130 : maxLevelByRarity[unit.max_rarity];
    if (plus && this.level) {
      const share = statGrowth['130/7'][Math.min(this.level, 130) - 1];
      for (const stat of baseStats) stats[stat] = minStats![stat] + Math.floor(((maxStats[stat] - minStats![stat]) * share) / 100);
    } else if (minStats && Number(unit.max_rarity) <= 6 && this.level && this.level < top) {
      // up to 6★: the curve of the game between the minimum (level 1) and the maximum stats
      const curve = statGrowth[`${top}/${unit.stats_pattern ?? 1}`] ?? statGrowth[`${top}/1`];
      for (const stat of baseStats)
        stats[stat] = minStats![stat] + Math.floor(((maxStats[stat] - minStats![stat]) * curve[this.level - 1]) / 100);
    } else if (this.level > 100) {
      const progression = statProgression[Math.min(this.level, 120) - 101];
      for (const stat of baseStats) {
        const grown = minStats![stat] + Math.floor(((maxStats[stat] - minStats![stat]) * progression) / 100);
        // 1% of the maximum for each level under 120
        stats[stat] = grown + Math.floor(maxStats[stat] * 0.01 * (Math.min(this.level, 120) - 120));
      }
    }
    // each level over the maximum one: 1% of the maximum stats (the EX awakening is not counted)
    if (this.overLevel) for (const stat of baseStats) stats[stat] += Math.floor((maxStats[stat] * this.overLevel) / 100);
    if (unit.exAwakening && this.exAwakeningLevel) {
      for (const stat of baseStats) {
        for (let i = 0; i < this.exAwakeningLevel; i++) stats[stat] += unit.exAwakening[i][stat];
      }
    }
    this.form.stats = stats;
  }

  get stats(): StatValues {
    return this.form.stats;
  }

  getStat(stat: string): number {
    return this.stats[stat];
  }

  get baseValues(): BaseValues {
    return this.form.baseValues;
  }

  set baseValues(baseValues: BaseValues) {
    this.form.baseValues = baseValues;
    if (this.otherForm) {
      for (const stat of baseStats) {
        const other: StatInput = this.otherForm.baseValues[stat]!;
        other.pots = baseValues[stat]!.pots;
        other.total = baseValues[stat]!.pots! + other.base!;
        other.buff = other.buff || 0;
      }
    }
  }

  setPot(stat: BaseStat, value: number): void {
    this.form.baseValues[stat]!.pots = value;
    if (this.otherForm) this.otherForm.baseValues[stat]!.pots = value;
  }

  get innateElements(): string[] {
    return this.form.innateElements;
  }

  set innateElements(innateElements: string[]) {
    this.form.innateElements = innateElements;
  }

  // ----- items of the build -----

  get build(): Slot[] {
    return this.form.build;
  }

  set build(build: Slot[]) {
    this.form.build = build;
    if (this.otherForm) {
      this.otherForm.build[VISION_CARD_SLOT] = build[VISION_CARD_SLOT];
      this.otherForm.build[ESPER_SLOT] = build[ESPER_SLOT];
    }
  }

  get fixedItems(): Slot[] {
    return this.form.fixedItems;
  }

  set fixedItems(fixedItems: Slot[]) {
    this.form.fixedItems = fixedItems;
    if (this.otherForm) {
      this.otherForm.fixedItems[VISION_CARD_SLOT] = fixedItems[VISION_CARD_SLOT];
      this.otherForm.fixedItems[ESPER_SLOT] = fixedItems[ESPER_SLOT];
    }
  }

  get fixedItemsIds(): string[] {
    return this.form.fixedItemsIds;
  }

  fixItem(item: Slot, slot: number): void {
    this.fixedItems[slot] = item;
    if (this.otherForm && (slot == VISION_CARD_SLOT || slot == ESPER_SLOT)) this.otherForm.fixedItems[slot] = item;
    this.setItem(item, slot);
    if (item && !this.fixedItemsIds.includes(item.id!)) this.fixedItemsIds.push(item.id!);
  }

  setItem(item: Slot, slot: number): void {
    this.build[slot] = item;
    if (this.otherForm && (slot == VISION_CARD_SLOT || slot == ESPER_SLOT)) this.otherForm.build[slot] = item;
  }

  emptyBuild(): void {
    this.form.build = this.fixedItems.slice();
    this.buildValue = 0;
    this.prepareEquipable();
  }

  get buildValue(): BuildValue {
    return this.form.buildValue;
  }

  set buildValue(buildValue: BuildValue) {
    this.form.buildValue = buildValue;
  }

  get freeSlots(): number {
    return this.form.freeSlots;
  }

  set freeSlots(freeSlots: number) {
    this.form.freeSlots = freeSlots;
  }

  // ----- what the unit can equip -----

  get equipable(): string[][] {
    return this.form.equipable;
  }

  set equipable(equipable: string[][]) {
    this.form.equipable = equipable;
  }

  get desirableItemIds(): string[] {
    return this.form.desirableItemIds;
  }

  get bannedEquipableTypes(): string[] {
    return this.form.bannedEquipableTypes;
  }

  set bannedEquipableTypes(types: string[]) {
    this.form.bannedEquipableTypes = types;
    this.prepareEquipable();
  }

  toogleEquipableType(type: string): void {
    const banned = this.bannedEquipableTypes;
    this.bannedEquipableTypes = banned.includes(type) ? banned.filter((e) => e !== type) : [...banned, type];
  }

  prepareEquipable(ignoreSlot = -1): string[][] {
    return this.form.prepareEquipable(ignoreSlot);
  }

  getCurrentUnitEquip(): string[] {
    return this.form.getCurrentUnitEquip();
  }

  hasDualWield(ignoreSlot = -1): boolean {
    return this.form.hasDualWield(ignoreSlot);
  }

  getPartialDualWield(): string[] | null {
    return this.form.getPartialDualWield();
  }

  hasDualWieldIfItemEquiped(itemId: string): boolean {
    return this.unit!.skills.some(
      (skill) => hasDualWield(skill) && skill.equipedConditions?.length === 1 && isDualWieldItem(skill, itemId),
    );
  }

  /** The slot a new item takes, next to the fixed ones: -1 when none is left for it. */
  getItemSlotFor(item: BuildItem, forceDoubleHand = false): number {
    const type = item.type!;
    const fixed = this.fixedItems;
    const firstFree = (...slots: number[]) => slots.find((slot) => !fixed[slot]) ?? -1;
    if (weaponList.includes(type)) {
      if ((fixed[0] && fixed[1]) || (forceDoubleHand && (fixed[0] || fixed[1]))) return -1;
      if (!fixed[0]) return 0;
      const offHand =
        this.equipable[1].includes(type) || hasDualWield(item) || item.partialDualWield?.includes(fixed[0].type!);
      return !forceDoubleHand && offHand ? 1 : -1;
    }
    if (shieldList.includes(type)) return firstFree(1);
    if (headList.includes(type)) return firstFree(2);
    if (bodyList.includes(type)) return firstFree(3);
    if (type === 'accessory') return firstFree(4, 5);
    if (type === 'materia') {
      if (!item.exAbility) return firstFree(...MATERIA_SLOTS);
      return this.equipable[EX_ABILITY_SLOT].length ? firstFree(EX_ABILITY_SLOT) : -1;
    }
    return type === 'esper' ? ESPER_SLOT : -1;
  }

  // ----- goal -----

  get goal(): string | null {
    return this.form.goal;
  }

  set goal(goal: string | null) {
    this.form.goal = goal;
  }

  get formula(): Formula | null {
    return this.form.formula;
  }

  set formula(formula: Formula | null) {
    this.form.formula = formula;
    this.updateInvolvedStats();
  }

  get monsterAttackFormula(): Formula | null {
    return this.attackFormula;
  }

  set monsterAttackFormula(formula: Formula | null) {
    this.attackFormula = formula;
    this.updateInvolvedStats();
  }

  /** The stats the goal depends on. */
  get involvedStats(): string[] {
    return this.form.involvedStats;
  }

  set involvedStats(stats: string[]) {
    this.form.involvedStats = stats;
  }

  private updateInvolvedStats(): void {
    this.involvedStats = [];
    if (this.formula) addInvolvedStats(this.formula, this);
  }
}
