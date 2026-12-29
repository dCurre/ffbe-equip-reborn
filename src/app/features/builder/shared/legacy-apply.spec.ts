import { readFileSync } from 'fs';
import { join } from 'path';
import type { LegacyValues } from '../../../shared/services/legacy';
import {
  hideSkills,
  legacyNames,
  oldPassives,
  pickLegacy,
  removePassives,
  swapSkills,
  withLegacy,
  type PassiveSkill,
} from './legacy-apply';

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

  it('takes away the skills a unit did not have yet, and gives them back', () => {
    const { skills: file } = { skills: read<Record<string, never>>('unitsWithSkill.json')['213000105'] as any };
    const today = [file.actives.length, file.passives.length];
    const unit = read<Record<string, any>>('unitsWithPassives.json')['213000105'];
    const picked = pickLegacy(values, ['800392', '800411'])!;

    expect(hideSkills(file, { id: '213000105', max_rarity: '5' }, picked)).toEqual([]);
    const hidden = hideSkills<any>(file, { id: '213000105', max_rarity: '6' }, picked);
    expect(hidden.map((skill) => skill.name)).toEqual(["Humanity's Focus"]);
    // Lightning Fast and the Double Gestalt it unlocks
    expect([file.actives.length, file.passives.length]).toEqual([today[0] - 2, today[1] - 1]);

    const [entry] = structuredClone(unit.skills);
    removePassives([entry], hidden);
    expect(entry['atk%']).toBe(unit.skills[0]['atk%'] - 120);
    expect(entry.dualWielding).toBeUndefined();
    expect(entry.skillEnhancement).toBeUndefined();
    expect(entry.replaceLb).toBeUndefined();

    hideSkills(file, { id: '213000105', max_rarity: '6' }, null);
    expect([file.actives.length, file.passives.length]).toEqual(today);
  });

  it('finds every removed skill in its unit, and takes its passive out of the sum of the bonuses', () => {
    const files = read<Record<string, any>>('unitsWithSkill.json');
    const units = read<Record<string, any>>('unitsWithPassives.json');
    const unchanged: string[] = [];
    for (const unitId of new Set(Object.values(values.removed).flat())) {
      const ids = Object.keys(values.removed).filter((id) => values.removed[id].includes(unitId));
      const file = structuredClone(files[unitId]);
      const all = [...file.actives, ...file.magics, ...file.passives].map((skill) => String(skill.id));
      expect(ids.filter((id) => !all.includes(id))).toEqual([]);
      const max = { id: unitId, max_rarity: '7' };
      const entries = structuredClone(units[unitId].skills);
      removePassives(entries, hideSkills<any>(file, max, pickLegacy(values, ids)));
      expect(JSON.stringify(entries)).not.toMatch(/:-\d|NaN|null/);
      if (JSON.stringify(entries) === JSON.stringify(units[unitId].skills)) unchanged.push(unitId);
    }
    // these units lose abilities and multicasts only (Amarant, Nyx, Ramza, Orlandeau and others): nothing of theirs is in the sum
    expect(unchanged.sort()).toEqual([
      '100010405', '100019905', '100025705', '100027405', '100027605', '100032207', '100032217', '100033007',
      '100033017', '202001907', '203001605', '209000803', '210000303', '210001805', '213001305', '215001105',
      '253000105', '253000115', '253000215', '253000805', '331000105', '401002705', '401006805', '401006905',
    ]);
  });

  it('takes the old values of the chosen ones only', () => {
    const picked = pickLegacy(values, ['402001300'])!;
    expect(Object.keys(picked.items)).toEqual(['402001300']);
    expect(Object.keys(picked.skills)).toEqual([]);
    expect(pickLegacy(values, [])).toBeNull();
  });
});
