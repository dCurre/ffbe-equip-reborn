import type { ItemStats, Formula, BaseValues, BuildItem, ItemEntry, ItemEnchantments, UsedItems } from './build-types.js';
import type { ItemInventory, OwnedUnits } from '../inventory-data.js';
import type { UnitBuild } from './unit-build.js';
import type { EnemyStats } from './enemy-stats.js';
import { computeFarmableStmr, getItemEntry } from './item-entry.js';
import { getValue } from './item-values.js';
import { elementList } from '../constants/base-lists.js';
import { percentValues } from '../constants/stat-values.js';
import {
  getAvailableNumbers,
  getOwnedNumber,
  getOwnedCardNumber,
  calculateAlreadyUsedItems,
} from './storage/item-ownership.js';
import {
  itemCanBeOfUseForGoal,
  itemWithUnstackableSkillOnlyUsefulInOne,
  removeStat,
} from './storage/item-usefulness.js';
import {
  addDesirableElementsFromFormula,
  addDesirableElementsFromImperilInFormula,
  addDesirableElementsFromItems,
} from './storage/desirable-elements.js';
import { prepareItem, addToWeaponsByTypeAndHands } from './storage/item-preparation.js';
import { prepareData } from './storage/prepare-data.js';

/** What the builder page provides to the data storage. Functions, because these values change while the page lives. */
export interface DataStorageContext {
  currentBuild(): UnitBuild | null;
  ownedUnits(): OwnedUnits | null;
  itemEnchantments(): ItemEnchantments | null;
  /** Every build of the page and the one being worked on: the items of the others are already used. */
  allBuilds(): { builds: UnitBuild[]; index: number } | null;
}

const defaultContext: DataStorageContext = {
  currentBuild: () => null,
  ownedUnits: () => null,
  itemEnchantments: () => null,
  allBuilds: () => null,
};

export class DataStorage {
  context: DataStorageContext;
  onlyUseOwnedItems: boolean;
  onlyUseShopRecipeItems: boolean;
  exludeEventEquipment: boolean;
  /** only the equipment of the Global version */
  excludeJapan: boolean;
  excludeTMR5: boolean;
  excludePremium: boolean;
  excludeSTMR: boolean;
  includeTrialRewards: boolean;
  includeTMROfOwnedUnits: boolean;
  includeTmrMoogles: boolean;
  includeEasilyObtainableItems: boolean;
  includeChocoboItems: boolean;
  includeFarmableStmr: boolean;
  alreadyUsedItems: UsedItems;
  unstackablePinnedItems: string[];
  alreadyUsedEspers: (string | undefined)[];
  itemInventory: ItemInventory | null;
  availableTmr: BuildItem | null;
  availableStmr: BuildItem | null;
  defaultWeaponEnhancement: (string | number)[] | null;
  defaultVisionCardLevel: number;
  useElementConditionedMateria: boolean;
  farmableStmrs: Record<string, ItemEntry>;
  data!: BuildItem[];
  allItemVersions!: Record<string, BuildItem[]>;
  itemWithVariation!: Record<string, BuildItem[]>;
  itemsToExclude!: string[];
  unitBuild!: UnitBuild;
  desirableElements!: string[];
  /** the equipment the passives of the unit ask for: types, or lists of item ids */
  desiredEquipmentType!: (string | string[])[];
  dataByType!: Record<string, ItemEntry[]>;
  dataWithCondition!: ItemEntry[];
  /** the entries found while the items are prepared, then the best items of each type (`prepare-data`) */
  dualWieldSources!: (ItemEntry | BuildItem)[];
  equipSources!: BuildItem[];
  weaponsByTypeAndHands!: Record<string, Record<number, number>>;
  skillIds!: string[];
  itemsToInclude?: string[];

  constructor(context: DataStorageContext = defaultContext) {
    this.context = context;
    this.onlyUseOwnedItems = false;
    this.onlyUseShopRecipeItems = false;
    this.exludeEventEquipment = false;
    this.excludeJapan = false;
    this.excludeTMR5 = false;
    this.exludeEventEquipment = false;
    this.excludePremium = false;
    this.excludeSTMR = false;
    this.includeTrialRewards = false;
    this.includeTMROfOwnedUnits = false;
    this.includeTmrMoogles = false;
    this.includeEasilyObtainableItems = false;
    this.includeChocoboItems = false;
    this.includeFarmableStmr = false;
    this.alreadyUsedItems = { enhancements: {} };
    this.unstackablePinnedItems = [];
    this.alreadyUsedEspers = [];
    this.itemInventory = null;
    this.availableTmr = null;
    this.availableStmr = null;
    this.defaultWeaponEnhancement = null;
    this.defaultVisionCardLevel = 10;
    this.useElementConditionedMateria = false;
    this.farmableStmrs = {};
  }

