import { describe, expect, it } from 'vitest';
import { UnitBuild } from './unit-build.js';
import { UnitForm } from './unit-form.js';
import type { BuildItem, CoreUnit, Formula, Slot } from './build-types.js';

const stats = (value: number) => ({ hp: value, mp: value, atk: value, def: value, mag: value, spr: value });

// a unit cut down to what the tests read
const unit = (extra: Partial<CoreUnit> = {}): CoreUnit =>
  ({
    id: '1',
    equip: ['sword', 'dagger', 'lightShield', 'hat', 'robe'],
    skills: [] as BuildItem[],
    stats: { minStats: stats(100), maxStats: stats(1000), pots: stats(10) },
    ...extra,
  }) as CoreUnit;

function buildOf(data: CoreUnit = unit()): UnitBuild {
  const build = new UnitBuild();
  build.setUnit(data);
  return build;
}

describe('UnitBuild equipable types', () => {
  it('gives each slot the types of the unit', () => {
    expect(buildOf().prepareEquipable()).toEqual([
      ['sword', 'dagger'],
      ['lightShield'],
      ['hat'],
      ['robe'],
      ['accessory'],
      ['accessory'],
      ['materia'],
      ['materia'],
      ['materia'],
      ['materia'],
      [],
      ['esper'],
      [],
    ]);
  });

  it('opens the EX ability slot to an NV+ unit', () => {
    expect(buildOf(unit({ nvPlus: true })).prepareEquipable()[12]).toEqual(['materia']);
  });

  it('opens the vision card slot to a unit that can equip it', () => {
    expect(buildOf(unit({ equip: ['visionCard'] })).prepareEquipable()[10]).toEqual(['visionCard']);
  });

  it('adds the types an equipped item or skill allows, and removes the banned ones', () => {
    const build = buildOf();
    build.build[6] = { id: 'a', type: 'materia', allowUseOf: 'axe' };
    build.build.push({ allowUseOf: ['helm'] });
    expect(build.getCurrentUnitEquip()).toEqual([...unit().equip, 'accessory', 'materia', 'helm', 'axe']);

    build.toogleEquipableType('sword');
    expect(build.equipable[0]).toEqual(['dagger', 'axe']);
    expect(build.bannedEquipableTypes).toEqual(['sword']);
    build.toogleEquipableType('sword');
    expect(build.equipable[0]).toEqual(['sword', 'dagger', 'axe']);

    build.bannedEquipableTypes = ['dagger'];
    expect(build.equipable[0]).toEqual(['sword', 'axe']);
  });

  it('does not count the item of the ignored slot for the dual wield', () => {
    const build = buildOf(unit({ equip: ['sword', 'lightShield'] }));
    build.build[1] = { id: '1', type: 'sword', special: ['dualWield'] };

    expect(build.prepareEquipable()[1]).toEqual(['sword', 'lightShield']);
    expect(build.prepareEquipable(1)[1]).toEqual(['lightShield']);
  });

  it('counts a dual wield skill from its level', () => {
    const build = buildOf(unit({ skills: [{ special: ['dualWield'], levelCondition: 110 }] }));
    expect(build.hasDualWield()).toBe(false);
    build.level = 110;
    expect(build.hasDualWield()).toBe(true);
  });

  it('counts a dual wield skill of one item (or group of items) only with it equipped', () => {
    const build = buildOf(unit({ skills: [{ special: ['dualWield'], equipedConditions: [['11', '12']] }] }));
    expect(build.hasDualWield()).toBe(false);
    expect(build.hasDualWieldIfItemEquiped('12')).toBe(true);
    expect(build.hasDualWieldIfItemEquiped('13')).toBe(false);
    build.build[0] = { id: '12', type: 'sword' };
    expect(build.hasDualWield()).toBe(true);
    expect(build.hasDualWield(0)).toBe(false);
  });

  it('counts a dual wield skill with two conditions as always active', () => {
    expect(
      buildOf(unit({ skills: [{ special: ['dualWield'], equipedConditions: ['11', '12'] }] })).hasDualWield(),
    ).toBe(true);
  });

  it('opens the off hand to the weapons of a partial dual wield', () => {
    const build = buildOf(unit({ skills: [{ partialDualWield: ['gun'] }] }));
    expect(build.getPartialDualWield()).toEqual(['gun']);
    expect(build.prepareEquipable()[1]).toEqual(['lightShield']);
    build.build[0] = { id: 'g', type: 'gun' };
    expect(build.prepareEquipable()[1]).toEqual(['gun', 'lightShield']);
    build.build[0] = { id: 's', type: 'sword' };
    expect(build.getPartialDualWield()).toBeNull();
  });

  it('reads the partial dual wield of an item', () => {
    const build = buildOf();
    build.build[6] = { id: 'm', type: 'materia', partialDualWield: ['dagger'] };
    expect(build.getPartialDualWield()).toEqual(['dagger']);
  });

  it('wants the items the skills of the unit ask for, not the types and elements', () => {
    const skills = [{ equipedConditions: ['sword', 'fire', '11'] }, { equipedConditions: [['12', '13'], '11'] }];
    expect(buildOf(unit({ skills })).desirableItemIds).toEqual(['11', '12', '13']);
  });
});

