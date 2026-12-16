import { elementList } from '../../../core/constants/base-lists';
import type { Effect, OwnSkill, SearchData, SkillEntry } from '../../../core/skill-data';
import type { Rarity } from '../../../core/constants/unit-restrictions';
import type { OwnedUnit } from '../../shared/services/inventory';
import { copiesByRarity, GameUnit } from '../units/unit-model';
import { baseName, latestUpgrades, upgradeLevel } from './latest-upgrades';
import { prepareUnitSearch, SearchContext, SearchUnit, SkillUnit, unitAtForm } from './unit-search-model';
import type { LimitBurst } from '../../../core/skill-data';

/** What only the Builder data (`unitsWithPassives.json`) has of each lower rarity: its LB and its resistances. */
export type BuilderForms = Record<string, Record<string, { lb?: LimitBurst; skills?: Effect[] }>>;

/** The unit at a lower rarity (`unitAtForm`) with them: the `innate` of the max rarity is not its own. */
export function withFormData(unit: SkillUnit, forms: BuilderForms): SkillUnit {
  const form = forms[unit.id]?.[`${unit.max_rarity}_form`];
  if (!form) return unit;
  const formResist = (form.skills ?? []).flatMap((skill) => skill.resist ?? []);
  return { ...unit, lb: form.lb ?? unit.lb, innate: undefined, formResist } as SkillUnit;
}

/** The highest rarity the user has a copy of; undefined when the inventory does not say. */
export function ownedForm(
  unit: SkillUnit,
  nvPlus: boolean,
  records: (OwnedUnit | undefined)[],
): Rarity | 'NV+' | undefined {
  const rarities = records.flatMap((mine) =>
    mine ? copiesByRarity({ ...unit, nvPlus } as unknown as GameUnit, mine).filter((copy) => copy.count > 0) : [],
  );
  const found = rarities.map((copy) => copy.rarity);
  return (['1', '2', '3', '4', '5', '6', '7', 'NV', 'NV+'] as const).filter((rarity) => found.includes(rarity)).pop();
}

/**
 * The unit without the enhancement levels above the ones owned (`ids`: the skills the user's copy is at), which go to
 * `locked`; the same unit when it has them all.
 */
export function lockUpgrades(unit: SkillUnit, ids: ReadonlySet<string>): SkillUnit {
  const enhanceable = new Set((unit as SkillUnit & { enhancementSkills?: string[] }).enhancementSkills);
  const all = [...unit.actives, ...unit.passives, ...unit.magics];
  const owned = new Map<string, number>();
  for (const skill of all)
    if (ids.has(String(skill.id))) owned.set(baseName(skill), Math.max(upgradeLevel(skill), owned.get(baseName(skill)) ?? 0));
  const lockedIds = new Set(
    all
      .filter((skill) => enhanceable.has(baseName(skill)) && upgradeLevel(skill) > (owned.get(baseName(skill)) ?? 0))
      .map((skill) => String(skill.id)),
  );
  // a skill only an upgrade the user does not have gives
  for (const skill of all)
    if (skill.rarity === undefined && skill.unlockedBy?.every((id) => lockedIds.has(String(id))))
      lockedIds.add(String(skill.id));
  if (!lockedIds.size) return unit;
  const split = (skills: OwnSkill[], locked: boolean): OwnSkill[] =>
    skills.filter((skill) => lockedIds.has(String(skill.id)) === locked);
  return {
    ...unit,
    actives: split(unit.actives, false),
    passives: split(unit.passives, false),
    magics: split(unit.magics, false),
    locked: {
      actives: split(unit.actives, true),
      passives: split(unit.passives, true),
      magics: split(unit.magics, true),
    },
  };
}

/**
 * The context with every owned unit as the user has it: under its max rarity, with the skills, LB and search data of
 * the owned one, and the enhancements the save says. `maxRarity` of the search data stays, so the rarity filter keeps its meaning.
 */
export function atOwnedRank(context: SearchContext, forms: BuilderForms): SearchContext {
  const lowered: Record<string, SkillUnit> = {};
  const searchUnits = context.searchUnits.map((searchUnit) => {
    const unit = context.units[searchUnit.id];
    if (!unit || !context.released[unit.id]) return searchUnit;
    // the same copies `isOwnedUnit` accepts: of the unit, or of the one it was brave shifted from
    const records = [unit.id, unit.braveShifted]
      .filter((id): id is string => !!id)
      .map((id) => context.owned?.[context.units[id]?.variantOf ?? id] as OwnedUnit | undefined);
    const owned = ownedForm(unit, !!searchUnit.nvPlus, records);
    if (!owned) return searchUnit;
    // NV and NV+ have the same skills: only the label and the Builder tell them apart
    const plain = owned === 'NV' && searchUnit.nvPlus ? { plainNv: true } : undefined;
    const form = owned === 'NV+' ? 'NV' : owned;
    let shown = unit;
    if (form !== unit.max_rarity) shown = withFormData(unitAtForm(unit, form), forms);
    // only a save file says the enhancements: without them they all count
    const enhanced = records.map((mine) => mine?.best?.[owned]?.enhanced).filter((copy) => !!copy);
    if (enhanced.length) shown = lockUpgrades(shown, new Set(enhanced.flatMap((copy) => Object.values(copy))));
    if (shown === unit) return plain ? { ...searchUnit, ...plain } : searchUnit;
    lowered[unit.id] = shown;
    return { ...formSearchData(shown, searchUnit), ...plain };
  });
  prepareUnitSearch(lowered);
  return { ...context, searchUnits, units: { ...context.units, ...lowered } };
}

