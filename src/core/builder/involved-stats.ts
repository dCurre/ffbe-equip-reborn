import type { Formula } from './build-types.js';
import { areConditionOK } from './item-conditions.js';
import { calculateStatValue } from './stat-calculation.js';
import type { UnitBuild } from './unit-build.js';
import { ailmentList } from '../constants/base-lists.js';

/** The stats behind the values a formula names. */
export const involvedStatsByValue: Record<string, string[]> = {
  physicalDamage: ['atk', 'weaponElement', 'physicalKiller', 'meanDamageVariance', 'chainMastery'],
  magicalDamage: ['mag', 'magicalKiller', 'chainMastery', 'meanDamageVariance'],
  hybridDamage: ['atk', 'mag', 'weaponElement', 'physicalKiller', 'meanDamageVariance', 'chainMastery'],
  jumpDamage: [
    'atk',
    'weaponElement',
    'physicalKiller',
    'meanDamageVariance',
    'jumpDamage',
    'chainMastery',
    'skillEnhancement',
  ],
  magDamageWithPhysicalMechanism: ['mag', 'weaponElement', 'physicalKiller', 'meanDamageVariance', 'chainMastery'],
  sprDamageWithPhysicalMechanism: ['spr', 'weaponElement', 'physicalKiller', 'meanDamageVariance', 'chainMastery'],
  defDamageWithPhysicalMechanism: ['def', 'weaponElement', 'physicalKiller', 'meanDamageVariance', 'chainMastery'],
  magDamageWithPhysicalMechanismMultiCast: [
    'mag',
    'weaponElement',
    'physicalKiller',
    'meanDamageVariance',
    'chainMastery',
  ],
  sprDamageWithPhysicalMechanismMultiCast: [
    'spr',
    'weaponElement',
    'physicalKiller',
    'meanDamageVariance',
    'chainMastery',
  ],
  defDamageWithPhysicalMechanismMultiCast: [
    'def',
    'weaponElement',
    'physicalKiller',
    'meanDamageVariance',
    'chainMastery',
  ],
  atkDamageWithMagicalMechanism: ['atk', 'magicalKiller', 'chainMastery', 'meanDamageVariance'],
  atkDamageWithMagicalMechanismMultiCast: ['atk', 'magicalKiller', 'chainMastery', 'meanDamageVariance'],
  sprDamageWithMagicalMechanism: ['spr', 'magicalKiller', 'chainMastery', 'meanDamageVariance'],
  atkDamageWithFixedMechanism: ['atk', 'meanDamageVariance', 'chainMastery'],
  physicalDamageMultiCast: ['atk', 'weaponElement', 'physicalKiller', 'meanDamageVariance', 'chainMastery'],
  fixedDamageWithPhysicalMechanism: ['weaponElement', 'physicalKiller', 'meanDamageVariance'],
  'summonerSkillMAG/SPRMechanism': [
    'mag',
    'spr',
    'evoMag',
    'evokeDamageBoost.all',
    'chainMastery',
    'meanDamageVariance',
  ],
  summonerSkillMAGMechanism: ['mag', 'spr', 'evoMag', 'evokeDamageBoost.all', 'chainMastery', 'meanDamageVariance'],
  summonerSkillSPRMechanism: ['mag', 'spr', 'evoMag', 'evokeDamageBoost.all', 'chainMastery', 'meanDamageVariance'],
  mpMagPhysicalDamage: ['mag', 'mp', 'physicalKiller', 'meanDamageVariance', 'chainMastery', 'weaponElement'],
  mpMagMagicalDamage: ['mag', 'mp', 'magicalKiller', 'meanDamageVariance', 'chainMastery', 'weaponElement'],
  mpSprPhysicalDamage: ['spr', 'mp', 'physicalKiller', 'meanDamageVariance', 'chainMastery', 'weaponElement'],
  mpSprMagicalDamage: ['spr', 'mp', 'magicalKiller', 'meanDamageVariance', 'chainMastery', 'weaponElement'],
};

/** The stats of the damage of the MP skills (the element does not count for the magical ones). */
const mpDamageStats: Record<string, string[]> = {
  mpMagPhysicalDamage: ['mag', 'mp', 'physicalKiller', 'meanDamageVariance', 'weaponElement'],
  mpMagMagicalDamage: ['mag', 'mp', 'magicalKiller', 'meanDamageVariance'],
  mpSprPhysicalDamage: ['spr', 'mp', 'physicalKiller', 'meanDamageVariance', 'weaponElement'],
  mpSprMagicalDamage: ['spr', 'mp', 'magicalKiller', 'meanDamageVariance'],
};

const summonerMechanisms = ['summonerSkillMAG/SPRMechanism', 'summonerSkillMAGMechanism', 'summonerSkillSPRMechanism'];

/** The stats that defend from each kind of attack of a monster. */
const defenceStats: Record<string, string[]> = {
  physicalDamage: ['def'],
  atkDamageWithFixedMechanism: ['def'],
  magicalDamage: ['spr'],
  hybridDamage: ['def', 'spr'],
};

