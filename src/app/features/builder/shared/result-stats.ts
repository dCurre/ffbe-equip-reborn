import { ailmentList, baseStats, elementList } from '../../../../core/constants/base-lists';
import { calculateBuildValueWithFormula } from '../../../../core/builder/damage-calculation';
import { calculateMonsterDamage } from '../../../../core/builder/damage/damage-monster';
import { EnemyStats } from '../../../../core/builder/enemy-stats';
import { calculateStatValue, getEquipmentStatBonus, getStatBonusCap } from '../../../../core/builder/stat-calculation';
import type { CalculatedValue, Formula, Slot } from '../../../../core/builder/build-types';
import type { UnitBuild } from '../../../../core/builder/unit-build';
import { weaponList } from '../../../../core/constants/item-types';
import { formulaByGoal, goalQuickSelect } from './goal';
import { STRINGS } from '../../../strings/en';

export interface Variation {
  min: number;
  avg: number;
  max: number;
}

export interface StatTotal {
  stat: string;
  total: number;
  bonus: number;
  bonusOver: boolean;
  bonusCap: number;
  /** the "equipped stat (DH)" bonus, when the build has one */
  flat: number;
  flatOver: boolean;
  flatCap: number;
  /** TDW with two weapons equipped, TDH otherwise: only one of the two counts */
  flatKind: 'TDH' | 'TDW';
  /** the stat is what the goal maximizes */
  involved: boolean;
}

export interface ExtraStat {
  key: string;
  label: string;
  title?: string;
  /** a number, or a number already written (the eHP, with the thousands separated) */
  value: number | string;
  suffix: string;
  /** more than the game takes into account */
  over: boolean;
  cap: number;
  involved: boolean;
}

export interface DamageModifier {
  /** "5x Physical" */
  text: string;
  /** what the equipment and the stacks add to it */
  note: string;
}

export interface DamageLine {
  kind: 'build' | 'physical' | 'magical' | 'hybrid' | 'heal';
  label: string;
  /** the attacks of the skills of the goal line, absent for a goal that is no skill */
  modifiers?: DamageModifier[];
  value: Variation;
  secondary: boolean;
}

/** The resistance of the build to an element or an ailment; `involved`: the goal is made of it. */
export interface ResistTotal {
  name: string;
  percent: number;
  involved: boolean;
}

export interface ResultStats {
  totals: StatTotal[];
  physicalEhp: number;
  magicalEhp: number;
  /** the goal maximizes the eHP */
  ehpGoal: 'physical' | 'magical' | null;
  extras: ExtraStat[];
  elementResists: ResistTotal[];
  ailmentResists: ResistTotal[];
  killers: SummedKiller[];
  damage: DamageLine[];
  damageTaken: number;
}

/** The stats that show only when the build has some, with the unit they are written in. */
const EXTRAS: { key: string; stat: string; label: string; title?: string; suffix: string }[] = [
  {
    key: 'evadePhysical',
    stat: 'evade.physical',
    label: STRINGS.resultStats.pEvade,
    title: STRINGS.resultStats.physicalEvade,
    suffix: '%',
  },
  { key: 'lbPerTurn', stat: 'lbPerTurn', label: STRINGS.resultStats.lbTurn, suffix: '' },
  { key: 'accuracy', stat: 'accuracy', label: STRINGS.resultStats.accuracy, suffix: '%' },
  { key: 'drawAttacks', stat: 'drawAttacks', label: STRINGS.resultStats.dAttacks, suffix: '%' },
  { key: 'evokeDamageBoost', stat: 'evokeDamageBoost.all', label: STRINGS.resultStats.evokeDmg, suffix: '%' },
  { key: 'evoMag', stat: 'evoMag', label: STRINGS.resultStats.evoMag, suffix: '%' },
  { key: 'lbFillRate', stat: 'lbFillRate', label: STRINGS.resultStats.lbFillRate, suffix: '%' },
  { key: 'jumpDamage', stat: 'jumpDamage', label: STRINGS.resultStats.jumpD, suffix: '%' },
  { key: 'lbDamage', stat: 'lbDamage', label: STRINGS.resultStats.lbDamage, suffix: '%' },
  { key: 'chainMastery', stat: 'chainMastery', label: STRINGS.resultStats.chainMastery, suffix: 'x' },
];

/** The killers of the equipment, summed by race. */
/** The killers of a race: the normal ones (capped at 300% by the damage) and the Limit Break ones (Stat Break, up to 50% on top). */
export interface SummedKiller {
  name: string;
  physical: number;
  magical: number;
  limitPhysical: number;
  limitMagical: number;
}

export function sumKillers(items: readonly Slot[]): SummedKiller[] {
  const byName = new Map<string, SummedKiller>();
  const entryOf = (name: string): SummedKiller => {
    const entry = byName.get(name) ?? { name, physical: 0, magical: 0, limitPhysical: 0, limitMagical: 0 };
    byName.set(name, entry);
    return entry;
  };
  for (const item of items) {
    for (const killer of item?.killers ?? []) {
      const entry = entryOf(killer.name);
      entry.physical += killer.physical || 0;
      entry.magical += killer.magical || 0;
    }
    for (const killer of item?.limitKillers ?? []) {
      const entry = entryOf(killer.name);
      entry.limitPhysical = Math.min(50, entry.limitPhysical + (killer.physical || 0));
      entry.limitMagical = Math.min(50, entry.limitMagical + (killer.magical || 0));
    }
  }
  return [...byName.values()];
}

