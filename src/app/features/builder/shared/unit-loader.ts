import { EQUIPPED_SLOT_COUNT, MATERIA_SLOTS, VISION_CARD_SLOT } from '../../../../core/builder/slots';
import { baseStats } from '../../../../core/constants/base-lists';
import { is7StarOrNV, maxLevelByRarity, type Rarity } from '../../../../core/constants/unit-restrictions';
import type { UnitCopyStats } from '../../../../core/inventory-data';
import type { DataStorage } from '../../../../core/builder/data-storage';
import { UnitBuild } from '../../../../core/builder/unit-build';
import type { BuildItem } from '../../../../core/builder/build-types';
import { UnitForm } from '../../../../core/builder/unit-form';
import { jsonCopy } from '../../../../core/json-copy';
import type { StaticData } from '../../../shared/services/static-data';
import type { Toast } from '../../../shared/services/toast';
import { updateGoal } from './build-inputs';
import { adaptEsperMastery } from './item-actions';
import type { LegacyValues } from '../../../shared/services/legacy';
import { hideSkills, oldPassives, pickLegacy, removePassives, swapSkills, type PassiveSkill } from './legacy-apply';
import type { BuilderState, BuilderUnit } from './builder-state';
import type { LbTables } from './lb-level';
import { choiceFromFormula } from './goal';
import type { SkillUnit } from '../../unit-search/unit-search-model';
import { STRINGS } from '../../../strings/en';
import { UNIT_POTS } from '../../../../core/constants/stat-values';

export const MAX_POTS = 1.5;

/** The level a unit starts from, its top: of its rarity up to 6★, 120 for 7★ and NV, 130 for NV+ (always awakened). */
export const topLevel = (unit: { max_rarity: Rarity; nvPlus?: boolean }): number =>
  unit.nvPlus ? 130 : Number(unit.max_rarity) <= 6 ? maxLevelByRarity[unit.max_rarity] : 120;

/** The over level a unit starts from, its top: 10 for the 7★ and NV units (they have none under them). */
export const highestOverLevel = (unit: { max_rarity: Rarity }): number => (is7StarOrNV(unit) ? 10 : 0);

/** The EX awakening a unit starts from: its highest level (the old page always started from the top). */
export const highestEx = (build: UnitBuild): number => build.unit?.exAwakening?.length ?? 3;

/** Loads a unit into the state: its skills, a new build, the inputs of the stats and the goal. */
export class UnitLoader {
  /** The enhancement levels of a link being opened, used by the next `choose`. */
  pendingEnhancementLevels: number[] | undefined;

  constructor(
    private readonly s: BuilderState,
    private readonly staticData: StaticData,
    private readonly toast: Toast,
    private readonly dataStorage: DataStorage,
  ) {}

