import {
  choiceFromFormula,
  formulaByGoal,
  goalOptions,
  parseChainMultiplier,
  resolveGoal,
  withConditions,
} from './goal';
import type { SkillUnit } from '../../unit-search/unit-search-model';

const emptyUnit = () =>
  ({
    lb: { name: 'Burst', minEffects: [], maxEffects: [], effects: [] },
    actives: [],
    passives: [],
    magics: [],
  }) as unknown as SkillUnit;

describe('builder goal', () => {
  it('offers the default goals first, then the skills of the unit', () => {
    const options = goalOptions(emptyUnit());
    expect(options[0].value).toBe('heal');
    expect(options.some((o) => o.value === 'physicalDamage' && o.kind === 'damage')).toBe(true);
    expect(options.find((o) => o.value === 'hp')?.kind).toBe('stat');
  });

  it('offers one LB: the one a learned passive puts in place of the base one, else the base one', () => {
    const damage = (coef: number) => [
      { effect: { damage: { mechanism: 'physical', damageType: 'body', coef } }, desc: '' },
    ];
    const unit = (rarity: number, level: number) =>
      ({
        ...emptyUnit(),
        lb: { name: 'Army of One', minEffects: damage(4), maxEffects: damage(4.1) },
        passives: [
          {
            id: '1',
            name: 'Focus',
            rarity,
            level,
            effects: [
              {
                effect: { replaceLb: { name: 'Army of One', minEffects: damage(42), maxEffects: damage(48) } },
                desc: '',
              },
            ],
          },
        ],
      }) as unknown as SkillUnit;
    const lbs = (u: SkillUnit, level?: number) =>
      goalOptions(u, level)
        .filter((o) => o.kind === 'lb')
        .map((o) => o.value);
    // Lightning: the passive comes at 6★ level 1, the base LB is never used
    expect(lbs(unit(6, 1))).toEqual(['LB_REPLACED']);
    // a 7★ passive at level 101: the base LB up to level 100
    expect(lbs(unit(7, 101), 100)).toEqual(['LB']);
    expect(lbs(unit(7, 101), 101)).toEqual(['LB_REPLACED']);
    expect(lbs(emptyUnit())).toEqual([]);
  });

  it('shows a multicast with nothing to cast disabled, saying what is missing', () => {
    const multicast = (id: string, type: string[]) => ({
      id,
      name: `Cast ${id}`,
      effects: [{ effect: { multicast: { time: 2, type } }, desc: '' }],
    });
    const unit = {
      ...emptyUnit(),
      passives: [
        multicast('1', ['blackMagic']),
        multicast('2', ['skills']),
        multicast('3', ['whiteMagic', 'allSkills']),
      ],
    } as unknown as SkillUnit;
    const notes = goalOptions(unit)
      .filter((o) => o.value.startsWith('MULTICAST_'))
      .map((o) => [o.value, o.disabled, o.note]);
    expect(notes).toEqual([
      ['MULTICAST_3', true, 'No skill'],
      ['MULTICAST_2', true, 'No ability'],
      ['MULTICAST_1', true, 'No magic'],
    ]);
  });

  it('gives the formula of a default goal', () => {
    expect(resolveGoal('physicalDamage', emptyUnit())).toEqual({
      goal: 'physicalDamage',
      formula: formulaByGoal['physicalDamage'],
    });
    expect(resolveGoal('', emptyUnit())).toBeNull();
  });

  it('reads the chain multiplier', () => {
    expect(parseChainMultiplier('')).toBe(1);
    expect(parseChainMultiplier('2,5')).toBe(2.5);
    expect(parseChainMultiplier('max')).toBe('MAX');
    expect(parseChainMultiplier('abc')).toBe(1);
  });

  it('wraps the formula with the chain multiplier', () => {
    const conditions = { forcedElements: [], ailmentImunity: [], elementalResist: {}, various: [] };
    const formula = withConditions(formulaByGoal['atk'], conditions, 2);
    expect(JSON.stringify(formula)).toContain('chainMultiplier');
  });

  it('finds the choice again from a formula', () => {
    const pots = { atk: 10, mag: 20 };
    expect(choiceFromFormula(null, null, emptyUnit(), pots).choice).toBe('magicalDamage');
    expect(choiceFromFormula(null, null, emptyUnit(), { atk: 20, mag: 10 }).choice).toBe('physicalDamage');
    expect(choiceFromFormula('hp', formulaByGoal['hp'], emptyUnit(), pots).choice).toBe('hp');
    expect(choiceFromFormula('custom', formulaByGoal['mag'], emptyUnit(), pots).choice).toBe('mag');
  });
});