describe('UnitBuild.getItemSlotFor', () => {
  const slotFor = (fixed: Record<number, BuildItem>, item: BuildItem, forceDoubleHand = false, data = unit()) => {
    const build = buildOf(data);
    for (const [slot, value] of Object.entries(fixed)) build.fixItem(value, Number(slot));
    build.prepareEquipable();
    return build.getItemSlotFor(item, forceDoubleHand);
  };
  const sword = { id: 's', type: 'sword' };

  it('puts a weapon in the main hand, or in the off hand with the dual wield', () => {
    expect(slotFor({}, sword)).toBe(0);
    expect(slotFor({ 1: sword }, sword)).toBe(0);
    expect(slotFor({ 0: sword }, sword)).toBe(-1);
    expect(slotFor({ 0: sword }, { ...sword, special: ['dualWield'] })).toBe(1);
    expect(slotFor({ 0: sword }, { ...sword, partialDualWield: ['sword'] })).toBe(1);
    expect(slotFor({ 0: sword, 1: sword }, sword)).toBe(-1);
    expect(slotFor({ 1: sword }, sword, true)).toBe(-1);
  });

  it('puts the other items in the first free slot of their type', () => {
    for (const [type, slots] of [
      ['lightShield', [1]],
      ['hat', [2]],
      ['robe', [3]],
      ['accessory', [4, 5]],
      ['materia', [6, 7, 8, 9]],
    ] as [string, number[]][]) {
      const fixed: Record<number, BuildItem> = {};
      for (const slot of slots) {
        expect(slotFor(fixed, { id: type, type })).toBe(slot);
        fixed[slot] = { id: `${type}${slot}`, type };
      }
      expect(slotFor(fixed, { id: type, type })).toBe(-1);
    }
  });

  it('puts an EX ability only in the EX ability slot of an NV+ unit, and no other materia there', () => {
    const ex = { id: 'x', type: 'materia', exAbility: true };
    const nvPlus = unit({ nvPlus: true });
    expect(slotFor({}, ex, false, nvPlus)).toBe(12);
    expect(slotFor({ 12: ex }, ex, false, nvPlus)).toBe(-1);
    expect(slotFor({}, ex)).toBe(-1);
    const materia = { id: 'm', type: 'materia' };
    expect(slotFor({ 6: materia, 7: materia, 8: materia, 9: materia }, materia, false, nvPlus)).toBe(-1);
  });

  it('puts an esper in its slot even when taken, and nothing else', () => {
    expect(slotFor({ 11: { id: 'e', type: 'esper' } }, { type: 'esper' })).toBe(11);
    expect(slotFor({}, { type: 'visionCard' })).toBe(-1);
  });
});

describe('UnitBuild involved stats', () => {
  const involved = (formula: Formula, data: CoreUnit = unit()) => {
    const build = buildOf(data);
    build.formula = formula;
    return [...build.involvedStats].sort();
  };
  const damage = (value: Record<string, unknown>): Formula => ({ type: 'damage', value });

  it('reads the stats of a value, of a sum and of a condition', () => {
    expect(involved({ type: 'value', name: 'atk' })).toEqual(['atk']);
    expect(involved({ type: 'value', name: 'atkDamageWithFixedMechanism', lb: true })).toEqual(
      ['atk', 'meanDamageVariance', 'chainMastery', 'lbDamage'].sort(),
    );
    expect(involved({ type: '+', value1: { type: 'value', name: 'hp' }, value2: { type: 'heal' } })).toEqual(
      ['hp', 'mag', 'spr'].sort(),
    );
    expect(
      involved({ type: 'condition', condition: { type: 'value', name: 'def' }, formula: { type: 'constant' } }),
    ).toEqual(['def']);
  });

  it('reads the stats of the skills of a multicast', () => {
    const skill = { type: 'skill', lb: true, value: damage({ mechanism: 'physical', damageType: 'body' }) };
    expect(involved({ type: 'multicast', skills: [skill] })).toEqual(
      [
        'lbDamage',
        'chainMastery',
        'weaponElement',
        'physicalKiller',
        'meanDamageVariance',
        'skillEnhancement.allPhysicalAttacks',
        'atk',
      ].sort(),
    );
  });

  it('reads the stats of each damage mechanism', () => {
    const base = ['chainMastery', 'meanDamageVariance'];
    const of = (value: Record<string, unknown>, ...names: string[]) => expect(involved(damage(value))).toEqual([...base, ...names].sort());
    of(
      { mechanism: 'physical', damageType: 'body', fixedAttack: true, use: { stat: 'def' }, jump: true },
      'skillEnhancement.allPhysicalAttacks',
      'def',
      'newDamageFormula',
      'jumpDamage',
      'skillEnhancement.jumpDamage',
    );
    of({ mechanism: 'physical', damageType: 'mind' }, 'weaponElement', 'physicalKiller', 'mag');
    of({ mechanism: 'magical', damageType: 'mind' }, 'magicalKiller', 'skillEnhancement.allMagicalAttacks', 'mag');
    of({ mechanism: 'magical', damageType: 'body', fixedAttack: true }, 'skillEnhancement.allMagicalAttacks', 'atk');
    of({ mechanism: 'hybrid' }, 'weaponElement', 'physicalKiller', 'atk', 'mag');
    of({ mechanism: 'summonerSkillMAGMechanism', magSplit: 1, sprSplit: 0 }, 'evoMag', 'evokeDamageBoost.all', 'mag');
    of({ mechanism: 'mpSprPhysicalDamage' }, 'spr', 'mp', 'physicalKiller', 'weaponElement');
    of({ mechanism: 'mpMagMagicalDamage' }, 'mag', 'mp', 'magicalKiller');
  });

  it('wants an ailment resistance only until it is reached', () => {
    const goal = (value: number) => ({
      type: '>',
      value1: { type: 'value', name: 'resist|poison.percent' },
      value2: { type: 'constant', value },
    });
    const resistant = unit({ skills: [{ resist: [{ name: 'poison', percent: 100 }] }] });
    expect(involved(goal(100), resistant)).toEqual([]);
    expect(involved(goal(100))).toEqual(['resist|poison.percent']);
  });

  it('adds the defences against the attack of the monster', () => {
    const build = buildOf();
    build.formula = { type: 'value', name: 'monsterDamage' };
    expect(build.involvedStats).toEqual([]);
    build.monsterAttackFormula = {
      type: '+',
      value1: { type: 'skill', formulaName: 'physicalDamage' },
      value2: { type: 'skill', formulaName: 'hybridDamage' },
    };
    expect([...build.involvedStats].sort()).toEqual(['def', 'hp', 'spr']);
  });
});

