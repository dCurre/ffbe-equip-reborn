import { EQUIPPED_SLOT_COUNT, ESPER_SLOT, EX_ABILITY_SLOT, MATERIA_SLOTS, VISION_CARD_SLOT } from './slots.js';
import type { BuildItem, Slot, BuildValue, ItemEntry, TypeCombination } from './build-types.js';
import type { UnitBuild } from './unit-build.js';
import type { EnemyStats } from './enemy-stats.js';
import { calculateBuildValueWithFormula } from './damage-calculation.js';
import { EsperTreeComparator } from './esper-tree-comparator.js';
import { addToStat } from './item-combination.js';
import { areConditionOK, findBestItemVersion } from './item-conditions.js';
import { ItemPool } from './item-pool.js';
import { growsWithItems, optimisticItem, poolItems } from './upper-bound.js';
import { isTwoHanded } from './item-values.js';
import { calculateStatValue } from './stat-calculation.js';
import { baseStats, elementList } from '../constants/base-lists.js';
import { typeList, weaponList } from '../constants/item-types.js';
import { getSkillIds } from '../formula/formula-queries.js';

export class BuildOptimizer {
  itemEnchantments: any;
  allItemVersions: any;
  goalVariation: any;
  _alreadyUsedEspers: any;
  buildCounter: any;
  buildCounterUpdateCallback: any;
  _unitBuild: any;
  desirableElements: any;
  desirableItemIds: any;
  elementalConditionItemsByType: any;
  betterBuildFoundCallback: any;
  itemConditionalElements: any;
  selectedEspers: any;
  dataWithCondition: any;
  useEspers: any;
  enemyStats: any;
  espers: any;
  dataByType: any;
  /** This worker tries only the nodes of `splitSlot` whose number (in search order) % `parts` is `part`. */
  part = 0;
  parts = 1;
  splitSlot = -1;
  splitCounter = 0;
  /** Skip the branches whose upper bound is below the best value (`upperBound`); false: try every build. */
  useUpperBound = true;
  /** The best value other workers found (sent by the page with the combination). */
  valueToBeat = -Infinity;
  /** The first slot where a branch can be skipped in this combination, Infinity: none. */
  firstCutSlot = Infinity;

  constructor(
    allItemVersions: Record<string, any>,
    buildCounterUpdateCallback: (count: number) => void,
    itemEnchantments = null,
  ) {
    this.allItemVersions = allItemVersions;
    this.itemEnchantments = itemEnchantments;
    this.goalVariation = 'avg';
    this._alreadyUsedEspers = [];
    this.buildCounter = 0;
    this.buildCounterUpdateCallback = buildCounterUpdateCallback;
  }

  set unitBuild(unitBuild: UnitBuild) {
    this._unitBuild = unitBuild;
    this.desirableElements = [];
    this.desirableItemIds = [];
    for (var index: any = 0, len = this._unitBuild.unit.skills.length; index < len; index++) {
      var skill: any = this._unitBuild.unit.skills[index];
      if (skill.equipedConditions) {
        for (var i: any = skill.equipedConditions.length; i--;) {
          if (!elementList.includes(skill.equipedConditions[i]) && !typeList.includes(skill.equipedConditions[i])) {
            if (
              !this._unitBuild.fixedItemsIds.includes(skill.equipedConditions[i]) &&
              !this.desirableItemIds.includes(skill.equipedConditions[i])
            ) {
              if (Array.isArray(skill.equipedConditions[i])) {
                this.desirableItemIds = this.desirableItemIds.concat(skill.equipedConditions[i]);
              } else {
                this.desirableItemIds.push(skill.equipedConditions[i]);
              }
            }
          }
        }
      }
    }
  }

  set alreadyUsedEspers(alreadyUsedEspers: string[]) {
    this._alreadyUsedEspers = alreadyUsedEspers;
  }

