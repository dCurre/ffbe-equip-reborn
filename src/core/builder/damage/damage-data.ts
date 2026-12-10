import type { GoalValues } from '../build-types.js';

export const damageFormulaNames = [
  'physicalDamage',
  'magicalDamage',
  'hybridDamage',
  'jumpDamage',
  'magDamageWithPhysicalMechanism',
  'sprDamageWithPhysicalMechanism',
  'defDamageWithPhysicalMechanism',
  'magDamageWithPhysicalMechanismMultiCast',
  'sprDamageWithPhysicalMechanismMultiCast',
  'defDamageWithPhysicalMechanismMultiCast',
  'atkDamageWithMagicalMechanism',
  'atkDamageWithMagicalMechanismMulticast',
  'sprDamageWithMagicalMechanism',
  'atkDamageWithFixedMechanism',
  'physicalDamageMultiCast',
  'fixedDamageWithPhysicalMechanism',
  'summonerSkillMAG/SPRMechanism',
  'summonerSkillSPRMechanism',
  'summonerSkillMAGMechanism',
  'mpMagPhysicalDamage',
  'mpMagMagicalDamage',
  'mpSprPhysicalDamage',
  'mpSprMagicalDamage',
];

export const operatorsInFormula = ['/', '*', '+', '-', 'OR', 'AND', '>'];

export const weaponBaseDamageVariance: {
  '1h': Record<string, GoalValues>;
  '2h': Record<string, GoalValues>;
  none: GoalValues;
} = {
  '1h': {
    dagger: { min: 1.1, avg: 1.15, max: 1.2 },
    sword: { min: 1.05, avg: 1.15, max: 1.25 },
    greatSword: { min: 1, avg: 1.15, max: 1.3 },
    katana: { min: 1.05, avg: 1.15, max: 1.25 },
    staff: { min: 1.1, avg: 1.15, max: 1.2 },
    rod: { min: 1.1, avg: 1.15, max: 1.2 },
    bow: { min: 1.35, avg: 1.6, max: 1.85 },
    axe: { min: 0.85, avg: 1.3, max: 1.45 },
    hammer: { min: 0.95, avg: 1.3, max: 1.35 },
    spear: { min: 1, avg: 1.3, max: 1.3 },
    harp: { min: 1.05, avg: 1.15, max: 1.25 },
    whip: { min: 1.05, avg: 1.15, max: 1.25 },
    throwing: { min: 1.05, avg: 1.15, max: 1.25 },
    gun: { min: 1.1, avg: 1.15, max: 1.2 },
    mace: { min: 1.1, avg: 1.15, max: 1.2 },
    fist: { min: 1.15, avg: 1.15, max: 1.15 },
  },
  '2h': {
    dagger: { min: 1.1, avg: 1.15, max: 1.2 },
    sword: { min: 1.25, avg: 1.5, max: 1.75 },
    greatSword: { min: 1.25, avg: 1.5, max: 1.75 },
    katana: { min: 1.25, avg: 1.5, max: 1.75 },
    staff: { min: 1.1, avg: 1.15, max: 1.2 },
    rod: { min: 1.25, avg: 1.5, max: 1.75 },
    bow: { min: 1.35, avg: 1.6, max: 1.85 },
    axe: { min: 1.15, avg: 1.55, max: 1.95 },
    hammer: { min: 1.15, avg: 1.55, max: 1.95 },
    spear: { min: 1.25, avg: 1.5, max: 1.75 },
    harp: { min: 1.35, avg: 1.55, max: 1.75 },
    whip: { min: 1.3, avg: 1.5, max: 1.7 },
    throwing: { min: 1.3, avg: 1.5, max: 1.7 },
    gun: { min: 1.35, avg: 1.55, max: 1.75 },
    mace: { min: 1.4, avg: 1.5, max: 1.6 },
    fist: { min: 1.4, avg: 1.55, max: 1.65 },
  },
  none: { min: 1, avg: 1, max: 1 },
};
