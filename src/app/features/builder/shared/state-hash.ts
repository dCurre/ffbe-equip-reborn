import { ESPER_SLOT, ITEM_AND_VISION_CARD_SLOTS, VISION_CARD_SLOT } from '../../../../core/builder/slots';
import { baseStats, ailmentList, elementList, killerList, type BaseStat } from '../../../../core/constants/base-lists';
import type { CoreEsper, Slot } from '../../../../core/builder/build-types';
import type { UnitBuild } from '../../../../core/builder/unit-build';
import type { Rarity } from '../../../../core/constants/unit-restrictions';
import { esperNameById } from '../../../../core/constants/game-ids';
import { weaponList } from '../../../../core/constants/item-types';
import { weaponBaseDamageVariance } from '../../../../core/builder/damage/damage-data';
import { calculateStatValue, getEquipmentStatBonus } from '../../../../core/builder/stat-calculation';
import { hasDualWieldOrPartialDualWield, isTwoHanded } from '../../../../core/builder/item-values';
import { formulaToString } from '../../../../core/formula/formula-text';
import { encodeEsperLink, type EsperLinkFields } from '../../espers/esper-model';
import { STRINGS } from '../../../strings/en';
import type { BuilderUnit } from './builder-state';
import { UNIT_POTS } from '../../../../core/constants/stat-values';

/**
 * The data of a shared build link (the format of the old page, `version` 2): what is needed to rebuild the units, the enemy
 * and the equipment choices. The old page wrote the same JSON, so links stay compatible both ways. A link is read as it
 * comes (as the old page did): the types say what the page writes, not what a link checked to hold.
 */

/** An item of a unit: the weapons keep their type, attack and variance, the vision card its stats and level. */
export interface LinkItem extends Partial<Record<BaseStat, number>> {
  slot: number;
  id: string;
  pinned: boolean;
  icon?: string;
  name?: string;
  type?: string;
  atk?: number;
  damageVariance?: { min: number; max: number };
  level?: number;
}

/** The buffs entered for a unit. */
export interface LinkBuffs extends Partial<Record<BaseStat, number>> {
  lbFillRate?: number;
  mitigation?: { physical: number; magical: number; global: number };
  drawAttacks?: number;
  lbDamage?: number;
  killers?: { name: string; physical?: number; magical?: number }[];
  elements?: Record<string, number>;
}

/** The stats of the build the image export shows. */
export type CalculatedValues = Record<BaseStat, { value: number; bonus: number; flatStatBonus: number }> &
  Record<keyof typeof CALCULATED_VALUES, { value: number }> & {
    elementResists: Record<string, number>;
    ailmentResists: Record<string, number>;
    killers: Record<string, { physical: number; magical: number }>;
  };

/** A unit as the page writes it in a link (`nvPlus`: added for the image export). */
export interface SharedUnit {
  id: string;
  name: string;
  /** 6 and 7: a form under the max rarity */
  rarity: Rarity | number;
  enhancementLevels?: number[];
  goal: string;
  innateElements: string[];
  items: LinkItem[];
  itemEnchantments?: ((string | number)[] | null)[];
  esperId?: string;
  esperPinned?: boolean;
  /** an owned Esper, whole */
  esper?: CoreEsper;
  pots: Record<BaseStat, number>;
  maxPots: Record<BaseStat, number>;
  buffs: LinkBuffs;
  lbShardsPerTurn: number;
  stack?: number;
  level?: number;
  overLevel?: number;
  exAwakening?: number;
  lbLevel?: number;
  calculatedValues: CalculatedValues;
  braveShiftedUnit?: SharedUnit;
  nvPlus?: boolean;
}

/** A unit as a link holds it: the older formats miss fields, keep an item as its id (version 0) or the buffs apart. */
export interface LinkUnit extends Partial<Omit<SharedUnit, 'id' | 'rarity' | 'goal' | 'items' | 'buffs' | 'pots' | 'braveShiftedUnit'>> {
  id: string | number;
  rarity?: number | string;
  goal: string;
  items?: (LinkItem | string | null)[];
  buffs?: LinkBuffs;
  pots?: Partial<Record<BaseStat, number>>;
  braveShiftedUnit?: LinkUnit;
  mitigation?: LinkBuffs['mitigation'];
  drawAttacks?: number;
  lbDamage?: number;
}