  optimizeFor(
    typeCombinations: TypeCombination[],
    betterBuildFoundCallback: (build: Slot[], value: BuildValue, freeSlots: number) => void,
    part = 0,
    parts = 1,
    valueToBeat = -Infinity,
    bounds: number[] | null = null,
  ) {
    this.part = part;
    this.parts = parts;
    this.valueToBeat = valueToBeat;
    this.buildCounter = 0;
    this.elementalConditionItemsByType = {};
    this.betterBuildFoundCallback = betterBuildFoundCallback;
    this.itemConditionalElements = {};
    this.dataWithCondition.forEach((entry: ItemEntry) => {
      entry.item.equipedConditions!.forEach((condition: any) => {
        if (elementList.includes(condition)) {
          if (!this.itemConditionalElements[condition]) {
            this.itemConditionalElements[condition] = [];
          }
          this.itemConditionalElements[condition].push(entry);
        }
      });
    });
    var combinationsNumber: any = typeCombinations.length;
    for (var index: any = 0, len = combinationsNumber; index < len; index++) {
      var dataWithdConditionItems: any = {};
      for (var slotIndex: any = 0; slotIndex < typeCombinations[index].combination.length; slotIndex++) {
        if (
          typeCombinations[index].combination[slotIndex] &&
          !dataWithdConditionItems[typeCombinations[index].combination[slotIndex]!]
        ) {
          dataWithdConditionItems[typeCombinations[index].combination[slotIndex]!] = this.selectItems(
            typeCombinations[index].combination[slotIndex]!,
            typeCombinations[index].combination,
            typeCombinations[index].fixedItems,
            typeCombinations[index].forcedItems,
            this.dataWithCondition,
          );
        }
      }
      var applicableSkills: any = [];
      for (var skillIndex: any = this._unitBuild.unit.skills.length; skillIndex--;) {
        var skill: any = this._unitBuild.unit.skills[skillIndex];
        if (
          this.areConditionOKBasedOnTypeCombination(
            skill,
            typeCombinations[index].combination,
            this._unitBuild.level,
            this._unitBuild.exAwakeningLevel,
          )
        ) {
          applicableSkills.push(skill);
        }
      }

      if (this.useEspers) {
        this.selectedEspers = this.selectEspers(
          this._alreadyUsedEspers,
          this.enemyStats,
          typeCombinations[index].combination,
        );
      } else {
        this.selectedEspers = [];
      }

      this.splitSlot = this.parts > 1 ? this.findSplitSlot(typeCombinations[index]) : -1;
      this.splitCounter = 0;
      // nothing to split (every slot pinned): the first part does the whole combination
      if (this.parts > 1 && this.splitSlot === -1 && this.part !== 0) continue;
      this.firstCutSlot = this.findFirstCutSlot(typeCombinations[index].fixedItems);
      var build: any = Array(EQUIPPED_SLOT_COUNT).fill(null).concat(applicableSkills);
      if (bounds) {
        // `bounds` given: only the best value each combination can reach (0 when the bound is not sure), nothing is searched
        bounds.push(
          this.firstCutSlot === Infinity
            ? 0
            : this.upperBound(
                0,
                build,
                typeCombinations[index].combination,
                dataWithdConditionItems,
                typeCombinations[index].fixedItems,
                this.getElementBasedSkills(),
                this.getItemBasedSkills(),
              ),
        );
        continue;
      }
      this.findBestBuildForCombination(
        0,
        build,
        typeCombinations[index].combination,
        dataWithdConditionItems,
        typeCombinations[index].fixedItems,
        this.getElementBasedSkills(),
        this.getItemBasedSkills(),
      );
    }
    this.buildCounterUpdateCallback(this.buildCounter);
  }

  /**
   * The slot where the parts of a combination split: the first free slot with a pool from the accessories on (deep
   * enough for thousands of nodes, so the parts are even), else the first free one, else -1. Every part walks the
   * slots above it (cheap), so the parts together try exactly the builds of one part.
   */
  findSplitSlot({ combination, fixedItems }: TypeCombination): number {
    const free = (slot: number) => !!combination[slot] && !fixedItems[slot];
    for (let slot = 4; slot <= VISION_CARD_SLOT; slot++) if (free(slot)) return slot;
    for (let slot = 0; slot < 4; slot++) if (free(slot)) return slot;
    return -1;
  }

  /** Whether this part tries the next node of `index` (counted in search order). */
  isMyNode(index: number): boolean {
    return index !== this.splitSlot || this.splitCounter++ % this.parts === this.part;
  }

  /**
   * The first slot where `upperBound` may skip a branch: from the head (the weapons and their element passives are set),
   * below the split slot (the parts count its nodes in search order: a part that skipped some above it would count
   * others). None when the bound is not sure: a formula whose value can drop when an item gets better
   * (`growsWithItems`), a pinned item whose version depends on the build (`findBestItemVersion`).
   */
  findFirstCutSlot(fixedItems: Slot[]): number {
    if (!this.useUpperBound || !growsWithItems(this._unitBuild.formula)) return Infinity;
    for (let slot = 0; slot <= VISION_CARD_SLOT; slot++) if (this.needsBestVersion(fixedItems[slot])) return Infinity;
    return Math.max(3, this.parts > 1 ? this.splitSlot + 1 : 0);
  }

