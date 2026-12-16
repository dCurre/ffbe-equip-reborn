import type { Slot, Formula, GoalVariance, DamageContext } from '../build-types.js';
import type { UnitBuild } from '../unit-build.js';
import type { EnemyStats } from '../enemy-stats.js';
import { isTwoHanded } from '../item-values.js';
import { getStatCalculatedValue } from '../stat-calculation.js';
import { weaponList } from '../../constants/item-types.js';
import {
  getWeaponVariance,
  emptyKillerByRace,
  getUsedStatValue,
  addItemKillers,
  getElementBoostModifier,
  getElementCoef,
  getWeaponImperilCoef,
  getDamageResistCoef,
} from './damage-helpers.js';

export function calculateDamage(
  itemAndPassives: Slot[],
  unitBuild: UnitBuild,
  enemyStats: EnemyStats,
  formula: Formula,
  goalVariance: GoalVariance,
  canSwitchWeapon: boolean,
  context: DamageContext,
) {
  // declared in the multicast branch of the original function (a hoisted var)
  let result;
  var applicableKillerType: 'physical' | 'magical' | null = null;

  if (context.savedValues.resistModifier === undefined) {
    var elements: string[] = context.imbues;
    if (formula.value.elements) {
      for (var elementIndex: number = formula.value.elements.length; elementIndex--;) {
        if (!elements.includes(formula.value.elements[elementIndex])) {
          elements.push(formula.value.elements[elementIndex]);
        }
      }
    }
  }

  var variance = {
    min: 1,
    avg: 1,
    max: 1,
  };

  variance = getWeaponVariance(itemAndPassives[0]);
  if (
    unitBuild.involvedStats.includes('jumpDamage') &&
    (isTwoHanded(itemAndPassives[0]!) || isTwoHanded(itemAndPassives[1]!))
  ) {
    // variance override for two handed weapons and jumps
    variance = { min: 2.5, avg: 2.65, max: 2.8 };
  }

  var dualWielding =
    itemAndPassives[0] &&
    weaponList.includes(itemAndPassives[0].type!) &&
    itemAndPassives[1] &&
    weaponList.includes(itemAndPassives[1].type!);

  var switchWeapons = false;
  if (canSwitchWeapon && goalVariance && dualWielding) {
    var variance1;
    variance1 = getWeaponVariance(itemAndPassives[1]);

    // With the same variance the hands stay as they are. The old code meant to swap them when the right hand has more ATK, but
    // it never did (it read the attack stat before setting it); applied, it lowers the LBs (they use the first hand): owner, 2026-12-10.
    switchWeapons = canSwitchWeapon && variance[goalVariance] < variance1[goalVariance];
    if (context.multicast) {
      // in normal DW, we want the strongest attack to be the second on-e. In multicast, it's the contrary
      switchWeapons = !switchWeapons;
    }
    if (switchWeapons) {
      variance = variance1;
    }
  }

  var statValueToUse = 0;
  var defendingStat: 'def' | 'spr' | 1 = 1;

  // shortcut: the physical "consume all MP" skills have no `coef` in the data (1x ATK in their text); the bonus of the MP is added below
  var coef = formula.value.coef ?? (formula.value.mpCoef === undefined ? undefined : 1);

  if (formula.value.mechanism == 'physical' || formula.value.mechanism == 'hybrid') {
    applicableKillerType = 'physical';

    if (context.savedValues.resistModifier === undefined) {
      // Takes elements from weapons into account
      if (!formula.value.fixedAttack && itemAndPassives[0] && itemAndPassives[0].element) {
        for (var elementIndex = itemAndPassives[0].element.length; elementIndex--;) {
          if (!elements!.includes(itemAndPassives[0].element[elementIndex])) {
            elements!.push(itemAndPassives[0].element[elementIndex]);
          }
        }
      }
      if (!formula.value.fixedAttack && itemAndPassives[1] && itemAndPassives[1].element) {
        for (var elementIndex = itemAndPassives[1].element.length; elementIndex--;) {
          if (!elements!.includes(itemAndPassives[1].element[elementIndex])) {
            elements!.push(itemAndPassives[1].element[elementIndex]);
          }
        }
      }
    }

    if (formula.value.damageType == 'body' || formula.value.mechanism == 'hybrid') {
      defendingStat = 'def';

      var stat: string = 'atk';
      if (formula.value.use) {
        stat = formula.value.use.stat;
      }

      var calculatedValue = getStatCalculatedValue(context, itemAndPassives, stat, unitBuild);

      if (stat == 'atk') {
        if (switchWeapons ? !context.treatingLeftHandAttacks : context.treatingLeftHandAttacks) {
          // if not switching weapon and treating second attack, or switching weapon and treating first attack, use left hand value
          statValueToUse = calculatedValue.left;
        } else {
          // else use right hand value
          statValueToUse = calculatedValue.right;
        }
      } else {
        statValueToUse = calculatedValue.total;
      }
    } else {
      defendingStat = 'spr';
      statValueToUse = getUsedStatValue(context, itemAndPassives, formula, unitBuild, 'mag');
    }

    if (
      dualWielding &&
      !formula.value.fixedAttack &&
      !context.isLb &&
      !context.multicast &&
      (!formula.value.delay || formula.value.jump)
    ) {
      // Plan for the left hand attack to be calculated later
      context.remainingLeftHandAttacks.push(formula);
    }
  } else if (formula.value.mechanism == 'magical') {
    applicableKillerType = 'magical';
    if (formula.value.damageType == 'mind') {
      defendingStat = 'spr';

      statValueToUse = getUsedStatValue(context, itemAndPassives, formula, unitBuild, 'mag');
      if (formula.value.use) {
        if (formula.value.use.percent) {
          statValueToUse *= formula.value.use.percent / 100;
        }
        if (formula.value.use.max) {
          if (statValueToUse > formula.value.use.max) {
            statValueToUse = formula.value.use.max;
          }
        }
      }
    } else {
      defendingStat = 'def';
      statValueToUse = getStatCalculatedValue(context, itemAndPassives, 'atk', unitBuild).right;
    }
  } else if (
    formula.value.mechanism == 'summonerSkillMAG/SPRMechanism' ||
    formula.value.mechanism == 'summonerSkillMAGMechanism' ||
    formula.value.mechanism == 'summonerSkillSPRMechanism'
  ) {
    defendingStat = 'spr';
    coef = formula.value.magCoef > formula.value.sprCoef ? formula.value.magCoef : formula.value.sprCoef;
    if (formula.value.magCoef > formula.value.sprCoef) {
      statValueToUse = getUsedStatValue(context, itemAndPassives, formula, unitBuild, 'mag');
    } else if (formula.value.magCoef < formula.value.sprCoef) {
      statValueToUse = getUsedStatValue(context, itemAndPassives, formula, unitBuild, 'spr');
    } else {
      statValueToUse = 0;
    }
  } else if (formula.value.mechanism == 'esperSummon') {
    defendingStat = formula.value.damageType == 'body' ? 'def' : 'spr';
  } else if (formula.value.mechanism == 'mpMagPhysicalDamage') {
    applicableKillerType = 'physical';
    defendingStat = 'spr';
    coef = formula.value.mpCoef;
    statValueToUse = getStatCalculatedValue(context, itemAndPassives, 'mag', unitBuild).total;
  } else if (formula.value.mechanism == 'mpMagMagicalDamage') {
    applicableKillerType = 'magical';
    defendingStat = 'spr';
    coef = formula.value.mpCoef;
    statValueToUse = getStatCalculatedValue(context, itemAndPassives, 'mag', unitBuild).total;
  } else if (formula.value.mechanism == 'mpSprPhysicalDamage') {
    applicableKillerType = 'physical';
    defendingStat = 'spr';
    coef = formula.value.mpCoef;
    statValueToUse = getStatCalculatedValue(context, itemAndPassives, 'spr', unitBuild).total;
  } else if (formula.value.mechanism == 'mpSprMagicalDamage') {
    applicableKillerType = 'magical';
    defendingStat = 'spr';
    coef = formula.value.mpCoef;
    statValueToUse = getStatCalculatedValue(context, itemAndPassives, 'spr', unitBuild).total;
  }
  // Killer
  var killerMultiplicator = 1;
  if (applicableKillerType && !formula.value.fixedAttack && enemyStats.races.length > 0) {
    if (context.savedValues.killerMultiplicator.hasOwnProperty(applicableKillerType)) {
      killerMultiplicator = context.savedValues.killerMultiplicator[applicableKillerType];
    } else {
      var cumulatedKillerByRace = emptyKillerByRace();
      var cumulatedKiller = 0;
      addItemKillers(cumulatedKillerByRace, itemAndPassives, enemyStats, applicableKillerType);
      if (context.killerBuff && context.killerBuff[applicableKillerType]) {
        for (var raceIndex = enemyStats.races.length; raceIndex--;) {
          if (context.killerBuff[applicableKillerType]![enemyStats.races[raceIndex]]) {
            cumulatedKillerByRace[enemyStats.races[raceIndex]] +=
              context.killerBuff[applicableKillerType]![enemyStats.races[raceIndex]];
          }
        }
      }
      if (enemyStats.races.length > 0) {
        for (var raceIndex = enemyStats.races.length; raceIndex--;) {
          cumulatedKiller += cumulatedKillerByRace[enemyStats.races[raceIndex]];
        }
      }
      if (enemyStats.races.length > 0) {
        killerMultiplicator += cumulatedKiller / 100 / enemyStats.races.length;
      }
      context.savedValues.killerMultiplicator[applicableKillerType] = killerMultiplicator;
    }
  }

  // Element weakness/resistance
  var resistModifier;
  if (context.savedValues.resistModifier !== undefined) {
    resistModifier = context.savedValues.resistModifier;
  } else {
    resistModifier = Math.max(1 - getElementCoef(elements!, enemyStats), 0);
    context.savedValues.resistModifier = resistModifier;
  }

  let weaponImperilCoef;
  if (context.savedValues.weaponImperilCoef !== undefined) {
    weaponImperilCoef = context.savedValues.weaponImperilCoef;
  } else {
    weaponImperilCoef = getWeaponImperilCoef(itemAndPassives[0], itemAndPassives[1], enemyStats);
    context.savedValues.weaponImperilCoef = weaponImperilCoef;
  }

  let elementBoostModifier;
  if (context.savedValues.elementBoostModifier !== undefined) {
    elementBoostModifier = context.savedValues.elementBoostModifier;
  } else {
    elementBoostModifier = getElementBoostModifier(elements!, unitBuild.baseValues.elementBuffs!);
    context.savedValues.elementBoostModifier = elementBoostModifier;
  }

  var jumpMultiplier = 1;
  if (formula.value.jump) {
    jumpMultiplier += getStatCalculatedValue(context, itemAndPassives, 'jumpDamage', unitBuild).total / 100;
  }

  if (formula.value.ifUsedAgain && enemyStats.races.includes(formula.value.ifUsedAgain.race)) {
    coef = formula.value.ifUsedAgain.coef;
  }
  if (context.currentSkill && context.skillEnhancement[context.currentSkill]) {
    coef += context.skillEnhancement[context.currentSkill];
  }
  // the bonuses of all the skills are not for the limit burst (which has an id only for its level tables)
  if (
    context.currentSkill &&
    !context.isLb &&
    context.skillEnhancement['allMagicalAttacks'] &&
    formula.value.mechanism == 'magical'
  ) {
    coef += context.skillEnhancement['allMagicalAttacks'];
  }
  if (
    context.currentSkill &&
    !context.isLb &&
    context.skillEnhancement['allPhysicalAttacks'] &&
    formula.value.mechanism == 'physical'
  ) {
    coef += context.skillEnhancement['allPhysicalAttacks'];
  }
  if (
    context.currentSkill &&
    !context.isLb &&
    context.skillEnhancement['jumpDamage'] &&
    formula.value.mechanism == 'physical'
  ) {
    coef += context.skillEnhancement['jumpDamage'];
  }
  if (formula.value.mechanism == 'physical' && formula.value.mpCoef !== undefined) {
    // consumes all the MP: (1x + mpCoef per MP), as the mp* mechanisms below
    coef += formula.value.mpCoef * getStatCalculatedValue(context, itemAndPassives, 'mp', unitBuild).total;
  }

  if (formula.value.stack) {
    if (context.stack.lastStackingSkillId != 'any' && context.stack.lastStackingSkillId != context.currentSkill) {
      context.stack.lastStackingSkillId == 'any';
      context.stack.currentStack = 0;
    }
    coef += formula.value.stack * context.stack.currentStack;
    if (context.stack.currentStack < formula.value.maxStack) {
      context.stack.currentStack++;
      context.stack.lastStackingSkillId = context.currentSkill;
    }
  }

  var lbMultiplier = 1;
  if (context.isLb) {
    lbMultiplier += getStatCalculatedValue(context, itemAndPassives, 'lbDamage', unitBuild).total / 100;
  }

  var evoMagMultiplier = 1;
  if (unitBuild.involvedStats.includes('evoMag')) {
    evoMagMultiplier += getStatCalculatedValue(context, itemAndPassives, 'evoMag', unitBuild).total / 100;
  }
  var evokeDamageBoostMultiplier = 1;
  if (unitBuild.involvedStats.includes('evokeDamageBoost.all')) {
    evokeDamageBoostMultiplier +=
      getStatCalculatedValue(context, itemAndPassives, 'evokeDamageBoost.all', unitBuild).total / 100;
  }

  // a hybrid attack is half physical (`baseDamage`) and half magical
  const mechanism: string = formula.value.mechanism;
  const magical =
    mechanism == 'magical' ||
    mechanism.endsWith('MagicalDamage') ||
    mechanism.startsWith('summonerSkill') ||
    (mechanism == 'esperSummon' && formula.value.damageType != 'body');
  const damageResistCoef = getDamageResistCoef(enemyStats, magical ? 'magical' : 'physical');
  const magicalResistCoef = getDamageResistCoef(enemyStats, 'magical');

  var defendingStatValue = enemyStats[defendingStat as 'def'];
  if (formula.value.ignore && formula.value.ignore[defendingStat]) {
    defendingStatValue = defendingStatValue * (1 - formula.value.ignore[defendingStat] / 100);
  }

  if (formula.value.mechanism == 'esperSummon') {
    // wiki, "Esper damage": (power x (1 + EVO MAG))^2 / defence x modifier x (1 + Esper level / 100) x variance; the power is rounded down for both kinds (as the wiki says; in game only the magical one is, the physical one of Ifrit is 0.6% higher: owner's choice, 2026-12-11)
    const { power, level } = formula.value.esper;
    const summon =
      (Math.floor(power * evoMagMultiplier) ** 2 * coef * evokeDamageBoostMultiplier * resistModifier * damageResistCoef * (1 + level / 100)) /
      (defendingStatValue * (1 + (enemyStats.buffs[defendingStat] - enemyStats.breaks[defendingStat]) / 100));
    return { min: summon * 0.85, avg: summon * 0.925, max: summon, switchWeapons: false };
  }

  var baseDamage =
    (coef *
      (statValueToUse * statValueToUse) *
      evoMagMultiplier *
      evokeDamageBoostMultiplier *
      resistModifier *
      weaponImperilCoef *
      elementBoostModifier *
      killerMultiplicator *
      jumpMultiplier *
      lbMultiplier *
      damageResistCoef) /
    (defendingStatValue * (1 + (enemyStats.buffs[defendingStat] - enemyStats.breaks[defendingStat]) / 100));

  result = {
    min: baseDamage * context.damageMultiplier.min * variance.min,
    avg: baseDamage * context.damageMultiplier.avg * variance.avg,
    max: baseDamage * context.damageMultiplier.max * variance.max,
    switchWeapons: switchWeapons,
  };

  if (formula.value.mechanism == 'hybrid') {
    var magStat = getStatCalculatedValue(context, itemAndPassives, 'mag', unitBuild).total;
    var magDamage =
      (coef *
        (magStat * magStat) *
        evoMagMultiplier *
        evokeDamageBoostMultiplier *
        resistModifier *
        weaponImperilCoef *
        elementBoostModifier *
        killerMultiplicator *
        jumpMultiplier *
        lbMultiplier *
        magicalResistCoef) /
      (enemyStats.spr * (1 + (enemyStats.buffs.spr - enemyStats.breaks.spr) / 100));

    result = {
      min: ((baseDamage + magDamage) * context.damageMultiplier.min * variance.min) / 2,
      avg: ((baseDamage + magDamage) * context.damageMultiplier.avg * variance.avg) / 2,
      max: ((baseDamage + magDamage) * context.damageMultiplier.max * variance.max) / 2,
      switchWeapons: switchWeapons,
    };
  } else if (
    formula.value.mechanism == 'summonerSkillMAG/SPRMechanism' ||
    formula.value.mechanism == 'summonerSkillMAGMechanism' ||
    formula.value.mechanism == 'summonerSkillSPRMechanism'
  ) {
    if (formula.value.sprSplit > 0) {
      var sprStat = getStatCalculatedValue(context, itemAndPassives, 'spr', unitBuild).total;
      var sprDamage =
        ((formula.value.sprCoef * formula.value.sprSplit + formula.value.magCoef * formula.value.magSplit) *
          (sprStat * sprStat) *
          evoMagMultiplier *
          evokeDamageBoostMultiplier *
          resistModifier *
          weaponImperilCoef *
          elementBoostModifier *
          lbMultiplier *
          magicalResistCoef) /
        (enemyStats.spr * (1 + (enemyStats.buffs.spr - enemyStats.breaks.spr) / 100));
    } else {
      sprDamage = 0;
    }
    result = {
      min:
        (formula.value.magSplit * baseDamage + formula.value.sprSplit * sprDamage) *
        context.damageMultiplier.min *
        variance.min,
      avg:
        (formula.value.magSplit * baseDamage + formula.value.sprSplit * sprDamage) *
        context.damageMultiplier.avg *
        variance.avg,
      max:
        (formula.value.magSplit * baseDamage + formula.value.sprSplit * sprDamage) *
        context.damageMultiplier.max *
        variance.max,
      switchWeapons: switchWeapons,
    };
    return result;
  } else if (
    ['mpMagPhysicalDamage', 'mpMagMagicalDamage', 'mpSprPhysicalDamage', 'mpSprMagicalDamage'].includes(
      formula.value.mechanism,
    )
  ) {
    const secondStat = formula.value.mechanism.startsWith('mpMag') ? 'mag' : 'spr';
    let secondStatValue = getStatCalculatedValue(context, itemAndPassives, secondStat, unitBuild).total;
    let mpStat = getStatCalculatedValue(context, itemAndPassives, 'mp', unitBuild).total;
    let totalCoef = coef * mpStat;
    const mpStatDamage =
      (totalCoef *
        (secondStatValue * secondStatValue) *
        resistModifier *
        weaponImperilCoef *
        elementBoostModifier *
        jumpMultiplier *
        lbMultiplier *
        killerMultiplicator *
        damageResistCoef) /
      (enemyStats.spr * (1 + (enemyStats.buffs.spr - enemyStats.breaks.spr) / 100));

    result = {
      min: (baseDamage + mpStatDamage) * context.damageMultiplier.min * variance.min,
      avg: (baseDamage + mpStatDamage) * context.damageMultiplier.avg * variance.avg,
      max: (baseDamage + mpStatDamage) * context.damageMultiplier.max * variance.max,
      switchWeapons: switchWeapons,
    };
  }
  return result;
}
