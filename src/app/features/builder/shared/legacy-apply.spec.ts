import { readFileSync } from 'fs';
import { join } from 'path';
import type { LegacyValues } from '../../../shared/services/legacy';
import { legacyNames, oldPassives, pickLegacy, swapSkills, withLegacy, type PassiveSkill } from './legacy-apply';

const read = <T>(file: string): T => JSON.parse(readFileSync(join(process.cwd(), 'public/ALL', file), 'utf8'));
const values = read<LegacyValues>('legacyValues.json');

describe('legacy values', () => {
  it('gives a skill its old effects and MP, and takes them back', () => {
    const firaga = { id: '20200', mpCost: 20, effects: [{ effect: { damage: { coef: 20 } } }] };
    const today = structuredClone(firaga);
    swapSkills([firaga], values);
    swapSkills([firaga], values);
    expect((firaga.effects[0].effect.damage as { coef: number }).coef).toBe(1.8);
    swapSkills([firaga], null);
    expect(firaga).toEqual(today);
  });

  it('gives a copy of an item with its old stats, and the item of today back', () => {
    const shield = read<Record<string, unknown>[]>('data.json').find((item) => item['id'] === '402001300')!;
    const today = structuredClone(shield);
    const old = withLegacy(shield as never, values) as Record<string, unknown>;
    expect(old['def']).toBe(53);
    expect(shield).toEqual(today);
    expect(withLegacy(old as never, values)).toEqual(old);
    expect(withLegacy(old as never, null)).toBe(shield);
  });

  it('takes the reworked part of a Mastery out of the sum of the passives', () => {
    const mastery: PassiveSkill = {
      id: '209530',
      name: 'Sword Mastery',
      effects: [{ effect: { equipedConditions: ['sword'], 'atk%': 50, 'def%': 50, 'mag%': 50, 'spr%': 50 } }],
    };
    const entries = [{ equipedConditions: ['sword'], 'atk%': 80, 'def%': 50, 'mag%': 50, 'spr%': 50 }];
    oldPassives(entries, [mastery], values);
    expect(entries).toEqual([{ equipedConditions: ['sword'], 'atk%': 80 }]);
    const enhanced = structuredClone(entries);
    oldPassives(enhanced, [mastery], values, new Set(['Sword Mastery']));
    expect(enhanced).toEqual(entries);
  });

  it('names what has an old value, and only that', () => {
    const lookup = { old: (id: string | number) => values.skills[id], item: (id: string | number) => values.items[id] };
    const skills = [
      { id: '209530', name: 'Sword Mastery' },
      { id: '101470', name: 'Last Stand' },
      { id: '1', name: 'Other' },
    ];
    const items = [{ id: '402001300', name: 'Aegis Shield' }, { id: '504202470', name: 'Thunderfall' }, null];
    expect(legacyNames(lookup, skills, items).map((change) => change.name)).toEqual(['Sword Mastery', 'Aegis Shield']);
    // each says what was different
    for (const { changes } of legacyNames(lookup, skills, items)) expect(changes.length).toBeGreaterThan(0);
  });

  it('takes the old values of the chosen ones only', () => {
    const picked = pickLegacy(values, ['402001300'])!;
    expect(Object.keys(picked.items)).toEqual(['402001300']);
    expect(Object.keys(picked.skills)).toEqual([]);
    expect(pickLegacy(values, [])).toBeNull();
  });
});