  /** A pinned item that `tryItem` replaces by its best version for the build. */
  needsBestVersion(fixedItem: Slot): boolean {
    return (
      !!fixedItem &&
      fixedItem.type != 'unavailable' &&
      (!this.allItemVersions[fixedItem.id!] ||
        this.allItemVersions[fixedItem.id!].length > 1 ||
        fixedItem.access.includes('Conditions not met'))
    );
  }

  /** The best value so far, of this worker or of another one; -Infinity: none yet. */
  bestValue(): number {
    const own = this._unitBuild.buildValue?.[this.goalVariation];
    return Math.max(typeof own === 'number' && own !== -1 ? own : -Infinity, this.valueToBeat);
  }

  /**
   * At least the value of every build of the branch (slots before `index` set): the free slots hold the optimistic
   * item of their pool, the item based passives are on when their items can still be equipped, and the vision cards
   * and espers are tried one by one (an optimistic one would be far above the real ones). -Infinity: no build of the
   * branch meets the goal's condition.
   */
  upperBound(
    index: number,
    build: Slot[],
    typeCombination: (string | null)[],
    dataWithConditionItems: Record<string, any>,
    fixedItems: Slot[],
    elementBasedSkills: Slot[],
    itemBasedSkills: Slot[],
  ): number {
    const optimistic = build.slice(0, EQUIPPED_SLOT_COUNT);
    const possible = build.slice(0, index); // what can be equipped in the branch
    for (let slot = index; slot < VISION_CARD_SLOT; slot++) {
      const type = typeCombination[slot];
      if (fixedItems[slot]) {
        optimistic[slot] = fixedItems[slot];
        possible.push(fixedItems[slot]);
      } else if (type && dataWithConditionItems[type]) {
        const pool = poolItems(dataWithConditionItems[type], type);
        optimistic[slot] = pool.optimistic;
        possible.push(...pool.items);
      } else {
        optimistic[slot] = null;
      }
    }
    const cardType = typeCombination[VISION_CARD_SLOT];
    let cards: Slot[] = [null];
    if (fixedItems[VISION_CARD_SLOT]) cards = [fixedItems[VISION_CARD_SLOT]];
    else if (cardType && dataWithConditionItems[cardType]) {
      const pool = poolItems(dataWithConditionItems[cardType], cardType).items.filter((card) => !card?.placeHolder);
      if (pool.length) cards = pool;
    }
    possible.push(...cards);
    const exAbilities = this.exAbilitiesToTry(fixedItems);
    optimistic[EX_ABILITY_SLOT] = exAbilities.length > 1 ? optimisticItem(exAbilities, 'materia') : exAbilities[0];
    possible.push(...exAbilities);

    // the passives: the unit's, the element based ones of the weapons, the item based ones that can be on
    const changing = new Set([...elementBasedSkills, ...itemBasedSkills]);
    for (const skill of build.slice(EQUIPPED_SLOT_COUNT)) if (!changing.has(skill)) optimistic.push(skill);
    for (const skill of elementBasedSkills) if (areConditionOK(skill!, optimistic)) optimistic.push(skill);
    for (const skill of itemBasedSkills) if (areConditionOK(skill!, possible)) optimistic.push(skill);

    const espers = fixedItems[ESPER_SLOT]
      ? [fixedItems[ESPER_SLOT]]
      : this.selectedEspers.length > 0
        ? this.selectedEspers
        : [null];
    let bound = -Infinity;
    for (const card of cards) {
      optimistic[VISION_CARD_SLOT] = card;
      for (const esper of espers) {
        optimistic[ESPER_SLOT] = esper;
        const value: any = calculateBuildValueWithFormula(
          optimistic,
          this._unitBuild,
          this.enemyStats,
          this._unitBuild.formula,
          this.goalVariation,
        );
        // a condition the optimistic build misses: every build of the branch misses it (-1)
        if (value != -1 && value != null) bound = Math.max(bound, value[this.goalVariation]);
      }
    }
    return bound;
  }

