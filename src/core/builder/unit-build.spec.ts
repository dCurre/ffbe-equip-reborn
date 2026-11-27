import { describe, expect, it } from 'vitest';
import { UnitBuild } from './unit-build';

describe('UnitBuild.prepareEquipable', () => {
  it('does not count the item of the ignored slot for the dual wield', () => {
    const build = new UnitBuild();
    build.setUnit({ equip: ['sword', 'lightShield'], skills: [], stats: { maxStats: {} } });
    build.build[1] = { id: '1', type: 'sword', special: ['dualWield'] };

    expect(build.prepareEquipable()[1]).toEqual(['sword', 'lightShield']);
    expect(build.prepareEquipable(1)[1]).toEqual(['lightShield']);
  });
});