/** The enemy of a link. */
export interface LinkMonster {
  races?: string[];
  atk?: number;
  mag?: number;
  def?: number;
  spr?: number;
  elementalResist?: Record<string, number>;
  breaks?: Record<string, number>;
  buffs?: Record<string, number>;
  breakability?: Record<string, boolean | number>;
  imperils?: Record<string, number>;
  damageResists?: Record<'physical' | 'magical', number>;
  attackFormula?: string;
  /** who the enemy is (`EnemyInfo`) */
  name?: string;
  icon?: string;
  offline?: boolean;
}

/** A whole link (and a saved team): `leader` is the position of the leader among the units, the first one without it. */
export interface LinkData {
  version?: number;
  units?: LinkUnit[];
  monster?: LinkMonster;
  itemSelector?: { mainSelector?: string; additionalFilters?: string[] };
  leader?: number;
  morale?: boolean;
  /** ids of the skills and items used with their old values */
  legacy?: string[];
}

/** The link data the page writes. */
export interface SharedData extends LinkData {
  version: 2;
  units: SharedUnit[];
}

/** The stats of the build that are kept as `calculatedValues` (the image export reads them). */
const CALCULATED_VALUES = {
  physicalEvasion: 'evade.physical',
  magicalEvasion: 'evade.magical',
  drawAttacks: 'drawAttacks',
  lbDamage: 'lbDamage',
  mpRefresh: 'mpRefresh',
  lbFillRate: 'lbFillRate',
  lbPerTurn: 'lbPerTurn',
  jumpDamage: 'jumpDamage',
  evoMag: 'evoMag',
  evokeDamageBoost: 'evokeDamageBoost.all',
} as const;

/** The item filters of the page that go in a link. */
export const ADDITIONAL_FILTERS = [
  'includeEasilyObtainableItems',
  'includeChocoboItems',
  'includeTMROfOwnedUnits',
  'includeTmrMoogles',
  'includeFarmableStmr',
  'includeTrialRewards',
  'exludeEvent',
  'excludePremium',
  'excludeTMR5',
  'excludeSTMR',
] as const;

function itemData(build: UnitBuild, index: number): LinkItem {
  const item = build.build[index]!;
  const data: LinkItem = {
    slot: index,
    id: item.id!,
    pinned: build.fixedItems[index] != null,
    icon: item.icon,
    name: item.name,
  };
  if (index === 0 || index === 1) {
    data.type = item.type;
    if (weaponList.includes(data.type!)) {
      data.atk = item.atk || 0;
      const variance =
        item.damageVariance ?? weaponBaseDamageVariance[isTwoHanded(item) ? '2h' : '1h'][item.type!];
      data.damageVariance = { min: variance.min, max: variance.max };
    }
  } else if (index === VISION_CARD_SLOT) {
    data.id = item.id!.split('-')[0];
    for (const stat of baseStats) data[stat] = item[stat] || 0;
    data.level = item.level;
  }
  return data;
}

/** The killers of the equipment, summed by race: `{ race: { physical, magical } }`. */
function killerTotals(items: Slot[]): Record<string, { physical: number; magical: number }> {
  const totals: Record<string, { physical: number; magical: number }> = {};
  for (const race of killerList) totals[race] = { physical: 0, magical: 0 };
  for (const item of items) {
    for (const killer of item?.killers ?? []) {
      const total = totals[killer.name];
      if (!total) continue;
      total.physical += killer.physical || 0;
      total.magical += killer.magical || 0;
    }
  }
  return totals;
}

/** The Esper page with the board of an owned Esper, without the account (`o`). */
function esperPageLink(esper: EsperLinkFields): string {
  const url = new URL('espers', document.baseURI);
  url.search = '?o';
  return `${url.href}#${encodeEsperLink(esper)}`;
}

/**
 * The Esper a link holds whole: an owned one (from the Esper page: it has `selectedSkills`) with the link of its board, or
 * one that came from a link or a saved team (its level, no nodes) as it came. A game Esper (no level) needs only its id.
 */
export function sharedEsper(original: CoreEsper | undefined): CoreEsper | undefined {
  if (original?.selectedSkills) {
    const { buildLink: _link, selectedSkills: _nodes, maxLevel: _max, skills: _skills, ...esper } = structuredClone(original);
    return { ...esper, resist: esper.resist ?? [], buildLink: esperPageLink(original as EsperLinkFields) };
  }
  if (original?.level) {
    // the abilities come back from the board link
    const { maxLevel: _max, skills: _skills, ...esper } = structuredClone(original);
    return { ...esper, resist: esper.resist ?? [] };
  }
  return undefined;
}