  selectEspers(alreadyUsedEspers: string[], enemyStats: EnemyStats, typeCombination: (string | null)[]) {
    var selectedEspers: any = [];
    let espersToUse: Record<string, any> = {};
    Object.keys(this.espers).forEach((name) => {
      let e = this.espers[name];
      if (e.conditional && e.conditional.some((c: any) => typeCombination.includes(c.equipedCondition))) {
        e = JSON.parse(JSON.stringify(e));
        e.conditional
          .filter((c: any) => typeCombination.includes(c.equipedCondition))
          .forEach((c: any) => {
            baseStats.forEach((s) => {
              if (c[s + '%']) {
                addToStat(e, s + '%', c[s + '%']);
              }
            });
          });
      }
      espersToUse[name] = e;
    });
    var keptEsperRoot: any = EsperTreeComparator.sort(
      espersToUse,
      alreadyUsedEspers,
      this._unitBuild.involvedStats,
      enemyStats,
    );
    for (var index: any = keptEsperRoot.children.length; index--;) {
      if (!selectedEspers.includes(keptEsperRoot.children[index])) {
        selectedEspers.push(keptEsperRoot.children[index].esper);
      }
    }
    this._unitBuild.unit.skills
      .filter(
        (skill: BuildItem) =>
          skill.esperStatsBonus && Object.keys(skill.esperStatsBonus).some((esper) => esper != 'all'),
      )
      .forEach((skill: BuildItem) => {
        Object.keys(skill.esperStatsBonus)
          .filter((esper) => esper != 'all')
          .filter((esperName) => !alreadyUsedEspers.includes(esperName))
          .forEach((esperName) => {
            if (!selectedEspers.includes(espersToUse[esperName])) {
              selectedEspers.push(espersToUse[esperName]);
            }
          });
      });
    return selectedEspers;
  }

  preprocessDataWithCondition() {
    var result: any = {};

    for (var index: any = 0, len = this.dataWithCondition.length; index < len; index++) {
      var entry: any = this.dataWithCondition[index];
      var item: any = entry.item;
      var type: any = item.type;

      if (!result[type]) {
        result[type] = {
          owned: [],
          notOwned: [],
        };
      }

      if (entry.owned) {
        result[type].owned.push(entry);
      } else {
        result[type].notOwned.push(entry);
      }
    }

    return result;
  }

  selectItems(
    type: string,
    typeCombination: (string | null)[],
    fixedItems: Slot[],
    forcedItems: any,
    dataWithCondition: ItemEntry[],
  ) {
    forcedItems = new Set(forcedItems);
    var itemsOfType: any = this.dataByType[type];
    var dataWithoutConditionIds: any = new Set();
    for (var index: any = itemsOfType.length; index--;) {
      if (!dataWithoutConditionIds.has(itemsOfType[index].item.id)) {
        dataWithoutConditionIds.add(itemsOfType[index].item.id);
      }
    }
    var tempResult: any = itemsOfType.slice();
    var dataWithConditionKeyAlreadyAddedOwned: any = new Set();
    var dataWithConditionKeyAlreadyAddedNotOwned: any = new Set();

    // Preprocess the dataWithCondition array
    var preprocessedDataWithCondition: any = this.preprocessDataWithCondition();
    var dataWithConditionForType: any = preprocessedDataWithCondition[type] || { owned: [], notOwned: [] };

    const addMatchingEntries = (entries: any[], alreadyAdded: Set<any>) => {
      for (var index: any = 0, len = entries.length; index < len; index++) {
        var entry: any = entries[index];
        var item: any = entry.item;
        var allFound: any = true;
        for (var conditionIndex in item.equipedConditions) {
          let condition = item.equipedConditions[conditionIndex];
          if (!typeCombination.includes(condition)) {
            allFound = false;
            break;
          }
        }
        if (allFound) {
          if (dataWithoutConditionIds && dataWithoutConditionIds.has(entry.item.id)) {
            for (var alreadyAddedIndex: any = tempResult.length; alreadyAddedIndex--;) {
              if (tempResult[alreadyAddedIndex].item.id == entry.item.id) {
                tempResult.splice(alreadyAddedIndex, 1);
                break;
              }
            }
          }

          tempResult.push(entry);
          alreadyAdded.add(item.id);
        }
      }
    };
    addMatchingEntries(dataWithConditionForType.owned, dataWithConditionKeyAlreadyAddedOwned);
    addMatchingEntries(dataWithConditionForType.notOwned, dataWithConditionKeyAlreadyAddedNotOwned);

    var numberNeeded: any = 0;
    for (var slotIndex: any = typeCombination.length; slotIndex--;) {
      if (typeCombination[slotIndex] == type && !fixedItems[slotIndex]) {
        numberNeeded++;
      }
    }
    var includeSingleWielding: any = !typeCombination[0] || !typeCombination[1];
    var includeDualWielding: any =
      typeCombination[0] &&
      typeCombination[1] &&
      weaponList.includes(typeCombination[0]) &&
      weaponList.includes(typeCombination[1]);
    var skillsIds: any = getSkillIds(this._unitBuild.formula) || [];
    var itemPool: any = new ItemPool(
      numberNeeded,
      this._unitBuild.involvedStats,
      this.enemyStats,
      this.desirableElements,
      this.desirableItemIds,
      skillsIds,
      includeSingleWielding,
      includeDualWielding,
      this._unitBuild.formula,
    );
    for (var i: any = tempResult.length; i--;) {
      var entry: any = tempResult[i];
      if (
        weaponList.includes(type) &&
        (typeCombination[1] || this._unitBuild.fixedItems[0] || this._unitBuild.fixedItems[1]) &&
        isTwoHanded(entry.item)
      ) {
        continue; // ignore 2 handed weapon if we are in a DW build, or a weapon was already fixed
      }
      let available = entry.available;
      if (forcedItems.has(entry.item.id)) {
        available--;
        if (available <= 0) {
          continue;
        }
      }
      itemPool.addItem(entry, available);
    }

    itemPool.prepare();
    /*var resultTree: any =  ItemTreeComparator.sort(tempResult, numberNeeded, this._unitBuild, this.enemyStats, this.desirableElements, this.desirableItemIds, typeCombination, includeSingleWielding, includeDualWielding);
        return resultTree;*/
    return itemPool;
  }

