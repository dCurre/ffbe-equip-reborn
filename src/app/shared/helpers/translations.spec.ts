import { translateItems, translateUnits } from './translations';

describe('translateItems', () => {
  it('gives the translated name and special lines, and keeps the English wiki page', () => {
    const items = [
      { id: '1', name: 'Avenger', atk: 54, special: ['[Berserker|ability_41.png]:Gain berserk', 'twoHanded'] },
      { id: '2', name: 'Sword of Kings', wikiEntry: 'Sword_of_Kings_(DQ)' },
      { id: '3', name: '憤怒の剣' },
    ];
    const [avenger, sword, untouched] = translateItems(items, {
      names: { 1: 'Rächer', 2: 'Königsschwert' },
      texts: { '[Berserker|ability_41.png]:Gain berserk': '[Berserker|Berserker|ability_41.png]:Berserker' },
    });
    expect(avenger).toEqual({
      id: '1',
      name: 'Rächer',
      wikiEntry: 'Avenger',
      atk: 54,
      special: ['[Berserker|Berserker|ability_41.png]:Berserker', 'twoHanded'],
    });
    expect(sword.wikiEntry).toBe('Sword_of_Kings_(DQ)');
    expect(untouched).toBe(items[2]);
    expect(items[0].name).toBe('Avenger'); // the English data is not changed
  });
});

describe('translateUnits', () => {
  it('gives the translated names of a unit and of its forms', () => {
    const units = {
      7: { name: 'Rain', '6_form': { name: 'Rain 6', atk: 1 } },
      8: { name: 'Lasswell BS', wikiEntry: 'Lasswell' },
      9: { name: 'Fina' },
    };
    const result = translateUnits(units, {
      7: { name: 'Regen', '6_form': 'Regen 6', '5_form': 'none' },
      8: { name: 'Lasswell BS*' },
    });
    expect(result['7']).toEqual({
      name: 'Regen',
      wikiEntry: 'Rain',
      '6_form': { name: 'Regen 6', atk: 1, wikiEntry: 'Rain 6' },
    });
    expect(result['8']['wikiEntry' as 'name']).toBe('Lasswell');
    expect(result['9']).toBe(units[9]);
    expect(units[7].name).toBe('Rain');
  });
});
