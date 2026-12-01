import { describe, expect, it } from 'vitest';
import boards from '../../../../public/ALL/esperBoards.json';
import espers from '../../../../public/ALL/espers.json';
import { importEspers } from './esper-import';
import { decodeBoard, EsperBoard, EsperInfo } from './esper-model';
import { gameBoardOuter } from '../../../core/constants/game-ids';

describe('importEspers', () => {
  const run = (board: string) =>
    importEspers([{ id: '2', rarity: 3, level: 60, board }], espers as EsperInfo[], boards as unknown as Record<string, EsperBoard>)[
      'Ifrit'
    ];

  it('reads a Stat Break node of the board of a save', () => {
    // a save of the game: the last bit set is Beast Killer [Stat Break II]
    const ifrit = run('28d006a002000702');
    expect(ifrit.selectedSkills).toHaveLength(14);
    expect(ifrit.selectedSkills).toContain('1_m4');
    expect(ifrit['limitKillers']).toEqual([{ name: 'beast', physical: 20, magical: 20 }]);
  });

  it('numbers the outer nodes as the game data does: the Stat Break ones first', () => {
    // the bits 61 to 65: the nodes 61 to 65 after the center
    expect(decodeBoard('0000000000000007c', gameBoardOuter)).toEqual(['m5_m4', '1_m4', 'm1_4', '5_4', 'm5_m2']);
  });

  it('leaves out an outer node that nothing leads to', () => {
    expect(run('0000000000000002').selectedSkills).toEqual([]);
  });
});