  /** `useOwned` false: the stats are not the user's ones (a link says its own). */
  async choose(id: string, useOwned = true): Promise<void> {
    // the same line again (an enhancement, a reload) keeps what was changed by hand
    const changed = id !== this.s.unitId();
    this.s.unitId.set(id);
    if (!id) return;
    const units = this.s.units();
    // `<unit>-<rarity>`: the unit at a lower rarity
    // `<unit>-NV`: an NV+ unit as plain NV
    const plainNv = id.endsWith('-NV');
    const form = /-(\d)$/.exec(id)?.[1];
    const skillsId = form ? id.slice(0, -2) : plainNv ? id.slice(0, -3) : id;
    let data = form ? units[skillsId]?.[`${Number(form)}_form`] : units[skillsId];
    if (!data) return;
    if (plainNv) data = { ...data, nvPlus: false };
    // the Global data gives many forms the max rarity of the whole unit: a form has the rarity it was chosen by
    else if (skillsId !== id) data = { ...data, max_rarity: id.slice(-1) as Rarity };
    // a unit the list hides (from a challenge or a link): the list shows it again, not "Custom"
    if (this.s.onlyNvUnits() && data.max_rarity !== 'NV') this.s.onlyNvUnits.set(false);
    if (this.s.onlyNvPlusUnits() && !data.nvPlus) this.s.onlyNvPlusUnits.set(false);
    try {
      await this.loadSkills(skillsId);
      this.s.lbTables.set(await this.staticData.get<LbTables>('limitBursts'));
    } catch {
      this.toast.show(STRINGS.unitLoader.errorWhileLoadingThe, 'error');
      return;
    }
    let old: LegacyValues | null;
    try {
      old = await this.legacyValues();
    } catch {
      this.toast.show(STRINGS.unitLoader.errorWhileLoadingThe, 'error');
      return;
    }
    const previous = this.s.build();
    const same = previous.unit && previous.unit.id === data.id && previous.unit.max_rarity === data.max_rarity;
    const oldValues = previous.baseValues;
    const oldLevel = previous.level;
    const oldOverLevel = previous.overLevel;
    const build = new UnitBuild();
    build.monsterAttackFormula = this.s.monsterAttackFormula();
    let unitData = data;
    if (unitData.enhancements || old) unitData = jsonCopy(unitData);
    const mine = useOwned ? this.s.ownedCopy(id) : undefined;
    if (unitData.enhancements) {
      this.initEnhancementLevels(
        unitData,
        this.pendingEnhancementLevels ??
          (changed ? this.ownedLevels(unitData, mine) : undefined) ??
          (same ? previous.unit?.enhancementLevels : undefined),
      );
      this.pendingEnhancementLevels = undefined;
    }
    this.applyLegacy(unitData, skillsId, old);
    build.setUnit(unitData);
    if (same) {
      build.baseValues = oldValues;
      build.level = oldLevel;
      build.overLevel = oldOverLevel;
    }
    let shifted = unitData.braveShift
      ? units[unitData.braveShift]
      : unitData.braveShifted
        ? units[unitData.braveShifted]
        : null;
    // a copy: the enhancements add their skills to it, and the unit of the list must not grow at each choice
    if (shifted && (shifted.enhancements || old)) shifted = jsonCopy(shifted);
    if (shifted) {
      const shift = new UnitForm();
      shift.setUnit(shifted);
      this.initEnhancementLevels(shifted, this.ownedLevels(shifted, mine));
      this.applyLegacy(shifted, unitData.braveShift ?? unitData.braveShifted!, old);
      build.setBraveShift(shift);
    } else {
      build.setBraveShift(null);
    }
    if (unitData.materiaSlots || unitData.materiaSlots === 0) {
      // the last materia slots are the closed ones
      for (const slot of MATERIA_SLOTS.slice(unitData.materiaSlots))
        build.fixItem({ name: STRINGS.slots.unavailable, type: 'unavailable', placeHolder: true }, slot);
    }
    if (!unitData.equip.includes('visionCard')) {
      if (unitData['6_form']) unitData.equip.push('visionCard');
      else build.fixItem({ name: STRINGS.slots.unavailable, type: 'unavailable', placeHolder: true }, VISION_CARD_SLOT);
    }
    this.s.build.set(build);
    // the reduction of the overcap and the forced TMR are for the 7★ and NV units
    if (!is7StarOrNV(data)) {
      this.s.tryReduceOvercap.set(false);
      this.s.forceTmrAbility.set(false); // its checkbox is hidden: left on, it would still force the TMR
    }
    this.dataStorage.setUnitBuild(build);
    if (!build.level) {
      build.level = topLevel(unitData);
      build.overLevel = highestOverLevel(unitData);
    }
    this.s.level.set(String(build.level));
    this.s.overLevel.set(String(build.overLevel));
    this.s.exLevel.set(String(build.exAwakeningLevel > -1 ? build.exAwakeningLevel : highestEx(build)));
    if (this.s.showExLevel() && !(build.exAwakeningLevel > -1)) build.setExAwakeningLevel(highestEx(build));
    this.resetStats(build, !!same);
    if (useOwned && changed) this.useOwnedStats();
    const goal = choiceFromFormula(null, null, this.s.unitWithSkills()!, {
      atk: UNIT_POTS.atk,
      mag: UNIT_POTS.mag,
    });
    this.s.customFormula.set(null);
    this.s.goalChoice.set(goal.choice);
    updateGoal(this.s);
    this.s.recalculateApplicableSkills();
    this.s.refresh();
  }

  /** The stats and enhancements of the user's copy for the unit already on the page, which keeps its items. */
  async applyOwned(): Promise<void> {
    const unit = this.s.unit();
    const levels = unit ? this.ownedLevels(unit, this.s.ownedCopy(this.s.unitId())) : undefined;
    if (levels) {
      this.pendingEnhancementLevels = levels as number[];
      await this.reload((item) => item);
    }
    this.useOwnedStats();
  }

