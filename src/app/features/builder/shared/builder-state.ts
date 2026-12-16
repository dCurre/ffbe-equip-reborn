import { EQUIPPED_SLOT_COUNT } from '../../../../core/builder/slots';
import { computed, linkedSignal, signal, type WritableSignal } from '@angular/core';
import { areConditionOK } from '../../../../core/builder/item-conditions';
import { UnitBuild } from '../../../../core/builder/unit-build';
import type { BuildItem, Formula, StatValues } from '../../../../core/builder/build-types';
import type { LimitBurst, OwnSkill } from '../../../../core/skill-data';
import { learnedSkills, type SkillUnit } from '../../unit-search/unit-search-model';
import { SUMMON_PREFIX } from '../../espers/esper-model';
import { typeList } from '../../../../core/constants/item-types';
import { is7StarOrNV, maxLevelByRarity } from '../../../../core/constants/unit-restrictions';
import { compareUnitNames, type UnitData } from '../../../game/models/unit.model';
import { copiesByRarity } from '../../units/unit-model';
import { hasStack } from '../../../../core/formula/formula-queries';
import type { UnitCopyStats } from '../../../../core/inventory-data';
import type { OwnedUnit } from '../../../shared/services/inventory';
import { ServerContext } from '../../../shared/services/server-context';
import { int, readGoal, syncBaseValues, updateGoal } from './build-inputs';
import { type LbTables, withLbLevel } from './lb-level';
import { GoalOption, goalOptions, type ItemSkill, multicastChoices, multicastEffect, replacedLb, withItemSkills } from './goal';
import { OptimizerRunner } from './optimizer-runner';
import { savedUnitFilters } from './unit-list-filters';
import { blankEnemy, EnemyInfo } from './enemy';

export type EquipmentSource = 'all' | 'global' | 'owned' | 'shop';

/** A unit of `unitsWithPassives.json` (the data the builder works on). */
export interface BuilderUnit extends UnitData {
  skills: BuildItem[];
  enhancements?: { name: string; levels: BuildItem[][] }[];
  enhancementLevels?: number[];
  /** the unit at a lower rarity (`1_form` … `7_form`), chosen in the list with the `-<rarity>` suffix */
  [form: `${number}_form`]: BuilderUnit | undefined;
  /** on a form: the LB of its rarity (the unit file has the one of the max rarity) */
  lb?: LimitBurst;
  /** set on those forms */
  sixStarForm?: boolean;
  sevenStarForm?: boolean;
  exAwakening?: StatValues[];
  materiaSlots?: number;
  mitigation?: { physical: number; magical: number };
  categories?: string[];
  /** what the unit gives to the team as its leader */
  /** id in `leaderSkills.json` */
  leaderSkill?: string;
}

/**
 * Everything the page shows about ONE unit being built: the build, the inputs of the unit, the goal, the enemy and the options.
 * The core object `build` changes in place: `tick` tells the signals that it did.
 */
export class BuilderState {
  /** The data of the game: the tabs of the page share it. */
  readonly units: WritableSignal<Record<string, BuilderUnit>>;
  readonly unitsWithSkills: Map<string, SkillUnit>;

  readonly build = signal<UnitBuild>(new UnitBuild());
  readonly tick = signal(0);
  readonly unitId = signal('');
  private readonly savedFilters = savedUnitFilters();
  readonly onlyNvUnits = signal(this.savedFilters.onlyNvUnits);
  /** Only the NV+ units (the ones with the EX slot): a unit list of its own, without the plain NV copy of each. */
  readonly onlyNvPlusUnits = signal(this.savedFilters.onlyNvPlusUnits);
  readonly onlyOwnedUnits = signal(this.savedFilters.onlyOwnedUnits);
  readonly level = signal('120');
  readonly exLevel = signal('3');
  readonly overLevel = signal('0');
  /** the level of the LB; empty: its maximum */
  readonly lbLevel = signal('');
  readonly lbTables = signal<LbTables>({});
  readonly pots = signal<Record<string, string>>({});
  readonly buffs = signal<Record<string, string>>({});
  readonly lbFillRate = signal('');
  readonly lbShards = signal('');
  readonly mitigations = signal({ physical: '', magical: '', global: '' });
  readonly drawAttacks = signal('');
  readonly lbDamage = signal('');
  readonly stack = signal('');
  readonly killerBuffs = signal<Record<string, { physical: string; magical: string }>>({});
  readonly elementBuffs = signal<Record<string, string>>({});
  readonly innateElements = signal<readonly string[]>([]);