/** The mitigation the unit has: its own, and the one entered in the page. */
function mitigation(build: UnitBuild, kind: 'physical' | 'magical'): number {
  let value = 1;
  if (build.unit!.mitigation?.[kind]) value = 1 - build.unit!.mitigation[kind] / 100;
  const entered = build.baseValues?.mitigation;
  if (entered) value *= (1 - entered.global / 100) * (1 - entered[kind] / 100);
  return value;
}

/** The name of the skill when the goal is a single skill (its result is the one to show, not a damage per kind). */
function singleSkillName(formula: Formula | null): string | null {
  if (!formula) return null;
  // a goal of the list (`value`) carries its id: show its name
  if (formula.type === 'value') return goalQuickSelect.find(([id]) => id === formula.name)?.[1] ?? formula.name ?? null;
  if (formula.type === 'condition') return skillLabel(formula.formula!);
  if (formula.type === '*' && formula.value1!.type === 'chainMultiplier') {
    const label =
      formula.value1!.value === 'MAX' ? STRINGS.resultStats.maxChain : STRINGS.resultStats.chain(formula.value1!.value);
    const name = formula.value2!.type === 'value' ? formula.value2!.name : skillLabel(formula.value2!);
    if (name) return `${label} ${name}`;
  }
  return skillLabel(formula);
}

/** A skill's name; a multicast's skills joined (it is one goal too: no 1x damage line next to it). */
function skillLabel(formula: Formula): string | null {
  if (formula.type === 'skill') return formula.name ?? null;
  if (formula.type === 'multicast') return formula.skills!.map((skill) => skill.name).join(' + ');
  return null;
}

/**
 * The damage modifier of every attack of the skills of a goal, as `calculateDamage` reads it: the one of the skill, what
 * the equipment adds to it, and what each stack adds. None when the goal attacks with no skill.
 */
export function damageModifier(formula: Formula, items: UnitBuild['build']): DamageModifier[] {
  const times = (value: number): string => `${Math.round(value * 100) / 100}x`;
  const found: DamageModifier[] = [];
  const visit = (node: any, skill?: string): void => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'damage') {
      const damage = node.value;
      const coef = String(damage.mechanism).startsWith('summonerSkill')
        ? Math.max(damage.magCoef, damage.sprCoef)
        : (damage.coef ?? (damage.mpCoef === undefined ? undefined : 1));
      if (!skill || coef === undefined) return;
      const keys = [skill, 'jumpDamage', `all${damage.mechanism === 'magical' ? 'Magical' : 'Physical'}Attacks`].filter(
        (key) => (key !== 'jumpDamage' && key !== 'allPhysicalAttacks') || damage.mechanism === 'physical',
      );
      const added = keys.reduce(
        (sum, key) => sum + items.reduce((all, item) => all + (item?.skillEnhancement?.[key] ?? 0), 0),
        0,
      );
      const notes = [
        ...(added ? [STRINGS.resultStats.fromEquipment(times(added))] : []),
        ...(damage.stack ? [STRINGS.resultStats.perStack(times(damage.stack))] : []),
      ];
      // the mechanisms of the data name their type: "mpMagMagicalDamage", "summonerSkillMAGMechanism", "esperSummon"
      const name = String(damage.mechanism);
      const kind = damage.fixedAttack
        ? 'fixed'
        : name.startsWith('summonerSkill') || name === 'esperSummon'
          ? 'summon'
          : name === 'hybrid'
            ? 'hybrid'
            : /magical/i.test(name)
              ? 'magical'
              : 'physical';
      found.push({ text: `${times(coef + added)} ${STRINGS.resultStats.damageKinds[kind]}`, note: notes.join(', ') });
      return;
    }
    const inside = node.type === 'skill' ? String(node.id) : skill;
    for (const [key, value] of Object.entries(node)) if (key !== 'condition') visit(value, inside);
  };
  visit(formula);
  return found;
}

