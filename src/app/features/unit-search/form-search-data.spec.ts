import type { OwnedUnit } from '../../shared/services/inventory';
import { formSearchData, lockUpgrades, ownedForm, withFormData } from './form-search-data';
import type { SearchUnit, SkillUnit } from './unit-search-model';

const unit = (passives: unknown[], actives: unknown[]): SkillUnit =>
  ({
    id: 'u',
    min_rarity: '5',
    max_rarity: 'NV',
    passives,
    actives,
    magics: [],
    lb: { maxEffects: [] },
  }) as unknown as SkillUnit;

describe('owned rank', () => {
  it('takes the highest rarity owned', () => {
    const mine = (record: Partial<OwnedUnit>) =>
      ownedForm(unit([], []), false, [{ number: 0, farmable: 0, ...record }]);
    expect(mine({ number: 1, base: { '5': 1 } })).toBe('5');
    expect(mine({ number: 1, base: { '6': 1 }, sevenStar: 1 })).toBe('7');
    expect(mine({ sevenStar: 1, nv: 1 })).toBe('NV');
  });

  it('locks the enhancement levels above the owned one', () => {
    const skill = (id: string, name: string) => ({ id, name, rarity: '5', effects: [] });
    const full = unit([], [skill('1', 'Mind Break'), skill('2', 'Mind Break +1'), skill('3', 'Mind Break +2')]);
    Object.assign(full, { enhancementSkills: ['Mind Break'] });
    const ids = (ownedIds: string[]) => lockUpgrades(full, new Set(ownedIds)).actives.map((s) => s.id);
    expect(ids([])).toEqual(['1']);
    expect(ids(['2'])).toEqual(['1', '2']);
    expect(lockUpgrades(full, new Set(['3']))).toBe(full);
  });

  it('reads the search data from the skills', () => {
    const resist = (name: string, percent: number) => ({ effect: { resist: [{ name, percent }] } });
    const data = formSearchData(
      unit(
        [
          { id: '1', name: 'Ward', effects: [resist('fire', 20)] },
          { id: '2', name: 'Ward +1', effects: [resist('fire', 30)] },
        ],
        [{ id: '3', name: 'Break', effects: [{ effect: { area: 'AOE', break: { atk: 40 } } }] }],
      ),
      { id: 'u' } as SearchUnit,
    );
    expect(data.passives.elementalResist).toEqual({ fire: 30 });
    expect(data.actives['AOE']['break']).toEqual({ atk: 40 });
    expect(data.actives['ST']).toEqual({});
  });

  it('counts numbered upgrades once', () => {
    const ward = (id: string, name: string, percent: number) => ({
      id,
      name,
      effects: [{ effect: { resist: [{ name: 'fire', percent }] } }],
    });
    const full = unit([ward('1', 'Ward', 10), ward('2', 'Ward I +1', 30), ward('3', 'Ward II +2', 50)], []);
    expect(formSearchData(full, { id: 'u' } as SearchUnit).passives.elementalResist).toEqual({ fire: 50 });
  });

  it("gives a lower rarity its own innate resistance, not the max rarity's", () => {
    const max = Object.assign(unit([], []), { innate: { resist: [{ name: 'light', percent: 100 }] } });
    const forms = { u: { 'NV_form': { skills: [{ resist: [{ name: 'light', percent: 50 }] }] } } };
    const data = formSearchData(withFormData(max, forms), { id: 'u' } as SearchUnit);
    expect(data.passives.elementalResist).toEqual({ light: 50 });
  });
});
