import boardsJson from '../../../../public/ALL/esperBoards.json';
import defaults from '../../../../public/ALL/defaultBuilderEspers.json';
import type { CoreEsper } from '../../../core/builder/build-types';
import { esperSkills, type EsperBoard } from './esper-model';

const boards = boardsJson as unknown as Record<string, EsperBoard>;
const names = (esper: CoreEsper): string[] => esperSkills(esper, boards[esper.name]).map((skill) => skill.name);
const game = (name: string): CoreEsper & { global?: CoreEsper } => defaults.find((e) => e.name === name) as never;

describe('esper skills', () => {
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