/** `unitSearch.json` has the max rarity only: this reads the same data from the skills of a lower one. */

type Numbers = Record<string, number>;
type Kind = 'passives' | 'actives' | 'lb' | 'counter';

const MERGED = ['statsBuff', 'break', 'imperil', 'physicalElementDamageBoost', 'magicalElementDamageBoost'] as const;
const PLAIN = ['globalMitigation', 'physicalMitigation', 'magicalMitigation', 'mirage', 'drawAttacks', 'moraleFill'];

export function formSearchData(unit: SkillUnit, base: SearchUnit): SearchUnit {
  const passives: SearchData = {};
  const areas = (): Record<string, SearchData> => ({ SELF: {}, ST: {}, AOE: {} });
  const byArea = { actives: areas(), lb: areas(), counter: areas() };

  /** the highest of the values of the skills; passive killers and resistances add up */
  const put = (into: SearchData, property: string, name: string, value: number, add: boolean): void => {
    const values = (into[property] ??= {}) as Numbers;
    values[name] = name in values ? (add ? values[name] + value : Math.max(values[name], value)) : value;
  };

  const read = (effect: Effect, into: SearchData, passive: boolean): void => {
    for (const property of MERGED) {
      for (const [name, value] of Object.entries((effect[property] as Numbers | undefined) ?? {}))
        if (name !== 'lbDamage') put(into, property, name, value, false);
    }
    for (const { name, percent } of effect.resist ?? [])
      put(into, elementList.includes(name) ? 'elementalResist' : 'ailmentResist', name, percent, passive);
    for (const killer of effect.killers ?? []) {
      if (killer.physical) put(into, 'physicalKillers', killer.name, killer.physical, passive);
      if (killer.magical) put(into, 'magicalKillers', killer.name, killer.magical, passive);
    }
    const weapon = effect.weaponImperil;
    for (const type of weapon ? [weapon.weaponType].flat() : []) put(into, 'weaponImperil', type, weapon!.value, false);
    if (effect.imbue) into['imbue'] = [...new Set([...((into['imbue'] as string[]) ?? []), ...effect.imbue])];
    for (const name of PLAIN) {
      const value = effect[name];
      if (typeof value === 'number') into[name] = Math.max((into[name] as number) ?? 0, value);
    }
    if (effect['stCover']) into['stCover'] = {};
    if (effect.aoeCover) {
      const name = `${effect.aoeCover.type}AoeCover`;
      const { mitigation } = effect.aoeCover as unknown as { mitigation: { min: number; max: number } };
      into[name] = Math.max((into[name] as number) ?? 0, (mitigation.min + mitigation.max) / 2);
    }
    if (effect.racialMitigations) {
      const before = into.racialMitigations ?? { race: [], mitigation: [] };
      into.racialMitigations = {
        ...effect.racialMitigations,
        race: [...before.race, ...effect.racialMitigations.race],
        mitigation: [...before.mitigation, ...effect.racialMitigations.mitigation],
      };
    }
  };

  const visit = (entries: readonly SkillEntry[], kind: Kind, chain: string | undefined): void => {
    for (const { effect } of entries) {
      if (!effect) continue;
      const into = kind === 'passives' ? passives : byArea[kind][effect.area ?? 'SELF'];
      if (into) {
        read(effect, into, kind === 'passives');
        if (chain && effect.damage) into['chain'] = [...new Set([...((into['chain'] as string[]) ?? []), chain])];
      }
      // what a passive casts at the start of the battle counts as the passive
      for (const skill of [effect.cooldownSkill, effect.autoCastedSkill]) {
        if (skill) visit(skill.effects, kind, chainOf(skill));
      }
      for (const random of effect.randomlyUse ?? []) visit(random.skill.effects, kind, chainOf(random.skill));
      if (effect.counterSkill) visit(effect.counterSkill.effects, 'counter', chainOf(effect.counterSkill));
    }
  };

  const { innate } = unit as SkillUnit & { innate?: Effect };
  if (innate) read(innate, passives, true);
  // only the highest upgrade of a passive counts, or the levels would add up
  for (const { skill } of latestUpgrades(unit.passives)) visit(skill.effects, 'passives', undefined);
  // the Builder's total has the passives it counts, so the two do not add up (it has not the enhanced ones)
  for (const { name, percent } of unit.formResist ?? []) {
    const property = elementList.includes(name) ? 'elementalResist' : 'ailmentResist';
    put(passives, property, name, percent, false);
  }
  for (const skill of [...unit.actives, ...unit.magics]) visit(skill.effects, 'actives', chainOf(skill));
  visit(unit.lb.maxEffects, 'lb', chainOf(unit.lb));

  return { ...base, passives, ...byArea };
}

const chainOf = (skill: object): string | undefined => {
  const { chainFamily, chainTag } = skill as { chainFamily?: string; chainTag?: boolean };
  return chainFamily ?? (chainTag ? 'chainTag' : undefined);
};
