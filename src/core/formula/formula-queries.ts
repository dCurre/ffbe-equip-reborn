import type { Formula, FormulaSkill, FormulaUnit } from '../builder/build-types.js';
import type { Effect } from '../skill-data.js';
export function isAttackFormula(formula: Formula): boolean {
  switch (formula.type) {
    case '*':
    case '+':
      return isAttackFormula(formula.value1!) && isAttackFormula(formula.value2!);
    case 'constant':
      return true;
    case 'skill':
      return (
        !formula.lb &&
        (formula.formulaName == 'physicalDamage' ||
          formula.formulaName == 'magicalDamage' ||
          formula.formulaName == 'hybridDamage' ||
          formula.formulaName == 'fixedDamageWithPhysicalMechanism' ||
          formula.formulaName == 'atkDamageWithFixedMechanism')
      );
    default:
      return false;
  }
}

export function getSkillIds(formula: Formula): string[] {
  if (formula.type == 'skill') {
    if (formula.id) {
    }
    return [formula.id!];
  } else if (formula.type == 'multicast') {
    return formula
      .skills!.map((skill) => getSkillIds(skill))
      .reduce((arr: string[], ids: string[]) => {
        if (ids && ids.length > 0) {
          return [...arr, ...ids];
        } else {
          return arr;
        }
      }, []);
  } else if (formula.type == 'condition') {
    return getSkillIds(formula.formula!).concat(getSkillIds(formula.condition!));
  } else if (
    formula.type == 'value' ||
    formula.type == 'constant' ||
    formula.type == 'chainMultiplier' ||
    formula.type == 'elementCondition' ||
    formula.type == 'damage' ||
    formula.type == 'lbFill'
  ) {
    return [];
  } else {
    return getSkillIds(formula.value1!).concat(getSkillIds(formula.value2!));
  }
  return [];
}

/** A multicast casts this colour of magic: `magic` is every colour but blue. */
export function multicastsMagic(type: string[] | string, color: string | undefined): boolean {
  const types = [type].flat();
  return !!color && ((color !== 'blue' && types.includes('magic')) || types.includes(`${color}Magic`));
}

export function getMulticastSkillAbleToMulticast(skills: FormulaSkill[], unit: FormulaUnit) {
  for (var skillList of [unit.actives, unit.passives]) {
    for (var i = skillList.length; i--;) {
      var skill = skillList[i];
      for (var j = skill.effects.length; j--;) {
        if (skill.effects[j].effect && skill.effects[j].effect!.multicast) {
          if (multicaEffectMatch(skill.effects[j].effect!.multicast!, skills)) {
            return skill;
          }
        }
      }
    }
  }
}

export function multicaEffectMatch(multicastEffect: NonNullable<Effect['multicast']>, skills: FormulaSkill[]) {
  if (multicastEffect.time === skills.length) {
    return skills.every((skill) => {
      if (
        multicastEffect.excludedSkills &&
        multicastEffect.excludedSkills.some((excludedSkill) => excludedSkill.id === skill.id)
      )
        return false;
      if (multicastsMagic(multicastEffect.type, skill.magic)) return true;
      if (!skill.magic && [multicastEffect.type].flat().includes('allSkills')) return true;
      if (
        multicastEffect.skills &&
        multicastEffect.skills.some((includedSkill) => skill.id === includedSkill.id)
      )
        return true;
      return false;
    });
  }
  return false;
}

export function hasMulticast(unit: FormulaUnit) {
  var actives = unit.actives;
  for (var i = actives.length; i--;) {
    var skill = actives[i];
    for (var j = skill.effects.length; j--;) {
      if (skill.effects[j].effect && skill.effects[j].effect!.multicast) {
        return true;
      }
    }
  }
  return false;
}

export function hasStack(formula: Formula) {
  if (!formula) {
    return false;
  }
  if (formula.type == 'multicast') {
    for (var i = formula.skills!.length; i--;) {
      if (hasStack(formula.skills![i])) {
        return true;
      }
    }
    return false;
  } else if (formula.type == 'skill') {
    return formula.stack;
  } else if (formula.type == 'condition') {
    return hasStack(formula.formula!);
  } else {
    return false;
  }
}
