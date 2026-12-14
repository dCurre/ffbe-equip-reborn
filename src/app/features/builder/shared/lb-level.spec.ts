import { lbAtLevel } from './lb-level';

describe('lbAtLevel', () => {
  const lb = {
    id: '1',
    name: 'Burst',
    minEffects: [],
    maxEffects: [{ desc: '', effect: { damage: { coef: 3, mechanism: 'physical' }, turns: 2 } }],
  } as any;
  const tables = { '1': { levels: 3, values: { '0.damage.coef': [1, 2.5, 3], '0.turns': [null, 1, 2] } } };

  it('gives the values of the level, and leaves the LB of the unit as it is', () => {
    expect((lbAtLevel(lb, 2, tables).maxEffects[0].effect as any).damage.coef).toBe(2.5);
    expect(lbAtLevel(lb, 1, tables).maxEffects[0].effect).not.toHaveProperty('turns');
    expect(lb.maxEffects[0].effect.damage.coef).toBe(3);
  });

  it('keeps the maximum without a level, at the top one and without a table', () => {
    for (const level of [0, 3, 9]) expect(lbAtLevel(lb, level, tables)).toBe(lb);
    expect(lbAtLevel(lb, 1, {})).toBe(lb);
  });
});