  // --- The goal ---
  readonly goalChoice = signal('physicalDamage');
  readonly multicastSelection = signal<string[]>([]);
  readonly chainMultiplier = signal('');
  readonly forcedElements = signal<readonly string[]>([]);
  readonly ailmentImmunities = signal<readonly string[]>([]);
  readonly goalResists = signal<Record<string, string>>({});
  readonly various = signal<readonly string[]>([]);
  readonly goalVariation = signal('avg');
  readonly customFormula = signal<Formula | null>(null);

  // --- The enemy: one for the whole page, shared by every tab (set in the constructor) ---
  readonly races: WritableSignal<readonly string[]>;
  readonly monsterInfo: WritableSignal<EnemyInfo | null>;
  readonly monster: WritableSignal<{ atk: string; mag: string; def: string; spr: string }>;
  readonly monsterBreaks: WritableSignal<Record<string, string>>;
  readonly monsterBuffs: WritableSignal<Record<string, string>>;
  /** a battle with morale (Clash of Wills): the leader skills of the team give their morale boosts. The tabs share it. */
  readonly morale: WritableSignal<boolean>;
  /** the reworked skills and items used with their values before the rework (ids). The tabs share it. */
  readonly legacy: WritableSignal<readonly string[]>;
  /** this tab holds the leader of the team (the page keeps only one: the first one marked) */
  readonly leader = signal(false);
  /** A stat that cannot be broken keeps its break at 0. */
  readonly monsterBreakability: WritableSignal<Record<string, boolean>>;
  readonly monsterResists: WritableSignal<Record<string, string>>;
  /** the damage resistances of the enemy, in percent */
  readonly monsterDamageResists: WritableSignal<{ physical: string; magical: string }>;
  /** The imperils of the elements and of the weapons (they share the record of the core). */
  readonly monsterImperils: WritableSignal<Record<string, string>>;
  readonly monsterAttackFormula: WritableSignal<Formula>;

  // --- The options ---
  readonly source = signal<EquipmentSource>('all');
  readonly forceDoubleHand = signal(false);
  readonly forceDualWield = signal(false);
  readonly tryEquipSources = signal(false);
  readonly tryReduceOvercap = signal(false);
  /** the stat that gets the room freed by the reduced overcap */
  readonly reduceOvercapStat = signal('hp');
  readonly forceTmrAbility = signal(false);
  readonly useElementConditionedMateria = signal(false);
  readonly defaultVisionCardLevel = signal('10');
  readonly excludeEvent = signal(false);
  readonly excludeTmr5 = signal(false);
  readonly excludePremium = signal(false);
  readonly excludeStmr = signal(false);
  readonly includeTmrOfOwnedUnits = signal(false);
  readonly includeTmrMoogles = signal(false);
  readonly includeFarmableStmr = signal(false);
  readonly includeTrialRewards = signal(false);
  readonly includeChocoboItems = signal(false);
  readonly includeEasyItems = signal(false);
  readonly workerCount = signal(OptimizerRunner.defaultWorkerCount());
  readonly excluded = signal<string[]>(['409009000']);
  readonly included = signal<string[]>([]);
  readonly message = signal('');

