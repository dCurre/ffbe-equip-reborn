import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DataStorage } from '../../../../core/builder/data-storage';
import type { BuildItem, CoreEsper } from '../../../../core/builder/build-types';
import { ESPER_SLOT } from '../../../../core/builder/slots';
import type { EsperBoard } from '../../espers/esper-model';
import { GameData } from './game-data';
import type { ServerContext } from '../../../shared/services/server-context';
import type { StaticData } from '../../../shared/services/static-data';
import type { Toast } from '../../../shared/services/toast';
import { multicastsMagic } from '../../../../core/formula/formula-queries';
import { chooseGoal } from './build-inputs';
import { BuilderState, type BuilderUnit } from './builder-state';
import { UnitLoader } from './unit-loader';

const CHIZURU = '401013407';
const BLADEBLITZ = '504200440';
const MATERIA_SLOT = 6;
const RAVENHEART = '1100000195';
const ACCESSORY_SLOT = 4;

const read = <T>(file: string): T => JSON.parse(readFileSync(join(process.cwd(), 'public/ALL', file), 'utf8'));

describe('the abilities of the items in the goal select', () => {
  it('offers them tagged by item, keeps them while a search runs, and keeps the item when one is the goal', async () => {
    let searching = false;
    const s = new BuilderState(
      {} as unknown as ServerContext,
      undefined,
      () => null,
      () => searching,
    );
    s.units.set({ [CHIZURU]: read<Record<string, BuilderUnit>>('unitsWithPassives.json')[CHIZURU] });
    const staticData = {
      get: async () => ({ skills: [], actives: [], magics: [], passives: [], lb: { name: 'LB', effects: [] } }),
    } as unknown as StaticData;
    const toast = { show: () => undefined } as unknown as Toast;
    await new UnitLoader(s, staticData, toast, { setUnitBuild: () => undefined } as unknown as DataStorage).choose(
      CHIZURU,
    );
    const materia = read<BuildItem[]>('data.json').find((item) => item.id === BLADEBLITZ)!;
    const build = s.build();
    const option = () => s.goalOptions().find((o) => o.value === 'SKILL_200440');

    expect(option()).toBeUndefined();
    build.setItem(materia, MATERIA_SLOT);
    s.refresh();
    expect(option()?.kind).toBe('materia');

    // a search changes the build at each better one: the select waits for its end
    searching = true;
    build.setItem(null, MATERIA_SLOT);
    s.refresh();
    expect(option()?.kind).toBe('materia');
    searching = false;
    s.refresh();
    expect(option()).toBeUndefined();

    build.setItem(materia, MATERIA_SLOT);
    s.refresh();
    chooseGoal(s, 'SKILL_200440');
    expect(build.fixedItems[MATERIA_SLOT]?.id).toBe(BLADEBLITZ);
    expect(build.formula).toMatchObject({ type: 'skill', id: '200440' });
    // the page shows the select: what it read must not stay when the build changes
    expect(option()?.kind).toBe('materia');

    // the item taken out: its ability is no longer offered, nor the goal
    build.fixedItems[MATERIA_SLOT] = null;
    build.setItem(null, MATERIA_SLOT);
    s.refresh();
    expect(option()).toBeUndefined();
    expect(s.goalChoice()).toBe('physicalDamage');
  });

  it('offers the multicast of an item (Ravenheart: Dualcast, every magic but the blue one) when the unit has magic', async () => {
    const s = new BuilderState({} as unknown as ServerContext);
    s.units.set({ [CHIZURU]: read<Record<string, BuilderUnit>>('unitsWithPassives.json')[CHIZURU] });
    const fire = {
      id: '1',
      name: 'Fire',
      magic: 'black',
      effects: [{ effect: { damage: { mechanism: 'magical', damageType: 'mind', coef: 1 } }, desc: '' }],
    };
    let magics: unknown[] = [];
    const staticData = {
      get: async () => ({ skills: [], actives: [], magics, passives: [], lb: { name: 'LB', effects: [] } }),
    } as unknown as StaticData;
    const toast = { show: () => undefined } as unknown as Toast;
    await new UnitLoader(s, staticData, toast, { setUnitBuild: () => undefined } as unknown as DataStorage).choose(
      CHIZURU,
    );
    const ravenheart = read<BuildItem[]>('data.json').find((item) => item.id === RAVENHEART)!;
    s.build().setItem(ravenheart, ACCESSORY_SLOT);
    s.refresh();
    // nothing to cast twice: shown, not chosen
    expect(s.goalOptions().find((o) => o.value === 'MULTICAST_200150')).toMatchObject({
      disabled: true,
      note: 'No magic',
    });
    chooseGoal(s, 'MULTICAST_200150');
    expect(s.goalChoice()).toBe('physicalDamage');

    // Dispel and Imperil do no damage: not choices of the multicast, as it is not one of the goal select
    magics = [
      fire,
      { id: '2', name: 'Dispel', magic: 'white', effects: [{ effect: { dispel: true }, desc: '' }] },
      {
        id: '3',
        name: 'Imperil',
        magic: 'black',
        effects: [{ effect: { imperil: { fire: 50 }, area: 'ST' }, desc: '' }],
      },
    ];
    s.unitsWithSkills.clear();
    await new UnitLoader(s, staticData, toast, { setUnitBuild: () => undefined } as unknown as DataStorage).choose(
      CHIZURU,
    );
    s.build().setItem(ravenheart, ACCESSORY_SLOT);
    s.refresh();
    expect(s.goalOptions().find((o) => o.value === 'MULTICAST_200150')?.kind).toBe('equip');
    chooseGoal(s, 'MULTICAST_200150');
    expect(s.multicastTimes()).toEqual([0, 1]);
    expect(s.multicastOptions().map((o) => o.name)).toEqual(['Fire']);
    expect(s.build().formula).toMatchObject({ type: 'multicast' });
    expect(s.build().fixedItems[ACCESSORY_SLOT]?.id).toBe(RAVENHEART);

    expect(multicastsMagic('magic', 'white')).toBe(true);
    expect(multicastsMagic(['magic'], 'blue')).toBe(false);
    expect(multicastsMagic(['blackMagic'], 'white')).toBe(false);
  });

  it('a multicast of an item casts the magics the Esper teaches (Ravenheart and Golem: Stone, Stonra, Stonga)', async () => {
    const s = new BuilderState({} as unknown as ServerContext);
    s.units.set({ [CHIZURU]: read<Record<string, BuilderUnit>>('unitsWithPassives.json')[CHIZURU] });
    const staticData = {
      get: async () => ({ skills: [], actives: [], magics: [], passives: [], lb: { name: 'LB', effects: [] } }),
    } as unknown as StaticData;
    const toast = { show: () => undefined } as unknown as Toast;
    await new UnitLoader(s, staticData, toast, { setUnitBuild: () => undefined } as unknown as DataStorage).choose(
      CHIZURU,
    );
    const game = new GameData();
    game.esperBoards = read<Record<string, EsperBoard>>('esperBoards.json');
    const golem = read<CoreEsper[]>('defaultBuilderEspers.json').find((esper) => esper.name === 'Golem')!;
    s.build().setItem(read<BuildItem[]>('data.json').find((item) => item.id === RAVENHEART)!, ACCESSORY_SLOT);
    s.build().setItem(game.esperItem(golem), ESPER_SLOT);
    s.refresh();
    expect(s.goalOptions().find((o) => o.value === 'MULTICAST_200150')?.disabled).toBeFalsy();
    chooseGoal(s, 'MULTICAST_200150');
    expect(s.multicastOptions().map((o) => o.name)).toEqual(expect.arrayContaining(['Stone', 'Stonra', 'Stonga']));
    expect(s.goalOptions().find((o) => o.value === 'SKILL_20130')?.kind).toBe('esper');
  });
});
