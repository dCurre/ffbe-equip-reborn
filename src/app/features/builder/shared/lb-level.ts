import type { LimitBurst, SkillEntry } from '../../../../core/skill-data';
import type { SkillUnit } from '../../unit-search/unit-search-model';

/**
 * `limitBursts.json`, by LB id: how many levels the LB has and, for what changes between them, the value of each level
 * (`<effect index>.<field>...` of `maxEffects`; null: the effect of that level has no such field).
 */
export type LbTables = Record<string, { levels: number; values: Record<string, unknown[]> }>;

/** The LB with the effects it has at `level`; unchanged at its maximum level, over it, or without its table. */
export function lbAtLevel(lb: LimitBurst, level: number, tables: LbTables): LimitBurst {
  const table = tables[lb.id ?? ''];
  if (!table || !(level >= 1 && level < table.levels)) return lb;
  const effects = structuredClone(lb.maxEffects) as SkillEntry[];
  for (const [path, values] of Object.entries(table.values)) {
    const keys = path.split('.');
    const field = keys.pop()!;
    let target: any = effects[Number(keys.shift())]?.effect;
    for (const key of keys) target = target?.[key];
    if (!target) continue;
    if (values[level - 1] === null) delete target[field];
    else target[field] = values[level - 1];
  }
  return { ...lb, maxEffects: effects };
}

/** The unit with its LB, and the ones its passives put in its place, at that level. */
export function withLbLevel(unit: SkillUnit, level: number, tables: LbTables): SkillUnit {
  if (!level) return unit;
  const passives = unit.passives.map((skill) =>
    skill.effects.some((e) => e.effect?.replaceLb)
      ? {
          ...skill,
          effects: skill.effects.map((e) =>
            e.effect?.replaceLb
              ? { ...e, effect: { ...e.effect, replaceLb: lbAtLevel(e.effect.replaceLb, level, tables) } }
              : e,
          ),
        }
      : skill,
  );
  return { ...unit, lb: lbAtLevel(unit.lb, level, tables), passives };
}