  // The skills of the unit having at least one equiped condition accepted by `accepts`
  getSkillsWithEquipedCondition(accepts: (condition: any) => boolean) {
    var skills: any = [];
    for (var skillIndex: any = this._unitBuild.unit.skills.length; skillIndex--;) {
      var skill: any = this._unitBuild.unit.skills[skillIndex];
      if (skill.equipedConditions) {
        for (var conditionIndex in skill.equipedConditions) {
          if (accepts(skill.equipedConditions[conditionIndex])) {
            skills.push(skill);
            break;
          }
        }
      }
    }
    return skills;
  }

  getElementBasedSkills() {
    return this.getSkillsWithEquipedCondition((condition) => elementList.includes(condition));
  }

  getItemBasedSkills() {
    return this.getSkillsWithEquipedCondition(
      (condition) => !elementList.includes(condition) && !typeList.includes(condition),
    );
  }

  areConditionOKBasedOnTypeCombination(
    item: BuildItem,
    typeCombination: (string | null)[],
    level: number,
    exLevel: number,
  ) {
    if (level && item.levelCondition && item.levelCondition > level) {
      return false;
    }
    if (exLevel && item.exLevelCondition && item.exLevelCondition > exLevel) {
      return false;
    }
    if (item.equipedConditions) {
      for (var conditionIndex: any = item.equipedConditions.length; conditionIndex--;) {
        if (elementList.includes(item.equipedConditions[conditionIndex] as string)) {
          return false;
        } else {
          if (!typeCombination.includes(item.equipedConditions[conditionIndex] as string)) {
            return false;
          }
        }
      }
    }
    return true;
  }

