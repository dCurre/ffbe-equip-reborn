import { describe, expect, it } from 'vitest';
import { detectImportKind } from './import-kind';
import {
  challengesFromSave,
  clearedFromSave,
  colosseumFromSave,
  consumablesFromSaveFile,
  espersFromSave,
  itemsFromSave,
  saveSource,
  scoresFromSave,
  toSiteIds,
  unitsFromSave,
} from './save-import';

describe('detectImportKind', () => {
  it('knows each kind of file of the game', () => {
    expect(detectImportKind([{ id: '100000102', level: 80, tmr: 1 }])).toBe('units');
    expect(detectImportKind([{ itemId: '904000103', itemQty: '12' }])).toBe('consumables');
    expect(detectImportKind([{ id: '200000030', count: 2 }])).toBe('inventory');
    expect(detectImportKind([{ id: '1', rarity: 5, level: 60, board: 'abc' }])).toBe('espers');
  });

  it('knows the full save and reads its units and consumables', () => {
    const save = {
      identity: { handle_name: 'x' },
      roster: [
        { master_id: '100000102', level: 80, nv_ex_level: 2 },
        { master_id: '904000105', level: 1 },
      ],
      beasts: [{ esper_id: '1', rarity: 3, level: 60, board: '62c14', cp: 715 }],
      vision_cards: [{ vc_id: '100000501', level: 3 }],
      inventory: {
        equipment: [{ item_id: 302000100, count: 2 }],
        items: [
          { item_type: 22, item_id: 504243486, count: 1 },
          { item_type: 20, item_id: 290050100, count: 142 },
          { item_type: 20, item_id: 290020400, count: 0 },
          { item_type: 23, item_id: 100, count: 9 },
        ],
      },
    };
    expect(detectImportKind(save)).toBe('save');
    expect(detectImportKind({ ...save, roster: [] })).toBe('empty');
    expect(unitsFromSave(save)).toEqual([{ id: '100000102', level: 80, tmr: 1000, stmr: 1000, exRank: 2, overLevel: 0, lbLevel: 0, statPots: [0, 0, 0, 0, 0, 0], enhanced: {} }]);
    expect(espersFromSave(save)).toEqual([{ id: '1', rarity: 3, level: 60, board: '62c14' }]);
    expect(itemsFromSave(save)).toEqual([
      { id: '302000100', count: 2 },
      { id: '504243486', count: 1 },
      { id: '100000501', count: 1, level: 3 },
    ]);
    expect(consumablesFromSaveFile(save)).toEqual([{ itemId: '290050100', itemQty: '142' }]);
    expect(clearedFromSave(save)).toEqual([]);
    expect(clearedFromSave({ ...save, progress: { cleared_missions: ['8991101', 'x', null] } })).toEqual([8991101]);
  });

  it('tells the project that wrote the save, FFBE Offline without a usable source', () => {
    const roster = [{ master_id: '100000102', level: 1 }];
    expect(saveSource({ roster, source: { name: 'FFBE ReVision', version: '2026-12-02' } })).toBe(
      'FFBE ReVision 2026-12-02',
    );
    expect(saveSource({ roster, source: { name: 'FFBE ReVision' } })).toBe('FFBE ReVision');
    expect(saveSource({ roster })).toBe('FFBE Offline');
    for (const source of [null, 'x', {}, { name: ' ', version: 3 }]) {
      expect(saveSource({ roster, source } as never)).toBe('FFBE Offline');
    }
  });

  it('reads the TMR / STMR progress and the enhanced equipment of the save', () => {
    const save = {
      roster: [{ master_id: '100000107', level: 1, affinity_points: ['', '1000'] }],
      inventory: { equipment: [{ item_id: 1100000702, count: 0 }] },
      exvius_equipment_growth: {
        items: { '1520000000': { item_id: '1100000702', abilities: [{ kind: 24, id: '410415' }] } },
      },
    };
    expect(unitsFromSave({ roster: [{ master_id: '100000102', level: 1, affinity_points: null }] })[0].tmr).toBe(1000);
    expect(unitsFromSave(save)).toEqual([{ id: '100000107', level: 1, tmr: 0, stmr: 1000, exRank: 0, overLevel: 0, lbLevel: 0, statPots: [0, 0, 0, 0, 0, 0], enhanced: {} }]);
    expect(itemsFromSave(save)).toEqual([
      { id: '1100000702', count: 0 },
      { id: '1100000702', count: 1, enhancements: ['410415'] },
    ]);
  });

  it('reads the completed missions of the save as their positions in the stage', () => {
    const save = {
      roster: [],
      progress: {
        cleared_challenges: {
          '1110201': ['11102010', '11102013'],
          '10970101': ['109701011', '109701014'], // a stage that counts from 1
          '9460201': [],
          '9460202': 'x',
        },
      },
    };
    expect(challengesFromSave(save)).toEqual({ '1110201': [0, 3], '10970101': [0, 3] });
    expect(challengesFromSave({ roster: [] })).toEqual({});
  });

  it('reads the Colosseum rounds beaten and the best scores of the save', () => {
    const save = {
      roster: [],
      exvius_colosseum: { rounds: { '10101': { boss_wins: 1 }, '10102': { boss_wins: 0 } } },
      exvius_tfa: { seasons: { '710401': { mission: '71040101', best_score: 50000 } } },
      exvius_parade: { seasons: { '955': { bests: { '9550502': { '7HSK9eBV': '167400' }, '9550501': {} } } } },
    };
    expect(colosseumFromSave(save)).toEqual([10101]);
    expect(scoresFromSave(save)).toEqual({ '9550502': 167400, '71040101': 50000 });
    expect(scoresFromSave({ roster: [] })).toEqual({});
  });

  it('reads the favourite units of the save', () => {
    const save = { roster: [{ master_id: '100000107', level: 1, favourite: 1 }] };
    expect(unitsFromSave(save)[0].favourite).toBe(true);
  });

  it('gives the entries of a save the ids of the site, and leaves out the ids the table does not list', () => {
    const table = { same: ['100000102'], other: { '800000105': '100000105' } };
    const entries = [{ id: '100000102' }, { id: '800000105' }, { id: '401008507' }];
    expect(toSiteIds(entries, table)).toEqual({
      known: [{ id: '100000102' }, { id: '100000105' }],
      unknown: ['401008507'],
    });
  });

  it('takes a list with every Esper', () => {
    const espers = Array.from({ length: 21 }, (_, i) => ({ id: String(i + 1), rarity: 1, level: 1, board: '' }));
    expect(detectImportKind(espers)).toBe('espers');
  });

  it('tells an empty list and what is not a list of the game', () => {
    expect(detectImportKind([])).toBe('empty');
    expect(detectImportKind({ id: '100000102', level: 80, tmr: 1 })).toBeNull();
    expect(detectImportKind('text')).toBeNull();
    expect(detectImportKind([{ name: 'something else' }])).toBeNull();
    // one entry of another kind: the file is not that kind
    expect(
      detectImportKind([
        { id: '200000030', count: 2 },
        { itemId: '904000103', itemQty: '12' },
      ]),
    ).toBeNull();
  });
});