  /**
   * The level of each enhancement of the unit as the user's copy has it; undefined without that data. The unit file
   * lists the levels of an enhancement one after the other, from the passive with its name: one not found there keeps
   * the default (undefined in the list).
   */
  private ownedLevels(unit: BuilderUnit, mine: UnitCopyStats | undefined): (number | undefined)[] | undefined {
    const passives = this.s.unitsWithSkills.get(String(unit.id))?.passives ?? [];
    if (!mine?.enhanced || !unit.enhancements) return undefined;
    const owned = new Set(Object.values(mine.enhanced));
    return unit.enhancements.map(({ name, levels }) => {
      const locked = levels[0].length === 0 ? 1 : 0; // level 0: not unlocked
      const count = levels.length - locked;
      const first = passives.findIndex(
        (p, i) => p.name === name && (count === 1 || !!passives[i + 1]?.name.endsWith('+1')),
      );
      if (first < 0) return undefined;
      const at = passives
        .slice(first, first + count)
        .reduce((top, p, i) => (owned.has(String(p.id)) ? i : top), -1);
      return at < 0 ? 0 : at + locked;
    });
  }

  /** Level, over level, EX, LB level and pots of the user's copy (both Brave Shift forms), when there is one. */
  useOwnedStats(): void {
    const build = this.s.build();
    const unit = build.unit as BuilderUnit | null;
    const mine = unit && this.s.ownedCopy(this.s.unitId());
    if (!mine) return;
    // 7★ and NV units are computed only from level 101: a lower one shows as 101
    const inRange = (of: BuilderUnit): number => {
      const top = topLevel(of);
      return Math.min(top, Math.max(top > 100 ? 101 : 1, mine.level));
    };
    build.level = inRange(unit);
    // what the file did not say stays at the default of the page
    build.overLevel = is7StarOrNV(unit) ? (mine.overLevel ?? highestOverLevel(unit)) : 0;
    const other = build.getBraveshift();
    if (other?.unit) {
      other.level = inRange(other.unit as BuilderUnit);
      other.overLevel = build.overLevel;
    }
    if (this.s.showExLevel()) build.setExAwakeningLevel(mine.ex);
    this.s.level.set(String(build.level));
    this.s.overLevel.set(String(build.overLevel));
    this.s.exLevel.set(String(build.exAwakeningLevel > -1 ? build.exAwakeningLevel : highestEx(build)));
    this.s.lbLevel.set(mine.lbLevel ? String(mine.lbLevel) : '');
    if (mine.pots) this.s.pots.set(Object.fromEntries(baseStats.map((stat, i) => [stat, String(mine.pots![i])])));
  }

  /** The old values chosen in the page, null when none is. */
  async legacyValues(): Promise<LegacyValues | null> {
    const ids = this.s.legacy();
    return ids.length ? pickLegacy(await this.staticData.get<LegacyValues>('legacyValues'), ids) : null;
  }

  /** Loads the unit again, keeping its equipment and its goal (spells of a multicast too): the data under them changed. */
  async reload(update: (item: BuildItem) => BuildItem): Promise<void> {
    if (!this.s.unit()) return;
    const updated = (items: (BuildItem | null)[]) => items.map((item) => item && update(item));
    const items = updated(this.s.build().build.slice(0, EQUIPPED_SLOT_COUNT));
    const pinned = updated(this.s.build().fixedItems);
    const goal = this.s.goalChoice();
    const casts = this.s.multicastSelection();
    const custom = this.s.customFormula();
    await this.choose(this.s.unitId());
    this.s.build().fixedItems = pinned;
    this.s.build().build = items;
    this.s.goalChoice.set(goal);
    this.s.multicastSelection.set(casts);
    this.s.customFormula.set(custom);
    // the goal and the casts can be skills the unit no longer has
    updateGoal(this.s);
    const castable = this.s.multicastOptions();
    this.s.multicastSelection.update((all) =>
      all.map((id) => (castable.some((o) => o.id === id) ? id : (castable[0]?.id ?? ''))),
    );
    this.s.recalculateApplicableSkills();
    this.s.refresh();
  }