  findBestBuildForCombination(
    index: number,
    build: Slot[],
    typeCombination: (string | null)[],
    dataWithConditionItems: Record<string, any>,
    fixedItems: Slot[],
    elementBasedSkills: Slot[],
    itemBasedSkills: Slot[],
    alreadyTriedGroupIds: any[] = [],
  ) {
    // no build of this branch can beat the best one (strictly: an equal value could still win with more free slots or HP)
    if (index >= this.firstCutSlot && index < VISION_CARD_SLOT) {
      const best = this.bestValue();
      if (
        best > -Infinity &&
        this.upperBound(
          index,
          build,
          typeCombination,
          dataWithConditionItems,
          fixedItems,
          elementBasedSkills,
          itemBasedSkills,
        ) < best
      ) {
        return;
      }
    }
    let restorePool;
    let savedItemPools;
    if (index == 2) {
      savedItemPools = [];
      savedItemPools.push(dataWithConditionItems[typeCombination[2]!]);
      savedItemPools.push(dataWithConditionItems[typeCombination[3]!]);
      savedItemPools.push(dataWithConditionItems[typeCombination[4]!]);
      savedItemPools.push(dataWithConditionItems[typeCombination[MATERIA_SLOTS[0]]!]);
      // weapon set, try elemental based skills
      for (var skillIndex: any = elementBasedSkills.length; skillIndex--;) {
        if (build.includes(elementBasedSkills[skillIndex])) {
          if (!areConditionOK(elementBasedSkills[skillIndex]!, build)) {
            build.splice(build.indexOf(elementBasedSkills[skillIndex]), 1);
          }
        } else {
          if (areConditionOK(elementBasedSkills[skillIndex]!, build)) {
            build.push(elementBasedSkills[skillIndex]);
          }
        }
      }
      // Try to see if elemental items are activated
      let activatedItemsByType: Record<string, ItemEntry[]> = {};
      let activatedItemIds: any[] = [];
      [build[0], build[1]].forEach((buildItem) => {
        if (buildItem && buildItem.element) {
          buildItem.element.forEach((element: string) => {
            if (this.itemConditionalElements[element]) {
              this.itemConditionalElements[element].forEach((entry: ItemEntry) => {
                if (!activatedItemIds.includes(entry.item.id)) {
                  if (!activatedItemsByType[entry.item.type!]) {
                    activatedItemsByType[entry.item.type!] = [];
                  }
                  activatedItemsByType[entry.item.type!].push(entry);
                  activatedItemIds.push(entry.item.id);
                }
              });
            }
          });
        }
      });
      if (Object.keys(activatedItemsByType).length > 0) {
        Object.keys(activatedItemsByType).forEach((type) => {
          restorePool = true;
          if (dataWithConditionItems[type]) {
            dataWithConditionItems[type] = dataWithConditionItems[type].clone();
            dataWithConditionItems[type].addItems(activatedItemsByType[type]);
            dataWithConditionItems[type].prepare();
          }
        });
      }
    }
    if (
      index == 0 ||
      (index == 1 && typeCombination[0] !== typeCombination[1]) ||
      index == 2 ||
      index == 3 ||
      index == 4 ||
      index == MATERIA_SLOTS[0]
    ) {
      alreadyTriedGroupIds = [];
    }

    if (fixedItems[index]) {
      this.tryItem(
        index,
        build,
        typeCombination,
        dataWithConditionItems,
        fixedItems[index],
        fixedItems,
        elementBasedSkills,
        itemBasedSkills,
        alreadyTriedGroupIds,
      );
    } else {
      if (typeCombination[index]) {
        let itemPool = dataWithConditionItems[typeCombination[index]];
        var foundAnItem: any = false;
        for (var i: any = itemPool.keptItems.length; i--;) {
          if (itemPool.keptItems[i].active && !alreadyTriedGroupIds.includes(itemPool.keptItems[i].id)) {
            foundAnItem = true;
            if (!this.isMyNode(index)) {
              alreadyTriedGroupIds.push(itemPool.keptItems[i].id); // as if tried: the deeper slots skip it the same
              continue;
            }
            var item: any = itemPool.take(i);
            this.tryItem(
              index,
              build,
              typeCombination,
              dataWithConditionItems,
              item,
              fixedItems,
              elementBasedSkills,
              itemBasedSkills,
              alreadyTriedGroupIds.slice(),
            );
            itemPool.putBack(i);
            alreadyTriedGroupIds.push(itemPool.keptItems[i].id);
          }
        }

        if (!foundAnItem && this.isMyNode(index)) {
          this.tryItem(
            index,
            build,
            typeCombination,
            dataWithConditionItems,
            { name: 'Any ' + typeCombination[index], type: typeCombination[index], placeHolder: true },
            fixedItems,
            elementBasedSkills,
            itemBasedSkills,
            alreadyTriedGroupIds,
          );
        }
      } else {
        this.tryItem(
          index,
          build,
          typeCombination,
          dataWithConditionItems,
          null,
          fixedItems,
          elementBasedSkills,
          itemBasedSkills,
          alreadyTriedGroupIds,
        );
      }
    }
    if (restorePool) {
      build[index] = null;
      dataWithConditionItems[typeCombination[2]!] = savedItemPools![0];
      dataWithConditionItems[typeCombination[3]!] = savedItemPools![1];
      dataWithConditionItems[typeCombination[4]!] = savedItemPools![2];
      dataWithConditionItems[typeCombination[MATERIA_SLOTS[0]]!] = savedItemPools![3];
    }
  }