/** One unit of the link, from a build of the page. */
export function unitState(build: UnitBuild): SharedUnit {
  const data = build.unit!;
  // the stats are filled below
  const unit = {
    id: data.id,
    name: data.name,
    rarity: data.sixStarForm ? 6 : data.sevenStarForm ? 7 : data.max_rarity,
    enhancementLevels: data.enhancementLevels,
    goal: formulaToString(build.formula!),
    innateElements: [...(build.innateElements ?? [])],
    items: [] as LinkItem[],
  } as SharedUnit;
  const enchantments: ((string | number)[] | null)[] = [];
  const push = (index: number): void => {
    unit.items.push(itemData(build, index));
    enchantments.push(build.build[index]!.enhancements ?? null);
  };
  const equipped = (index: number): Slot => {
    const item = build.build[index];
    return item && !item.placeHolder && item.type !== 'unavailable' ? item : null;
  };
  // the items that allow the use of others come first, then the dual wield ones, then the rest
  for (const i of ITEM_AND_VISION_CARD_SLOTS) if (equipped(i)?.allowUseOf) push(i);
  for (const i of ITEM_AND_VISION_CARD_SLOTS)
    if (equipped(i) && !equipped(i)!.allowUseOf && hasDualWieldOrPartialDualWield(equipped(i)!)) push(i);
  for (const i of ITEM_AND_VISION_CARD_SLOTS) {
    const item = build.build[i];
    if (equipped(i) && !item!.allowUseOf && !hasDualWieldOrPartialDualWield(item!)) push(i);
    if (item?.placeHolder) unit.items.push({ slot: i, id: item.type!, pinned: false });
  }
  if (enchantments.some((e) => e)) unit.itemEnchantments = enchantments;
  const esperItem = build.build[ESPER_SLOT];
  if (esperItem) {
    unit.esperId = esperItem.name;
    unit.esperPinned = build.fixedItems[ESPER_SLOT] != null;
    const esper = sharedEsper(esperItem.originalEsper);
    if (esper) unit.esper = esper;
  }
  const values = build.baseValues;
  unit.pots = {} as SharedUnit['pots'];
  unit.maxPots = {} as SharedUnit['maxPots'];
  unit.buffs = {};
  for (const stat of baseStats) {
    unit.pots[stat] = values[stat]!.pots!;
    unit.maxPots[stat] = UNIT_POTS[stat];
    unit.buffs[stat] = values[stat]!.buff;
  }
  unit.buffs.lbFillRate = values.lbFillRate!.buff;
  unit.lbShardsPerTurn = values.lbFillRate!.total;
  unit.buffs.mitigation = {
    physical: values.mitigation!.physical,
    magical: values.mitigation!.magical,
    global: values.mitigation!.global,
  };
  unit.buffs.drawAttacks = values.drawAttacks || 0;
  unit.buffs.lbDamage = values.lbDamage || 0;
  if (values.killerBuffs) unit.buffs.killers = values.killerBuffs;
  if (values.elementBuffs) unit.buffs.elements = values.elementBuffs;
  if (values.currentStack) unit.stack = values.currentStack;
  if (build.level) unit.level = build.level;
  if (build.overLevel) unit.overLevel = build.overLevel;
  if (build.exAwakeningLevel && build.exAwakeningLevel >= 0) unit.exAwakening = build.exAwakeningLevel;

  // the stats are filled below
  const calculated = { elementResists: {}, ailmentResists: {}, killers: killerTotals(build.build) } as CalculatedValues;
  for (const stat of baseStats) {
    const value = calculateStatValue(build.build, stat, build);
    calculated[stat] = {
      value: Math.floor(value.total),
      bonus: Math.floor(value.bonusPercent),
      flatStatBonus: Math.floor((getEquipmentStatBonus(build.build, stat, false) - 1) * 100),
    };
  }
  for (const [name, stat] of Object.entries(CALCULATED_VALUES) as [keyof typeof CALCULATED_VALUES, string][]) {
    calculated[name] = { value: calculateStatValue(build.build, stat, build).total };
  }
  for (const element of elementList)
    calculated.elementResists[element] = calculateStatValue(build.build, `resist|${element}.percent`, build).total;
  for (const ailment of ailmentList)
    calculated.ailmentResists[ailment] = calculateStatValue(build.build, `resist|${ailment}.percent`, build).total;
  unit.calculatedValues = calculated;
  return unit;
}