describe('UnitBuild stats', () => {
  const data = () => unit({ exAwakening: [stats(1), stats(2), stats(3)] });

  it('scales the stats between level 101 and 120, then adds 1% of the maximum for each over level', () => {
    const build = buildOf(unit());
    expect(build.getStat('atk')).toBe(1000);
    build.level = 101;
    // 100 + 71% of 900, then 1% of the maximum less for each level under 120
    expect(build.getStat('atk')).toBe(739 - 190);
    build.level = 120;
    expect(build.stats).toEqual(stats(1000));
    build.overLevel = 10;
    expect(build.stats).toEqual(stats(1100));
  });

  it('adds the EX awakening levels', () => {
    const build = buildOf(data());
    build.level = 120;
    build.setExAwakeningLevel(2);
    expect(build.stats).toEqual(stats(1003));
    build.setExAwakeningLevel(3);
    expect(build.stats).toEqual(stats(1006));
  });
});

describe('UnitBuild forms', () => {
  const two = () => {
    const build = new UnitBuild(unit());
    const shift = new UnitForm();
    shift.setUnit(unit({ id: '2' }));
    build.setUnit(unit());
    build.setBraveShift(shift);
    return { build, shift };
  };

  it('shares the esper and its slot between the forms, not the equipment', () => {
    const { build, shift } = two();
    build.fixItem({ id: 'esper' }, 10);
    build.setItem({ id: 'card' }, 11);
    build.fixItem({ id: 'sword' }, 0);
    expect(shift.fixedItems[10]).toEqual({ id: 'esper' });
    expect(shift.build[11]).toEqual({ id: 'card' });
    expect(shift.build[0]).toBeNull();
    expect(build.fixedItemsIds).toEqual(['esper', 'sword']);

    build.build = [null, null, null, null, null, null, null, null, null, null, 'a', 'b'] as unknown as Slot[]; // the ids stand for the items
    expect(shift.build.slice(10, 12)).toEqual(['a', 'b']);
    expect(shift.build[12]).toBeNull(); // each form has its own EX ability slot
    const fixed = build.fixedItems.slice();
    fixed[10] = { id: 'other' };
    build.fixedItems = fixed;
    expect(shift.fixedItems[10]).toEqual({ id: 'other' });
  });

  it('shares the pots between the forms', () => {
    const { build, shift } = two();
    build.setPot('atk', 5);
    expect(shift.baseValues.atk).toEqual({ base: 1000, pots: 5 });

    build.baseValues = Object.fromEntries(Object.keys(stats(0)).map((s) => [s, { pots: 7 }]));
    expect(shift.baseValues.atk).toEqual({ base: 1000, pots: 7, total: 1007, buff: 0 });
  });

  it('switches between the forms', () => {
    const { build } = two();
    expect(build.hasBraveShift()).toBe(true);
    build.braveShift();
    expect(build.unit!.id).toBe('2');
    expect(build.getBraveshift()!.unit!.id).toBe('1');
  });

  it('empties the build down to the fixed items', () => {
    const { build } = two();
    build.fixItem({ id: 'sword' }, 0);
    build.setItem({ id: 'hat' }, 2);
    build.emptyBuild();
    expect(build.build.slice(0, 3)).toEqual([{ id: 'sword' }, null, null]);
    expect(build.buildValue).toBe(0);
  });
});
