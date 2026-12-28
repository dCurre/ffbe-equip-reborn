import { BoardNode } from './esper-model';
import { nodeView } from './node-view';

const node = (special?: string[]): BoardNode => ({ position: [1, 1], cost: { SP: 10 }, children: [], special });

describe('node view details', () => {
  it('gives the name and the description of every ability of a node', () => {
    const { details } = nodeView(
      node([
        '[Water|ability_23.png]:Magic water damage (1.2x, MAG) to one enemy',
        '[Water|ability_23.png]:Reduce resistance to Water by 100% for 5 turns to one enemy',
      ]),
    );
    expect(details).toEqual([
      { name: 'Water', description: 'Magic water damage (1.2x, MAG) to one enemy' },
      { name: 'Water', description: 'Reduce resistance to Water by 100% for 5 turns to one enemy' },
    ]);
  });

  it('keeps the brackets inside a name', () => {
    const { details } = nodeView(
      node(['[Bird Killer [Stat Break I]|ability_79.png]:Increase physical and magic damage against Avians by 10%']),
    );
    expect(details[0].name).toBe('Bird Killer [Stat Break I]');
  });

  it('explains the ST Reflection Boost, which has no description in the data', () => {
    const boost = { hp: 20, mp: 20, atk: 20, def: 20, mag: 20, spr: 20 };
    const { details } = nodeView({ ...node(), esperStatsBonus: boost });
    expect(details).toEqual([
      { name: 'ST Reflection Boost', description: 'Increase the stats this Esper gives to its unit by 20%' },
    ]);
  });

  it('links an ability to its wiki page, without the Stat Break level and not when the wiki has no page', () => {
    const wiki = (name: string) => nodeView(node([`[${name}|ability_1.png]:text`])).wiki;
    expect(wiki("Hero's Rime")).toBe("https://exvius.fandom.com/wiki/Hero's_Rime");
    expect(wiki('Bird Killer [Stat Break II]')).toBe('https://exvius.fandom.com/wiki/Bird_Killer');
    expect(wiki('Magic Boost+')).toBe('https://exvius.fandom.com/wiki/Magic_Boost%2B');
    expect(wiki('Garuda Evocation')).toBeUndefined();
  });

  it('has no details for a node without abilities', () => {
    expect(nodeView(node()).details).toEqual([]);
  });
});