/** The whole link data. `enemy` and `filters` come from the page. */
export function stateData(
  units: SharedUnit[],
  enemy: LinkMonster,
  mainSelector: string,
  filters: readonly string[],
): SharedData {
  return {
    version: 2,
    units,
    monster: enemy,
    itemSelector: { mainSelector, additionalFilters: [...filters] },
  };
}

/** A link of the format `[[unit, level, pots], [esper, rarity], [items], [IW upgrades]]`. */
export type ShortLink = [[number | string, number, number[]], [number | string, number?], (number | string | null)[], unknown?];

/** What a link of the format `[[unit, level, pots], [esper, rarity], [items], [IW upgrades]]` means. */
export function shortLinkToData(
  short: ShortLink,
  units: Record<string, BuilderUnit>,
): { data?: LinkData; error?: string; warning?: string } {
  const unitIdString = short[0][0].toString();
  const baseId = unitIdString.substring(0, unitIdString.length - 1);
  const rarity = unitIdString.substring(unitIdString.length - 1);
  let found: BuilderUnit | null = null;
  for (let i = 1; i <= 5; i++) if (units[baseId + i]) found = units[baseId + i];
  if (!found) return { error: STRINGS.stateHash.unknownUnit };
  const unit: LinkUnit = { id: found.id, goal: 'Maximize P_DAMAGE' };
  let warning: string | undefined;
  if (rarity !== '6' && String(found.max_rarity) !== rarity && !found[`${rarity}_form` as `${number}_form`]) {
    warning = STRINGS.stateHash.onlyMaxRarity;
    unit.rarity = found.max_rarity;
  } else {
    unit.rarity = rarity;
  }
  if (Number(unit.rarity) === 7) unit.level = short[0][1];
  unit.pots = Object.fromEntries(baseStats.map((stat, i) => [stat, short[0][2][i]]));
  unit.esperId = (esperNameById as Record<string, string>)[short[1][0]];
  unit.esperPinned = false;
  unit.items = short[2]
    .map((id, slot) => (id ? { id: id.toString(), slot, pinned: false } : null))
    .filter((item) => item);
  // short[3] (the IW upgrades) is not read: the old page tested `.size` on arrays, so it never applied them either
  return {
    data: {
      version: 2,
      units: [unit],
      itemSelector: { mainSelector: 'all', additionalFilters: [] },
    },
    warning,
  };
}

/** A link of the oldest format: one unit, flat fields, and the item filters by name. */
export interface OldLink extends Partial<Record<(typeof ADDITIONAL_FILTERS)[number], boolean>> {
  unit: string;
  rarity?: number | string;
  goal: string;
  customFormula?: string;
  innateElements?: string[];
  fixedItems?: (string | null)[];
  esper?: string;
  pots?: Partial<Record<BaseStat, number>>;
  buff?: LinkBuffs;
  lbShardsPerTurn?: number;
  mitigation?: LinkBuffs['mitigation'];
  enemyRaces?: string[];
  enemyResists?: Record<string, number>;
  monsterDef?: number;
  monsterSpr?: number;
  equipmentToUse?: string;
}

/** What a link of the oldest format (one unit, flat fields) means. */
export function oldLinkToData(old: OldLink, goalFormula: (goal: string) => string): LinkData {
  const unit: LinkUnit = {
    id: old.unit,
    rarity: old.rarity,
    goal: old.goal === 'custom' ? old.customFormula! : goalFormula(old.goal),
    innateElements: old.innateElements,
    items: old.fixedItems,
    esperId: old.esper,
    pots: old.pots,
    buffs: old.buff,
    lbShardsPerTurn: old.lbShardsPerTurn,
    mitigation: old.mitigation,
  };
  const additionalFilters = ADDITIONAL_FILTERS.filter(
    (name) => name !== 'includeEasilyObtainableItems' && name !== 'includeChocoboItems' && old[name],
  );
  return {
    units: [unit],
    monster: {
      races: old.enemyRaces,
      elementalResist: old.enemyResists,
      def: old.monsterDef,
      spr: old.monsterSpr,
      breaks: { atk: 0, def: 0, mag: 0, spr: 0 },
      buffs: { atk: 0, def: 0, mag: 0, spr: 0 },
      breakability: { atk: true, def: true, mag: true, spr: true },
    },
    itemSelector: { mainSelector: old.equipmentToUse, additionalFilters },
  };
}
