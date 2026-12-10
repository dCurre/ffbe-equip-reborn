import {
  dungeonProgress,
  eventKey,
  eventType,
  isClashOfWills,
  linkedMonster,
  matchingDungeons,
  matchingStages,
  Monster,
  monsterHits,
  monsterRef,
  questCount,
  savedSort,
  saveSort,
  sortEvents,
  dungeonGroups,
  stageLabel,
} from './events-model';

describe('events model', () => {
  it('finds the monster a link to the Builder points to', () => {
    const data = { monsters: [{ name: 'Knight' }, { name: 'Wolf' }] as Monster[], missions: { 7: [1, 0] } };
    expect(linkedMonster(data, monsterRef(data, 7, 0))?.name).toBe('Knight');
    for (const wrong of ['7.2', '8.0', '7', '', 'constructor.0']) expect(linkedMonster(data, wrong)).toBeUndefined();
  });

  it('opens in the order chosen last, else the oldest first', () => {
    localStorage.removeItem('eventsSort');
    expect(savedSort()).toEqual({ by: 'date', descending: false });
    saveSort({ by: 'name', descending: true });
    expect(savedSort()).toEqual({ by: 'name', descending: true });
    localStorage.setItem('eventsSort', 'broken');
    expect(savedSort()).toEqual({ by: 'date', descending: false });
    localStorage.removeItem('eventsSort');
  });

  const events = [
    { name: 'Rush #10', date: '2018-01-01' },
    { name: 'Undated' },
    { name: 'Rush #2', date: '2017-01-01' },
  ];
  const names = (by: 'name' | 'date', descending: boolean) => sortEvents(events, { by, descending }).map((e) => e.name);

  it('sorts by name, reading the numbers as numbers', () => {
    expect(names('name', false)).toEqual(['Rush #2', 'Rush #10', 'Undated']);
    expect(names('name', true)).toEqual(['Undated', 'Rush #10', 'Rush #2']);
  });

  it('sorts by date, with the undated events always last', () => {
    expect(names('date', false)).toEqual(['Rush #2', 'Rush #10', 'Undated']);
    expect(names('date', true)).toEqual(['Rush #10', 'Rush #2', 'Undated']);
  });

  it('tells apart two areas of the story with the same name', () => {
    expect(eventKey({ name: 'Rovina Ruins', area: 1318 })).not.toBe(eventKey({ name: 'Rovina Ruins', area: 1321 }));
  });

  it('counts the dungeons with every stage completed', () => {
    const area = {
      name: 'Area',
      dungeons: [
        { id: 1, name: 'a', missions: [{ id: 11, name: null }] },
        {
          id: 2,
          name: 'b',
          missions: [
            { id: 21, name: null },
            { id: 22, name: null },
          ],
        },
      ],
    };
    // the second dungeon has a stage left
    expect(dungeonProgress(area, new Set([11, 22, 99]))).toEqual({ done: 1, total: 2 });
  });

  it('reads the type without the marks of the schedule', () => {
    expect(eventType({ name: 'a', kind: '[Rerun] King Mog events' })).toBe('King Mog Event');
    expect(eventType({ name: 'a', kind: 'Chamber of Arms trial-1' })).toBe('Chamber of Arms trial');
    expect(eventType({ name: 'a' })).toBe('');
  });

  it('finds the dungeons of an event, and the stages they do not already say, with the stage to open', () => {
    const amon = {
      id: 1,
      name: 'Scorn of Amon',
      missions: [
        { id: 1, name: 'Scorn of Amon - INT' },
        { id: 2, name: 'Amon Returns' },
        { id: 3, name: null },
      ],
    };
    const event = { name: 'Chamber', dungeons: [amon] };
    expect(matchingDungeons(event, 'amon')).toEqual([{ name: 'Scorn of Amon', stage: 1 }]);
    expect(matchingStages(event, 'amon')).toEqual([{ name: 'Amon Returns', stage: 2 }]);
    expect(matchingStages(event, 'int')).toEqual([{ name: 'Scorn of Amon - INT', stage: 1 }]);
    expect(matchingDungeons({ name: 'Scorn of Amon', dungeons: [amon] }, 'amon')).toEqual([]);
  });

  it('lists each monster of an event once, with the first stage that has it', () => {
    const monster = (name: string) => ({ name }) as Monster;
    const data = { monsters: [monster('Ifrit'), monster('Bomb')], missions: { 1: [0], 2: [0, 1] } };
    const missions = [1, 2, 3].map((id) => ({ id, name: null }));
    expect(monsterHits({ name: 'a', dungeons: [{ id: 1, name: null, missions }] }, data)).toEqual([
      { name: 'Ifrit', stage: 1 },
      { name: 'Bomb', stage: 2 },
    ]);
  });

  it('shortens the name of a stage on its tab', () => {
    expect(stageLabel('Omega Spawn Lvl. 1', 'Omega Spawn')).toBe('Lvl. 1');
    expect(stageLabel('Chamber of Arms - Mech of Fury', 'Elnath', 'Chamber of Arms')).toBe('Mech of Fury');
    expect(stageLabel('Cactuar Dunes', 'Cactuar Dunes')).toBe('Cactuar Dunes');
  });

  it('counts the dungeons with stages as quests', () => {
    const mission = { id: 1, name: null };
    const dungeons = [
      { id: 1, name: null, missions: [mission, mission] },
      { id: 2, name: null, missions: [mission] },
      { id: 3, name: null, missions: [] },
    ];
    expect(questCount({ name: 'a', dungeons })).toBe(2);
  });
});

describe('dungeonGroups', () => {
  const dungeon = (id: number, name: string) => ({ id, name, missions: [] });
  it('puts an EXT dungeon after its base', () => {
    const base = dungeon(1, 'Scorn of the Intangir');
    const armor = dungeon(2, 'Scorn of the Armor of Oppression');
    const ext = dungeon(1, 'Scorn of the Intangir - EXT');
    const armorExt = dungeon(3, 'Armor of Oppression - EXT');
    const alone = dungeon(4, 'Rufus Shinra - EXT');
    expect(dungeonGroups([base, armor, ext, armorExt, alone])).toEqual([[base, ext], [armor, armorExt], [alone]]);
  });
});

describe('isClashOfWills', () => {
  const events = [
    {
      name: 'Clash of Wills: The Empress from Beyond',
      dungeons: [{ id: 1, name: null, missions: [{ id: 101, name: null }] }],
    },
    { name: 'Trial of the Creator', dungeons: [{ id: 2, name: null, missions: [{ id: 201, name: null }] }] },
  ];

  it('is true for a mission of a Clash of Wills event, false for any other', () => {
    expect(isClashOfWills(events, 101)).toBe(true);
    expect(isClashOfWills(events, 201)).toBe(false);
    expect(isClashOfWills(events, 999)).toBe(false);
  });
});