  /** The skills of the unit and its passives as the switch says (`unit` is a copy when `old` is given). */
  private applyLegacy(unit: BuilderUnit, skillsId: string, old: LegacyValues | null): void {
    const skills = this.s.unitsWithSkills.get(skillsId);
    if (!skills) return;
    swapSkills(skills.actives, old);
    swapSkills(skills.magics, old);
    const hidden = hideSkills<PassiveSkill | (typeof skills.actives)[number]>(skills, unit, old);
    if (!old) return;
    removePassives(unit.skills, hidden as unknown as PassiveSkill[]);
    // the unit at +1 / +2 of a passive: that one was not reworked
    const enhanced = new Set(
      unit.enhancements?.filter((_, i) => unit.enhancementLevels![i] > 0).map((enhancement) => enhancement.name),
    );
    oldPassives(unit.skills, skills.passives as unknown as PassiveSkill[], old, enhanced);
  }

  /** Changes the level of one enhancement of the unit: the unit is loaded again with it. */
  async setEnhancement(index: number, level: number): Promise<void> {
    const levels = [...(this.s.unit()?.enhancementLevels ?? [])];
    levels[index] = level;
    this.pendingEnhancementLevels = levels;
    await this.choose(this.s.unitId());
  }

  /** Switches the unit to its Brave Shift form, or back: the inputs take the values of the other form. */
  braveShift(): void {
    const build = this.s.build();
    if (!build.hasBraveShift()) return;
    build.braveShift();
    adaptEsperMastery(build);
    // the old page selected the other form in the unit list too (`loadBuild`)
    const unit = build.unit!;
    this.s.unitId.set(`${unit.id}${unit.sixStarForm ? '-6' : ''}${unit.sevenStarForm ? '-7' : ''}`);
    this.s.tick.update((n) => n + 1); // the form is another unit: what depends on it must see it from here on
    // the other form starts without a level: the stats need the default of the page (as `updateUnitLevelDisplay`)
    if (!build.level) {
      build.level = topLevel(unit as BuilderUnit);
      build.overLevel = highestOverLevel(unit as BuilderUnit);
    }
    if (this.s.showExLevel() && !(build.exAwakeningLevel > -1)) build.setExAwakeningLevel(highestEx(build));
    build.updateStats(); // the EX awakening may have changed while the other form was shown
    this.s.level.set(String(build.level));
    this.s.overLevel.set(String(build.overLevel));
    this.s.exLevel.set(String(build.exAwakeningLevel > -1 ? build.exAwakeningLevel : highestEx(build)));
    this.resetStats(build, true);
    this.s.customFormula.set(null);
    this.s.recalculateApplicableSkills();
    this.s.tick.update((n) => n + 1);
    updateGoal(this.s);
    this.s.refresh();
  }

  private async loadSkills(id: string): Promise<void> {
    if (this.s.unitsWithSkills.has(id)) return;
    const result = await this.staticData.get<SkillUnit>(`unit/${id}`);
    this.s.unitsWithSkills.set(id, result);
    const unit = this.s.units()[id];
    const other = unit?.braveShift ?? unit?.braveShifted;
    if (other) await this.loadSkills(other);
  }

  private initEnhancementLevels(unit: BuilderUnit, previous?: (number | undefined)[]): void {
    unit.enhancementLevels = [];
    if (!unit.enhancements) return;
    for (let i = unit.enhancements.length; i--;) {
      const level = previous?.[i] ?? unit.enhancements[i].levels.length - 1;
      unit.skills = unit.skills.concat(unit.enhancements[i].levels[level]);
      unit.enhancementLevels[i] = level;
    }
  }

  /** The inputs of the stats take the values of the unit (the pots at their maximum, as the old page did). */
  private resetStats(build: UnitBuild, keep: boolean): void {
    const pots: Record<string, string> = {};
    const buffs: Record<string, string> = {};
    for (const stat of baseStats) {
      const own = build.baseValues?.[stat];
      pots[stat] = String(own?.pots !== undefined ? own.pots : Math.floor(UNIT_POTS[stat] * MAX_POTS));
      buffs[stat] = own?.buff ? String(own.buff) : '';
    }
    this.s.pots.set(pots);
    this.s.buffs.set(buffs);
    if (!keep) {
      this.s.lbFillRate.set('');
      this.s.lbShards.set('');
      this.s.lbLevel.set('');
      this.s.mitigations.set({ physical: '', magical: '', global: '' });
      this.s.drawAttacks.set('');
      this.s.lbDamage.set('');
      this.s.killerBuffs.set({});
      this.s.elementBuffs.set({});
    }
    this.s.innateElements.set(build.innateElements ?? []);
  }
}