  tryItem(
    index: number,
    build: Slot[],
    typeCombination: (string | null)[],
    dataWithConditionItems: Record<string, any>,
    item: Slot,
    fixedItems: Slot[],
    elementBasedSkills: Slot[],
    itemBasedSkills: Slot[],
    alreadyTriedGroupIds: number[],
  ) {
    if (index == 0 && item && isTwoHanded(item) && typeCombination[1]) {
      return; // Two handed weapon only accepted on DH builds
    }
    if (index == 1 && !item && typeCombination[1]) {
      return; // don't accept null second hand in DW builds
    }
    build[index] = item;
    if (index == VISION_CARD_SLOT) {
      for (var fixedItemIndex: any = 0; fixedItemIndex <= VISION_CARD_SLOT; fixedItemIndex++) {
        if (this.needsBestVersion(fixedItems[fixedItemIndex])) {
          build[fixedItemIndex] = findBestItemVersion(
            build,
            fixedItems[fixedItemIndex],
            this.allItemVersions,
            this._unitBuild.unit,
            this.itemEnchantments,
          );
        }
      }
      // the EX ability slot is not part of the type combinations: tried here, after the vision card
      for (const exAbility of this.exAbilitiesToTry(fixedItems)) {
        build[EX_ABILITY_SLOT] = exAbility;
        this.tryItemBasedSkillsAndEspers(build, fixedItems, itemBasedSkills);
      }
    } else {
      this.findBestBuildForCombination(
        index + 1,
        build,
        typeCombination,
        dataWithConditionItems,
        fixedItems,
        elementBasedSkills,
        itemBasedSkills,
        alreadyTriedGroupIds,
      );
    }
  }

  /** The pinned EX ability, else every kept one of the pool (none for a unit without the slot: not NV+; `equipable` is not
   * computed in the Web Worker). */
  exAbilitiesToTry(fixedItems: Slot[]): Slot[] {
    if (fixedItems[EX_ABILITY_SLOT]) return [fixedItems[EX_ABILITY_SLOT]];
    if (!this._unitBuild.unit.nvPlus) return [null];
    const kept = (this.dataByType.exAbility ?? [])
      .map((entry: ItemEntry) => entry.item)
      .filter((item: BuildItem) => !item.placeHolder);
    return kept.length ? kept : [null];
  }

  tryItemBasedSkillsAndEspers(build: Slot[], fixedItems: Slot[], itemBasedSkills: Slot[]) {
    // all set, try item based skills
    if (itemBasedSkills.length > 0) {
      for (var skillIndex: any = itemBasedSkills.length; skillIndex--;) {
        if (build.includes(itemBasedSkills[skillIndex])) {
          if (!areConditionOK(itemBasedSkills[skillIndex]!, build)) {
            build.splice(build.indexOf(itemBasedSkills[skillIndex]), 1);
          }
        } else if (areConditionOK(itemBasedSkills[skillIndex]!, build)) {
          build.push(itemBasedSkills[skillIndex]);
        }
      }
    }
    if (fixedItems[ESPER_SLOT]) {
      this.tryEsper(build, fixedItems[ESPER_SLOT], fixedItems);
    } else {
      if (this.selectedEspers.length > 0) {
        for (var esperIndex: any = 0, len = this.selectedEspers.length; esperIndex < len; esperIndex++) {
          this.tryEsper(build, this.selectedEspers[esperIndex], fixedItems);
        }
      } else {
        this.tryEsper(build, null, fixedItems);
      }
    }
  }

