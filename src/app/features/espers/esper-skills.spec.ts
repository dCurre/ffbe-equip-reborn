import boardsJson from '../../../../public/ALL/esperBoards.json';
import defaults from '../../../../public/ALL/defaultBuilderEspers.json';
import type { CoreEsper } from '../../../core/builder/build-types';
import espersJson from '../../../../public/ALL/espers.json';
import { esperSkills, SUMMON_PREFIX, type EsperBoard, type EsperSummon } from './esper-model';

const boards = boardsJson as unknown as Record<string, EsperBoard>;
const names = (esper: CoreEsper): string[] => esperSkills(esper, boards[esper.name]).map((skill) => skill.name);
const game = (name: string): CoreEsper & { global?: CoreEsper } => defaults.find((e) => e.name === name) as never;

const summons = (name: string): EsperSummon[] => (espersJson.find((e) => e.id === name)!.summon ?? []) as EsperSummon[];

describe('esper skills', () => {
  it('the evocation of the rarity the Esper has is a damage skill built on its stats', () => {
    const ifrit = game('Ifrit'); // 3 stars, ATK 10000 DEF 6030 MAG 4150 SPR 4630 with its board
    const summon = esperSkills(ifrit, boards['Ifrit'], summons('Ifrit')).find((skill) => skill.id === SUMMON_PREFIX + 'Ifrit')!;
    expect(summon.name).toBe('Hellfire');
    const damage = summon.effects[0].effect!.damage!;
    expect(damage).toMatchObject({ mechanism: 'esperSummon', damageType: 'body', coef: 235, elements: ['fire'] });
    expect(damage.esper).toEqual({ power: (10000 + 6030 + 4150 / 2 + 4630 / 2) / 100, level: 60 });
    // 1 star: the first evocation
    const first = esperSkills({ ...ifrit, rarity: 1, level: 30 }, undefined, summons('Ifrit'))[0];
    expect(first.effects[0].effect!.damage).toMatchObject({ coef: 70, esper: { level: 30 } });
  });

  it('the power of Siren in the save checked in game is 168.075 (stats added before the division)', () => {
    const siren = { ...game('Siren'), atk: 4235, def: 4680, mag: 6175, spr: 6175 };
    const damage = esperSkills(siren, undefined, summons('Siren'))[0].effects[0].effect!.damage!;
    expect(damage.esper!.power).toBeCloseTo(168.075, 9);
  });

  it('an evocation that does not hurt gives no skill', () => {
    expect(esperSkills(game('Carbuncle'), undefined, summons('Carbuncle'))).toEqual([]);
  });

  it('a game Esper teaches the damage abilities of its whole board, with their numbers', () => {
    const odin = game('Odin');
    expect(names(odin)).toContain('Bladeblitz');
    const bladeblitz = esperSkills(odin, boards['Odin']).find((skill) => skill.name === 'Bladeblitz')!;
    expect(bladeblitz.id).toBe('200440');
    expect(bladeblitz.effects[0].effect).toMatchObject({ damage: { mechanism: 'physical', coef: 58 }, area: 'AOE' });
    const ifrit = esperSkills(game('Ifrit'), boards['Ifrit']).find((skill) => skill.name === 'Hell Burner')!;
    expect(ifrit.effects[0].effect).toMatchObject({ damage: { coef: 100, elements: ['fire'] } });
  });

  it('an owned Esper teaches only its selected nodes', () => {
    const odin = { ...game('Odin'), selectedSkills: ['0_0', '0_3'] };
    expect(names(odin)).toEqual(['Bladeblitz']);
    expect(names({ ...odin, selectedSkills: [] })).toEqual([]);
  });

  it('the Global Garuda (1 star) does not teach the abilities of the Japan 3 star board', () => {
    const garuda = game('Garuda');
    expect(names(garuda)).toEqual(expect.arrayContaining(['Tornado', 'Aeroga']));
    const global = names({ ...garuda, ...garuda.global!, name: 'Garuda' });
    expect(global).not.toContain('Tornado');
    expect(global).not.toContain('Aeroga');
  });
});