  /** The build being edited (builds[currentUnitIndex] on the page): read at every use, it changes. */
  get currentBuild(): UnitBuild {
    // read only while a build is worked on
    return this.context.currentBuild()!;
  }

  get ownedUnits() {
    return this.context.ownedUnits();
  }

  get itemEnchantments() {
    return this.context.itemEnchantments();
  }

  setData(data: BuildItem[]) {
    this.data = data ? data : [];
    this.prepareAllItemsVersion();
  }

  setDefaultWeaponEnhancement(defaultWeaponEnhancement: (string | number)[] | null) {
    this.defaultWeaponEnhancement = defaultWeaponEnhancement;
  }

  prepareAllItemsVersion() {
    this.allItemVersions = {};
    this.itemWithVariation = {};
    this.farmableStmrs = computeFarmableStmr(this.data, this.ownedUnits, this.itemInventory);
    var currentId: string | undefined;
    var currentItemVersions: BuildItem[] = [];
    for (var index = 0, len = this.data.length; index < len; index++) {
      var item = this.data[index];
      item.meanDamageVariance = 1;
      if (item.damageVariance) {
        item.damageVariance.avg = (item.damageVariance.min + item.damageVariance.max) / 2;
        item.meanDamageVariance = item.damageVariance.avg;
      }
      if (item.id !== currentId) {
        if (
          currentItemVersions.length > 1 ||
          (currentItemVersions.length == 1 && currentItemVersions[0].equipedConditions)
        ) {
          this.itemWithVariation[currentId!] = currentItemVersions;
        }
        this.allItemVersions[currentId!] = currentItemVersions;
        currentId = item.id;
        currentItemVersions = [];
      }
      currentItemVersions.push(item);
    }
    if (currentItemVersions.length > 1) {
      this.itemWithVariation[currentId!] = currentItemVersions;
    }
    this.allItemVersions[currentId!] = currentItemVersions;
  }

  setItemsToExclude(itemsToExclude: string[]) {
    this.itemsToExclude = itemsToExclude;
  }

  setUnitBuild(unitBuild: UnitBuild) {
    this.unitBuild = unitBuild;
    this.desirableElements = [];
    this.desiredEquipmentType = [];
    for (var index = 0, len = this.unitBuild.unit!.skills.length; index < len; index++) {
      var skill = this.unitBuild.unit!.skills[index];
      if (skill.equipedConditions) {
        for (var i = skill.equipedConditions.length; i--;) {
          var condition = skill.equipedConditions[i];
          if (typeof condition === 'string' && elementList.includes(condition)) {
            if (!this.desirableElements.includes(condition)) {
              this.desirableElements.push(skill.equipedConditions[0] as string);
            }
          } else if (!this.desiredEquipmentType.includes(condition)) {
            this.desiredEquipmentType.push(condition);
          }
        }
      }
    }
    if (this.unitBuild.formula) {
      this.addDesirableElementsFromFormula(this.unitBuild.formula);
    }
    this.prepareAllItemsVersion();
  }

  addDesirableElementsFromFormula(formula: Formula) {
    return addDesirableElementsFromFormula(this, formula);
  }

  addDesirableElementsFromImperilInFormula(formula: Formula) {
    return addDesirableElementsFromImperilInFormula(this, formula);
  }

  addDesirableElementsFromItems(enemyStats: EnemyStats) {
    return addDesirableElementsFromItems(this, enemyStats);
  }

  prepareData(
    itemsToExclude: string[],
    enemyStats: EnemyStats,
    elementBuffs: Record<string, number>,
    formula: Formula | null,
  ) {
    return prepareData(this, itemsToExclude, enemyStats, elementBuffs, formula);
  }