  tryEsper(build: Slot[], esper: Slot, fixedItems: Slot[]) {
    build[ESPER_SLOT] = esper;

    var value: any = calculateBuildValueWithFormula(
      build,
      this._unitBuild,
      this.enemyStats,
      this._unitBuild.formula,
      this.goalVariation,
    );
    if (
      (value != -1 && this._unitBuild.buildValue[this.goalVariation] == -1) ||
      value[this.goalVariation] > this._unitBuild.buildValue[this.goalVariation]
    ) {
      const trial = build.slice(); // the slots freed stay out of the build the search goes on with
      var slotsRemoved: any = this.tryLessSlots(trial, value, this._unitBuild.fixedItems, fixedItems);

      this.keepBuild(trial, value);
      this._unitBuild.freeSlots = slotsRemoved;
      this.betterBuildFoundCallback(this._unitBuild.build, this._unitBuild.buildValue, slotsRemoved);
    } else if (
      (value != -1 && this._unitBuild.buildValue[this.goalVariation] == -1) ||
      value[this.goalVariation] == this._unitBuild.buildValue[this.goalVariation]
    ) {
      const trial = build.slice();
      var slotsRemoved: any = this.tryLessSlots(trial, value, this._unitBuild.fixedItems, fixedItems);

      if (slotsRemoved > this._unitBuild.freeSlots) {
        this.keepBuild(trial, value);
        this.betterBuildFoundCallback(this._unitBuild.build, this._unitBuild.buildValue, slotsRemoved);
      } else {
        var hpOld: any = calculateStatValue(this._unitBuild.build, 'hp', this._unitBuild);
        var hpNew: any = calculateStatValue(trial, 'hp', this._unitBuild);
        if (hpNew.total > hpOld.total) {
          this.keepBuild(trial, value);
          this.betterBuildFoundCallback(this._unitBuild.build, this._unitBuild.buildValue, slotsRemoved);
        }
      }
    }
    this.buildCounter++;
    if (this.buildCounter >= 5000) {
      this.buildCounterUpdateCallback(this.buildCounter);
      this.buildCounter = 0;
    }
  }

  // Keeps the build as the best one found, with the weapons swapped when the calculation asks for it
  keepBuild(build: Slot[], value: any) {
    this._unitBuild.build = build.slice();
    if (value.switchWeapons) {
      var tmp: any = this._unitBuild.build[0];
      this._unitBuild.build[0] = this._unitBuild.build[1];
      this._unitBuild.build[1] = tmp;
    }
    this._unitBuild.buildValue = value;
  }

  tryLessSlots(build: Slot[], value: any, alreadyfixedItems: Slot[], forcedItems: Slot[]) {
    var slotToRemove: any = MATERIA_SLOTS[MATERIA_SLOTS.length - 1];
    var slotsRemoved: any = this.freeExAbilitySlot(build, value, alreadyfixedItems, forcedItems) ? 1 : 0;
    slotToRemoveLoop: while (slotToRemove >= MATERIA_SLOTS[0]) {
      if (!build[slotToRemove]) {
        slotToRemove--;
        slotsRemoved++;
        continue;
      }
      if (alreadyfixedItems[slotToRemove] || forcedItems[slotToRemove]) {
        slotToRemove--;
        continue;
      }
      if (this.desirableItemIds.includes(build[slotToRemove]!.id)) {
        slotToRemove--;
        continue slotToRemoveLoop;
      }
      var removedItem: any = build[slotToRemove];
      build[slotToRemove] = null;

      var testValue: any = calculateBuildValueWithFormula(
        build,
        this._unitBuild,
        this.enemyStats,
        this._unitBuild.formula,
        this.goalVariation,
      );
      if (testValue[this.goalVariation] >= value[this.goalVariation]) {
        slotToRemove--;
        slotsRemoved++;
      } else {
        build[slotToRemove] = removedItem;
        slotToRemove = -1;
      }
    }
    return slotsRemoved;
  }

  /** Whether the EX ability slot is free, or its EX ability can go without lowering the value (it is then removed). */
  freeExAbilitySlot(build: Slot[], value: any, alreadyfixedItems: Slot[], forcedItems: Slot[]): boolean {
    if (!this._unitBuild.unit.nvPlus) return false;
    const exAbility = build[EX_ABILITY_SLOT];
    if (!exAbility) return true;
    if (
      alreadyfixedItems[EX_ABILITY_SLOT] ||
      forcedItems[EX_ABILITY_SLOT] ||
      this.desirableItemIds.includes(exAbility.id)
    ) {
      return false;
    }
    build[EX_ABILITY_SLOT] = null;
    const testValue: any = calculateBuildValueWithFormula(
      build,
      this._unitBuild,
      this.enemyStats,
      this._unitBuild.formula,
      this.goalVariation,
    );
    if (testValue[this.goalVariation] >= value[this.goalVariation]) return true;
    build[EX_ABILITY_SLOT] = exAbility;
    return false;
  }
}