  // --- What follows from them ---
  readonly unitOptions;
  /** the filter of the owned units can be used: the inventory is there */
  readonly hasOwnedUnits;
  // the build changes in place (the Brave Shift swaps its unit): the same object must still wake what reads it
  readonly current = computed(
    () => {
      this.tick();
      const build = this.build();
      return build.unit ? build : null;
    },
    { equal: () => false },
  );
  readonly unit = computed<BuilderUnit | null>(() => (this.current()?.unit as BuilderUnit | undefined) ?? null);
  readonly hasBraveShift = computed(() => !!this.current()?.hasBraveShift());
  readonly unitWithSkills = computed(() => {
    this.tick();
    const unit = this.unit();
    const skills = unit ? this.unitsWithSkills.get(unit.id.toString()) : null;
    const rarity = Number(unit?.max_rarity);
    const isForm = unit?.max_rarity !== this.units()[unit?.id ?? '']?.max_rarity;
    const lbLevel = int(this.lbLevel());
    const tables = this.lbTables();
    if (!skills || !unit) return skills;
    if (!isForm && !(rarity <= 6)) return withLbLevel(skills, lbLevel, tables);
    // a form under the max rarity or a unit up to 6★: the LB of its rarity, and only the skills learned up to it and
    // its level (some files tag NV skills 5★ at level 120: never learned at 5★)
    const level = this.current()?.level || maxLevelByRarity[unit.max_rarity];
    const form = { ...skills, lb: unit.lb ?? skills.lb, ...learnedSkills(skills, rarity, level) };
    return withLbLevel(form, lbLevel, tables);
  });
  /**
   * The abilities the items of the build give, that the unit has not of its own. Read again only when no search runs (the
   * build of a search changes at each better one).
   */
  readonly itemSkills = linkedSignal<{ build: UnitBuild | null; searching: boolean }, ItemSkill[]>({
    source: () => ({ build: this.current(), searching: this.searching() }),
    computation: ({ build, searching }, previous) => {
      if (searching && previous) return previous.value;
      const unit = this.unitWithSkills();
      const own = new Set([...(unit?.actives ?? []), ...(unit?.magics ?? [])].map((skill) => skill.id));
      const found = new Map<string, ItemSkill>();
      for (const item of build?.build ?? []) {
        for (const skill of item?.skills ?? []) {
          const id = String(skill.id);
          if (!own.has(id))
            found.set(id, {
              skill: { ...skill, id },
              kind: id.startsWith(SUMMON_PREFIX)
                ? 'summon'
                : item!.type === 'materia' || item!.type === 'esper'
                  ? item!.type
                  : 'equip',
            } as ItemSkill);
        }
      }
      return [...found.values()];
    },
  });
  /** The unit as the goal reads it: its skills and those of its items (a Dualcast casts their magics). */
  readonly goalUnit = computed(() => {
    const unit = this.unitWithSkills();
    return unit && withItemSkills(unit, this.itemSkills());
  });
  readonly goalOptions = computed<GoalOption[]>(() => {
    this.tick();
    const unit = this.unitWithSkills();
    // the level says which LB the unit has (a passive learned at a level replaces it)
    return unit ? goalOptions(unit, this.current()?.level || Infinity, this.itemSkills()) : [];
  });
  readonly multicastTimes = computed(() => {
    const choice = this.goalChoice();
    const unit = this.goalUnit();
    if (!unit || !choice.startsWith('MULTICAST_')) return [];
    const times =
      multicastEffect(unit.actives.concat(unit.passives).find((s) => s.id === choice.substring(10))!)?.time ?? 0;
    return Array.from({ length: times }, (_, i) => i);
  });
  readonly multicastOptions = computed(() => {
    const choice = this.goalChoice();
    const unit = this.goalUnit();
    if (!unit || !choice.startsWith('MULTICAST_')) return [];
    return multicastChoices(unit, choice.substring(10)).map((skill) => ({ id: `SKILL_${skill.id}`, name: skill.name }));
  });
  /** Every unit has a level: 101 to 120 (130 NV+) for 7★ and NV, from 1 to the top of its rarity under them. */
  readonly showLevel = computed(() => !!this.unit());
  /** The over levels (Emperor Gigantuar) are for the 7★ and NV units at their maximum level. */
  readonly showOverLevel = computed(() => {
    const unit = this.unit();
    return !!unit && is7StarOrNV(unit);
  });
  /** The levels of the LB the unit uses (0: they are not known). */
  readonly lbLevels = computed(() => {
    const unit = this.unitWithSkills();
    if (!unit) return 0;
    const lb = replacedLb(unit) ?? unit.lb;
    return this.lbTables()[lb.id ?? '']?.levels ?? 0;
  });
  readonly showExLevel = computed(() => {
    const unit = this.unit();
    return this.showLevel() && unit!.max_rarity === 'NV' && !unit!.sevenStarForm;
  });
  readonly equipable = computed(() => {
    this.tick();
    const unit = this.unit();
    const banned = this.build().bannedEquipableTypes ?? [];
    // all the slots of the old page; the ones the unit can't use stay dimmed
    // the arrow of the old page: a skill of the unit that works when equipped with that type
    const boosted: unknown[] = (this.build().unit?.skills ?? []).flatMap((skill) => skill.equipedConditions ?? []);
    return unit
      ? typeList
          .filter((type) => type !== 'accessory' && type !== 'visionCard')
          .map((type) => ({
            type,
            usable: unit.equip.includes(type),
            banned: banned.includes(type),
            boosted: boosted.includes(type),
          }))
      : [];
  });
  readonly showStack = computed(() => {
    this.tick();
    const formula = this.build().formula;
    return !!formula && hasStack(formula);
  });