  /*addEntriesToResult(tree, result, keptNumber, keepEntry) {
        tree.equivalents.sort(function(entry1, entry2) {
            if (entry1.defenseValue == entry2.defenseValue) {
                if (entry2.available == entry1.available) {
                    return getValue(entry2.item, "atk%") + getValue(entry2.item, "mag%") + getValue(entry2.item, "atk") + getValue(entry2.item, "mag") - (getValue(entry1.item, "atk%") + getValue(entry1.item, "mag%") + getValue(entry1.item, "atk") + getValue(entry1.item, "mag"))
                } else {
                    return entry2.available - entry1.available;    
                }
            } else {
                return entry2.defenseValue - entry1.defenseValue;    
            }
        });
        for (var index = 0, len = tree.equivalents.length; index < len; index++) {
            if (keepEntry) {
                result.push(tree.equivalents[index]);
            } else {
                result.push(tree.equivalents[index].item);
            }
        }
        for (var index = 0, len = tree.children.length; index < len; index++) {
            this.addEntriesToResult(tree.children[index], result, keptNumber, keepEntry);    
        }
    }*/

  getItemEntry(item: BuildItem, availableNumber: number | null = null, owned = false) {
    let ownedNumber = 0;
    if (owned) {
      ownedNumber = this.getOwnedNumber(item).totalOwnedNumber;
    }
    return {
      item: item,
      name: item.name,
      defenseValue: this.getDefenseValue(item),
      mpValue: this.getMpValue(item),
      available: availableNumber || this.getAvailableNumbers(item).available,
      owned: owned,
      ownedNumber: ownedNumber,
    };
  }

  getDefenseValue(item: BuildItem) {
    var hpBaseValue = this.unitBuild.baseValues.hp!.total!;
    var defBaseValue = this.unitBuild.baseValues.def!.total!;
    var sprBaseValue = this.unitBuild.baseValues.spr!.total!;
    return (
      this.getStatValueIfExists(item, 'hp', hpBaseValue) +
      this.getStatValueIfExists(item, 'def', defBaseValue) +
      this.getStatValueIfExists(item, 'spr', sprBaseValue)
    );
  }

  getMpValue(item: BuildItem) {
    return this.getStatValueIfExists(item, 'mp', this.unitBuild.baseValues.mp!.total!);
  }

  getStatValueIfExists(item: BuildItem, stat: string, baseStat: number) {
    var result = 0;
    if ((item as ItemStats)[stat]) result += (item as ItemStats)[stat]!;
    if ((item as ItemStats)[percentValues[stat]]) result += ((item as ItemStats)[percentValues[stat]]! * baseStat) / 100;
    return result;
  }

  prepareItem(
    item: BuildItem,
    baseValues: BaseValues,
    enemyStats: EnemyStats,
    elementBuffs: Record<string, number>,
    availableNumber: number,
    ownedAvailableNumber: number,
    adventurersAvailable: Record<string, BuildItem>,
    alreadyAddedIds: string[],
    equipable: string[],
    pinnedItemIds: string[],
    tmrAbilityEnhancedItem = false,
  ) {
    return prepareItem(
      this,
      item,
      baseValues,
      enemyStats,
      elementBuffs,
      availableNumber,
      ownedAvailableNumber,
      adventurersAvailable,
      alreadyAddedIds,
      equipable,
      pinnedItemIds,
      tmrAbilityEnhancedItem,
    );
  }

  addToWeaponsByTypeAndHands(item: BuildItem) {
    return addToWeaponsByTypeAndHands(this, item);
  }

  itemCanBeOfUseForGoal(item: BuildItem, enemyStats: EnemyStats, elementBuffs = {}) {
    return itemCanBeOfUseForGoal(this, item, enemyStats, elementBuffs);
  }

  itemWithUnstackableSkillOnlyUsefulInOne(item: BuildItem, enemyStats: EnemyStats, elementBuffs: Record<string, number>) {
    return itemWithUnstackableSkillOnlyUsefulInOne(this, item, enemyStats, elementBuffs);
  }

  removeStat(item: BuildItem, stat: string, value: unknown) {
    return removeStat(this, item, stat, value);
  }

  getAvailableNumbers(item: BuildItem) {
    return getAvailableNumbers(this, item);
  }

  getOwnedNumber(item: BuildItem) {
    return getOwnedNumber(this, item);
  }

  getOwnedCardNumber(cardId: string) {
    return getOwnedCardNumber(this, cardId);
  }

  /** The items the other builds of the page use (`builds` and `currentUnitIndex` are only for a page with a single build). */
  calculateAlreadyUsedItems(builds: UnitBuild[], currentUnitIndex: number) {
    const all = this.context.allBuilds();
    return calculateAlreadyUsedItems(this, all ? all.builds : builds, all ? all.index : currentUnitIndex);
  }
}