/** Everything the page shows about a build: the stats, the resists and killers, and the damage on the enemy (the old `logBuild`). */
export function resultStats(build: UnitBuild, enemy: EnemyStats, variation: 'min' | 'avg' | 'max'): ResultStats {
  const items = build.build;
  const involved: string[] = build.involvedStats ?? [];
  const flatKind = items[1] && weaponList.includes(items[1].type!) ? 'TDW' : 'TDH';
  const totals: StatTotal[] = baseStats.map((stat) => {
    const result = calculateStatValue(items, stat, build);
    const flat = Math.round((getEquipmentStatBonus(items, stat, false) - 1) * 100);
    const flatCap = getStatBonusCap('tdh', build);
    const bonusCap = getStatBonusCap(stat, build);
    return {
      stat,
      total: Math.floor(result.total),
      bonus: result.bonusPercent,
      bonusOver: result.bonusPercent > bonusCap,
      bonusCap,
      flat,
      flatOver: flat > flatCap,
      flatCap,
      flatKind,
      involved: involved.includes(stat),
    };
  });
  const value = (stat: string): number => totals.find((t) => t.stat === stat)!.total;
  const raw = (stat: string): number => calculateStatValue(items, stat, build).total;
  const physicalEhp = Math.floor((value('def') * value('hp')) / mitigation(build, 'physical'));
  const magicalEhp = Math.floor((value('spr') * value('hp')) / mitigation(build, 'magical'));

  const extras: ExtraStat[] = [];
  const addExtra = (
    key: string,
    label: string,
    title: string | undefined,
    amount: number,
    suffix: string,
    over: boolean,
    cap: number,
    isInvolved: boolean,
  ): void => {
    if (amount) extras.push({ key, label, title, value: amount, suffix, over, cap, involved: isInvolved });
  };
  addExtra(
    'evadeMagical',
    STRINGS.resultStats.mEvade,
    STRINGS.resultStats.magicalEvade,
    raw('evade.magical'),
    '%',
    false,
    0,
    false,
  );
  addExtra(
    'mpRefresh',
    STRINGS.resultStats.mpTurn,
    undefined,
    Math.floor((value('mp') * raw('mpRefresh')) / 100),
    '',
    false,
    0,
    false,
  );
  for (const extra of EXTRAS) {
    const { overcap } = calculateStatValue(items, extra.stat, build);
    const cap = getStatBonusCap(extra.stat, build);
    const isInvolved = involved.includes(extra.stat) || (extra.stat === 'lbFillRate' && involved.includes('lbPerTurn'));
    addExtra(extra.key, extra.label, extra.title, overcap, extra.suffix, overcap > cap, cap, isInvolved);
  }

  // the order of the old page
  const order = [
    'evadePhysical',
    'evadeMagical',
    'mpRefresh',
    'lbPerTurn',
    'lbFillRate',
    'evoMag',
    'evokeDamageBoost',
    'accuracy',
    'drawAttacks',
    'jumpDamage',
    'lbDamage',
    'chainMastery',
  ];
  extras.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));

  // all of them, also the ones at 0 (the old page showed every element and ailment)
  const resists = (names: readonly string[], max?: number): ResistTotal[] =>
    names.map((name) => {
      const total = calculateStatValue(items, `resist|${name}.percent`, build).total;
      return {
        name,
        percent: max === undefined ? total : Math.min(max, total),
        involved: involved.includes(`resist|${name}.percent`),
      };
    });

  const damage: DamageLine[] = [];
  const skillName = singleSkillName(build.formula);
  // the goal is calculated as the search does (the same call): it follows every change of the items, and it is the value the search found
  const goal = build.formula ? calculateBuildValueWithFormula(items, build, enemy, build.formula, variation) : null;
  const kinds: [DamageLine['kind'], string, boolean][] = [
    ['physical', 'physicalDamage', involved.includes('atk')],
    ['magical', 'magicalDamage', involved.includes('mag')],
    ['hybrid', 'hybridDamage', involved.includes('atk') && involved.includes('mag')],
    ['heal', 'heal', involved.includes('mag') && involved.includes('spr')],
  ];
  const labels: Record<string, string> = {
    physical: STRINGS.resultStats.physicalOnEnemy(enemy.def),
    magical: STRINGS.resultStats.magicalOnEnemy(enemy.spr),
    hybrid: STRINGS.resultStats.hybridOnEnemy(enemy.def, enemy.spr),
    heal: STRINGS.resultStats.healingCoef,
  };
  const perKind: CalculatedValue[] = [];
  if (!skillName) {
    for (const [kind, goalName, shown] of kinds) {
      if (!shown) continue;
      const result = calculateBuildValueWithFormula(items, build, enemy, formulaByGoal[goalName], variation, false);
      perKind.push(result);
      damage.push({ kind, label: labels[kind], value: result, secondary: false });
    }
  }
  // the goal line shows when the goal is one skill, or when no other line has the same value
  if (goal && (skillName || !perKind.some((result) => result[variation] === goal[variation]))) {
    damage.unshift({
      kind: 'build',
      label: skillName ?? STRINGS.resultStats.buildGoalValue,
      ...(skillName && { modifiers: damageModifier(build.formula!, items) }),
      value: goal,
      secondary: false,
    });
    for (const line of damage) if (line.kind !== 'build') line.secondary = true;
  }
  const damageTaken = Math.floor(calculateMonsterDamage(enemy.monsterAttack!, items, build, enemy)?.max ?? 0);

  return {
    totals,
    physicalEhp,
    magicalEhp,
    ehpGoal: build.goal === 'physicaleHp' ? 'physical' : build.goal === 'magicaleHp' ? 'magical' : null,
    extras,
    elementResists: resists(elementList),
    ailmentResists: resists(ailmentList, 100),
    killers: sumKillers(items),
    damage,
    damageTaken,
  };
}