  /** `ownedUnits`: the units of the inventory of the user, null when there is none (not logged in). */
  constructor(
    serverContext: ServerContext,
    sharedWith?: BuilderState,
    private readonly ownedUnits: () => Record<string, OwnedUnit> | null = () => null,
    /** the optimizer is looking for a build of this tab */
    private readonly searching: () => boolean = () => false,
  ) {
    this.units = sharedWith?.units ?? signal({});
    const blank = blankEnemy();
    this.races = sharedWith?.races ?? signal(blank.races);
    this.monsterInfo = sharedWith?.monsterInfo ?? signal(blank.monsterInfo);
    this.monster = sharedWith?.monster ?? signal(blank.monster);
    this.monsterBreaks = sharedWith?.monsterBreaks ?? signal(blank.monsterBreaks);
    this.monsterBuffs = sharedWith?.monsterBuffs ?? signal(blank.monsterBuffs);
    this.morale = sharedWith?.morale ?? signal(blank.morale);
    this.legacy = sharedWith?.legacy ?? signal<readonly string[]>([]);
    this.monsterBreakability = sharedWith?.monsterBreakability ?? signal(blank.monsterBreakability);
    this.monsterResists = sharedWith?.monsterResists ?? signal(blank.monsterResists);
    this.monsterDamageResists = sharedWith?.monsterDamageResists ?? signal(blank.monsterDamageResists);
    this.monsterImperils = sharedWith?.monsterImperils ?? signal(blank.monsterImperils);
    this.monsterAttackFormula = sharedWith?.monsterAttackFormula ?? signal(blank.monsterAttackFormula);
    this.unitsWithSkills = sharedWith?.unitsWithSkills ?? new Map();
    this.hasOwnedUnits = computed(() => !!this.ownedUnits());
    this.unitOptions = computed(() => {
      const nvPlusOnly = this.onlyNvPlusUnits();
      const nvOnly = this.onlyNvUnits() || nvPlusOnly;
      const owned = this.onlyOwnedUnits() ? this.ownedUnits() : null;
      return Object.entries(this.units())
        .filter(([, unit]) => (!nvOnly || unit.max_rarity === 'NV') && (!nvPlusOnly || unit.nvPlus))
        .sort(([, a], [, b]) => compareUnitNames(a, b))
        .flatMap(([id, unit]) => {
          // the lower forms, highest first (the 7★ one only on an NV unit)
          const lower = [7, 6, 5, 4, 3, 2, 1].filter((rarity) => !nvOnly && unit[`${rarity}_form`]);
          let label = unit.name;
          if (lower.length && unit.max_rarity !== 'NV') label += ` ${unit.max_rarity}★ `;
          if (unit.max_rarity === 'NV' && unit['7_form']) label += ' NV ';
          if (unit.nvPlus) label = `${unit.name} NV+`; // the list has text only: no icon
          const alias = unit.jpname;
          // each line of the list with the test that says the inventory has the copy it stands for
          // a copy of exactly that rarity: a lower or higher one does not count
          const hasCopy = (mine: OwnedUnit, rarity: string): boolean =>
            copiesByRarity(unit, mine).some((copy) => copy.rarity === rarity && copy.count > 0);
          const options: [(mine: OwnedUnit) => boolean, { id: string; label: string; alias?: string }][] = [
            [(mine) => hasCopy(mine, unit.nvPlus ? 'NV+' : unit.max_rarity), { id, label, alias }],
          ];
          // an NV+ unit is also there as plain NV (level 120, no EX ability slot)
          if (unit.nvPlus && !nvPlusOnly)
            options.push([(mine) => hasCopy(mine, 'NV'), { id: `${id}-NV`, label: `${unit.name} NV`, alias }]);
          for (const rarity of lower)
            options.push([
              (mine) => hasCopy(mine, String(rarity)),
              { id: `${id}-${rarity}`, label: `${unit[`${rarity}_form`]!.name} ${rarity}★`, alias },
            ]);
          const records = owned ? this.ownedRecords(owned, id, unit) : [];
          return options
            .filter(([has]) => !owned || records.some((mine) => mine && has(mine)))
            .map(([, option]) => option);
        });
    });
  }

