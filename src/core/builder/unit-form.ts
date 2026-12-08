import { EQUIPPED_SLOT_COUNT, ITEM_AND_VISION_CARD_SLOTS, ITEM_SLOTS, VISION_CARD_SLOT } from './slots.js';
import type { BaseValues, BuildItem, BuildValue, CoreUnit, Formula, Slot, StatValues } from './build-types.js';
import { hasDualWield } from './item-values.js';
import { baseStats, elementList } from '../constants/base-lists.js';
import { bodyList, headList, shieldList, typeList, weaponList } from '../constants/item-types.js';

/** The types of the equipment of a unit that go in the slots 0 to 3. */
const slotTypes = [weaponList, shieldList, headList, bodyList];

const noStats = (): StatValues => ({ hp: 0, mp: 0, atk: 0, def: 0, mag: 0, spr: 0 });

/** A dual wield skill with a single condition works only with that item (or one of that group) equipped. */
export const isDualWieldItem = (skill: BuildItem, itemId: string | undefined): boolean => {
  const conditions = skill.equipedConditions!;
  return conditions[0].includes(itemId!) || conditions.includes(itemId!);
};

/** One form of the unit being built (a unit with a Brave Shift has two): its inputs, its build and what it can equip. */
export class UnitForm {
  unit: CoreUnit | null;
  fixedItems: Slot[];
  build: Slot[];
  baseValues: BaseValues;
  buildValue: BuildValue = { min: -1, avg: -1, max: -1 };
  innateElements: string[] = [];
  fixedItemsIds: string[] = [];
  goal: string | null = null;
  formula: Formula | null = null;
  involvedStats: string[] = [];
  desirableItemIds: string[] = [];
  freeSlots = 0;
  bannedEquipableTypes: string[] = [];
  level = 0;
  /** The levels over the maximum one (0 to 10), from the Emperor Gigantuars: 1% of the maximum stats each. */
  overLevel = 0;
  stats: StatValues;
  /** the types each slot accepts */
  equipable!: string[][];

  constructor(
    unit: CoreUnit | null = null,
    fixedItems: Slot[] = Array(EQUIPPED_SLOT_COUNT).fill(null),
    baseValues: BaseValues = {},
  ) {
    this.unit = unit;
    this.fixedItems = fixedItems;
    this.build = fixedItems.slice();
    this.baseValues = baseValues;
    this.stats = unit ? unit.stats.maxStats : noStats();
    for (const item of ITEM_SLOTS.map((slot) => fixedItems[slot])) {
      if (item && !this.fixedItemsIds.includes(item.id!)) this.fixedItemsIds.push(item.id!);
    }
    baseValues.mitigation ||= { physical: 0, magical: 0, global: 0 };
    baseValues.lbFillRate ||= { total: 0, buff: 0 };
    baseValues.drawAttacks ||= 0;
    baseValues.lbDamage ||= 0;
    baseValues.killerBuffs ||= [];
    baseValues.currentStack ||= 0;
  }

  setUnit(unit: CoreUnit | null): void {
    this.unit = unit;
    this.bannedEquipableTypes = [];
    this.prepareEquipable();
    if (unit) {
      this.stats = unit.stats.maxStats;
      for (const stat of baseStats) this.baseValues[stat] = { base: unit.stats.maxStats[stat] };
    } else {
      this.stats = noStats();
    }
  }

  /** Computes `equipable` and `desirableItemIds`. The item of `ignoreSlot` does not count for the dual wield. */
  prepareEquipable(ignoreSlot = -1): string[][] {
    this.equipable = [
      [],
      [],
      [],
      [],
      ['accessory'],
      ['accessory'],
      ['materia'],
      ['materia'],
      ['materia'],
      ['materia'],
      [],
      ['esper'],
      // the EX ability slot of NV+ units: only materia that are EX abilities (`fitsMateriaSlot`)
      this.unit?.nvPlus ? ['materia'] : [],
    ];
    this.desirableItemIds = [];
    if (!this.unit) return this.equipable;

    const equip = this.getCurrentUnitEquip();
    for (const type of equip) {
      const slot = slotTypes.findIndex((types) => types.includes(type));
      if (slot !== -1) this.equipable[slot].push(type);
    }
    if (this.hasDualWield(ignoreSlot)) {
      this.equipable[1] = this.equipable[0].concat(this.equipable[1]);
    }
    const partialDualWield = this.getPartialDualWield() || [];
    if (this.build[0] && partialDualWield.includes(this.build[0].type!)) {
      this.equipable[1] = partialDualWield.concat(this.equipable[1]);
    }
    if (equip.includes('visionCard')) {
      this.equipable[VISION_CARD_SLOT] = ['visionCard'];
    }
    this.desirableItemIds = this.findDesirableItemIds();
    return this.equipable;
  }

  /** The types the unit can equip now: its own, plus the allowed by the build, minus the banned ones. */
  getCurrentUnitEquip(): string[] {
    const equip: string[] = this.unit!.equip.concat(['accessory', 'materia']);
    for (let index = this.build.length; index--;) {
      for (const type of [this.build[index]?.allowUseOf || []].flat()) {
        if (!equip.includes(type)) equip.push(type);
      }
    }
    return equip.filter((type) => !this.bannedEquipableTypes.includes(type));
  }

  hasDualWield(ignoreSlot = -1): boolean {
    const counted = (items: Slot[], slots: number[]) =>
      slots
        .filter((slot) => slot !== ignoreSlot)
        .map((slot) => items[slot])
        .filter((item): item is BuildItem => !!item);
    const fromSkill = this.unit!.skills.some(
      (skill: BuildItem) =>
        hasDualWield(skill) &&
        this.isUnlocked(skill) &&
        (skill.equipedConditions?.length !== 1 ||
          counted(this.build, ITEM_SLOTS).some((item) => isDualWieldItem(skill, item.id))),
    );
    return (
      fromSkill ||
      [
        ...counted(this.fixedItems, ITEM_AND_VISION_CARD_SLOTS),
        ...counted(this.build, ITEM_AND_VISION_CARD_SLOTS),
      ].some((item) => hasDualWield(item))
    );
  }

  /** The weapon types of the partial dual wield that the two hands can use now. */
  getPartialDualWield(): string[] | null {
    const fits = (types: string[]) =>
      [this.build[0], this.build[1]].every((weapon) => weapon == null || types.includes(weapon.type!));
    // the skills of the unit first, from the last one
    const sources: BuildItem[] = [
      ...this.unit!.skills.filter((skill: BuildItem) => skill && this.isUnlocked(skill)).reverse(),
      ...ITEM_SLOTS.map((slot) => this.build[slot]).filter((item): item is BuildItem => !!item),
    ];
    return sources.find((source) => source.partialDualWield && fits(source.partialDualWield))?.partialDualWield ?? null;
  }

  private isUnlocked(skill: BuildItem): boolean {
    return !skill.levelCondition || skill.levelCondition <= this.level;
  }

  /** The ids of the items the skills of the unit ask for. */
  private findDesirableItemIds(): string[] {
    const ids = new Set<string>();
    const skills = this.unit!.skills;
    for (let i = skills.length; i--;) {
      const conditions: (string | string[])[] = skills[i].equipedConditions ?? [];
      for (let j = conditions.length; j--;) {
        const condition = conditions[j];
        if (Array.isArray(condition)) condition.forEach((id) => ids.add(id));
        else if (!typeList.includes(condition) && !elementList.includes(condition)) ids.add(condition);
      }
    }
    return [...ids];
  }
}