/** Formula nodes that read no stat of the build. */
const nodesWithoutStats = [
  'elementCondition',
  'constant',
  'chainMultiplier',
  'imperil',
  'break',
  'imbue',
  'statsBuff',
  'killers',
  'skillEnhancement',
  'lbFill',
  'berserk',
];

/** Adds to `build.involvedStats` the stats the formula depends on: the optimizer compares the items by them. */
export function addInvolvedStats(formula: Formula, build: UnitBuild): void {
  // from the last one: the order the list was always filled in
  const add = (...stats: string[]) => {
    for (let i = stats.length; i--;) {
      if (!build.involvedStats.includes(stats[i])) build.involvedStats.push(stats[i]);
    }
  };

  switch (formula.type) {
    case 'multicast':
      for (let i = formula.skills!.length; i--;) addInvolvedStats(formula.skills![i], build);
      return;
    case 'skill':
      if (formula.lb) add('lbDamage');
      addInvolvedStats(formula.value, build);
      return;
    case 'damage':
      add('chainMastery');
      addDamageStats(formula.value, add);
      return;
    case 'value':
      if (involvedStatsByValue[formula.name!]) add(...involvedStatsByValue[formula.name!]);
      else if (formula.name === 'monsterDamage') add(...monsterAttackStats(build.monsterAttackFormula));
      else add(formula.name!);
      if (formula.lb) add('lbDamage');
      return;
    case 'condition':
      addInvolvedStats(formula.condition!, build);
      addInvolvedStats(formula.formula!, build);
      return;
    case 'heal':
      add('spr', 'mag');
      return;
  }
  const value1 = formula.value1!;
  const value2 = formula.value2!;
  if (build.unit && formula.type === '>' && value1.type === 'value' && value2.type === 'constant') {
    // a resistance to an ailment counts only while the build does not reach it
    if (!isAilmentResist(value1.name!) || currentValue(value1.name!, build) < value2.value) {
      addInvolvedStats(value1, build);
    }
  } else if (!nodesWithoutStats.includes(formula.type)) {
    addInvolvedStats(value1, build);
    addInvolvedStats(value2, build);
  }
}

/** What a damage node of a formula says about the attack. */
interface Damage {
  mechanism: string;
  damageType?: string;
  fixedAttack?: boolean;
  use?: { stat: string };
  jump?: boolean;
  magSplit?: number;
  sprSplit?: number;
  mpCoef?: number;
}

/** The stats of one damage node, by mechanism. */
function addDamageStats(damage: Damage, add: (...stats: string[]) => void): void {
  const { mechanism, damageType, fixedAttack, use, jump, magSplit, sprSplit, mpCoef } = damage;
  const weaponStats = ['weaponElement', 'physicalKiller', 'meanDamageVariance'];
  const mindStat = () => (use ? use.stat : 'mag');

  if (mechanism === 'physical') {
    add(...(fixedAttack ? ['meanDamageVariance'] : weaponStats));
    if (damageType === 'body') {
      add('skillEnhancement.allPhysicalAttacks');
      if (use) {
        add(use.stat);
        add('newDamageFormula');
      } else {
        add('atk');
      }
    } else if (damageType === 'mind') {
      add(mindStat());
    }
    if (jump) add('jumpDamage', 'skillEnhancement.jumpDamage');
    if (mpCoef !== undefined) add('mp');
  } else if (mechanism === 'magical') {
    const always = ['meanDamageVariance', 'skillEnhancement.allMagicalAttacks'];
    add(...(fixedAttack ? always : ['magicalKiller', ...always]));
    add(damageType === 'mind' ? mindStat() : 'atk');
  } else if (mechanism === 'hybrid') {
    add(...(fixedAttack ? ['meanDamageVariance'] : weaponStats), 'atk', 'mag');
  } else if (mechanism === 'esperSummon') {
    add('evoMag', 'evokeDamageBoost.all');
  } else if (summonerMechanisms.includes(mechanism)) {
    add('evoMag', 'evokeDamageBoost.all', 'meanDamageVariance');
    if (magSplit! > 0) add('mag');
    if (sprSplit! > 0) add('spr');
  } else if (mpDamageStats[mechanism]) {
    add(...mpDamageStats[mechanism]);
  }
}

function isAilmentResist(name: string): boolean {
  // `resist|<ailment>.percent`
  return name.startsWith('resist|') && ailmentList.includes(name.slice('resist|'.length, -'.percent'.length));
}

/** The value of a stat with the fixed items and the skills of the unit that apply to them. */
function currentValue(name: string, build: UnitBuild): number {
  const skills = [...build.unit!.skills]
    .reverse()
    .filter((skill) => areConditionOK(skill, build.fixedItems, build.level, build.exAwakeningLevel));
  return calculateStatValue(build.fixedItems.concat(skills), name, build).total;
}

/** HP, and the defences against the attacks of the monster. */
function monsterAttackStats(formula: Formula | null): string[] {
  if (!formula) return [];
  const stats = new Set(['hp']);
  const visit = (node: Formula) => {
    if (node.type === '*' || node.type === '+') {
      visit(node.value1!);
      visit(node.value2!);
    } else if (node.type === 'skill') {
      defenceStats[node.formulaName!]?.forEach((stat) => stats.add(stat));
    }
  };
  visit(formula);
  return [...stats];
}