  /** A [JP] version (`variantOf`) is owned when the unit it is a version of is; a Brave Shift form with the other form. */
  private ownedRecords(owned: Record<string, OwnedUnit>, id: string, unit: BuilderUnit): (OwnedUnit | undefined)[] {
    const other = unit.braveShift ?? unit.braveShifted ?? '';
    return [owned[unit.variantOf ?? id], owned[this.units()[other]?.variantOf ?? other]];
  }

  /** The strongest copy the user has of a line of the unit list; undefined without "Only owned units" or its stats. */
  ownedCopy(listId: string): UnitCopyStats | undefined {
    const owned = this.onlyOwnedUnits() ? this.ownedUnits() : null;
    const suffix = /-(\d|NV)$/.exec(listId)?.[1];
    const id = suffix ? listId.slice(0, -suffix.length - 1) : listId;
    const unit = this.units()[id];
    if (!owned || !unit) return undefined;
    const rarity = suffix ?? (unit.nvPlus ? 'NV+' : unit.max_rarity);
    return this.ownedRecords(owned, id, unit).find((mine) => mine?.best?.[rarity])?.best![rarity];
  }

  /** The skills of the unit that the equipment makes active are part of the build (the old `recalculateApplicableSkills`). */
  recalculateApplicableSkills(): void {
    const build = this.build();
    if (!build.unit) return;
    build.build = (build.build ?? []).slice(0, EQUIPPED_SLOT_COUNT);
    for (let i = build.unit.skills.length; i--;) {
      const skill = build.unit.skills[i];
      if (areConditionOK(skill, build.build, build.level, build.exAwakeningLevel)) build.build.push(skill);
    }
  }

  /** Reads the inputs, and shows the current build again. */
  refresh(): void {
    if (this.build().unit) {
      // the attack of the enemy may have been changed in another tab
      this.build().monsterAttackFormula = this.monsterAttackFormula();
      syncBaseValues(this);
      // the ability of an item taken out of the build is no longer a goal (the build changed in place: the options must
      // see it before they are read)
      this.tick.update((n) => n + 1);
      updateGoal(this);
      readGoal(this);
    }
    this.tick.update((n) => n + 1);
  }
}
