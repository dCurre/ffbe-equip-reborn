import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { UnitData } from '../../game/models/unit.model';
import { rarityPictureId } from './unit-picture';

describe('rarityPictureId', () => {
  it('picks the picture of the rarity', () => {
    expect(rarityPictureId('100005905', '6')).toBe('100005906');
    expect(rarityPictureId('jp-100005905', '7')).toBe('100005907');
    expect(rarityPictureId('100005905', 'NV')).toBe('100005917'); // awakened to NV
    expect(rarityPictureId('100005927', 'NV')).toBe('100005927'); // born NV
    expect(rarityPictureId('318000205', '7')).toBe('318000205'); // no 7★ picture
  });

  it('points to an existing icon for every unit and form of the data', () => {
    const units: Record<string, UnitData & Record<string, unknown>> = JSON.parse(readFileSync('public/ALL/unitsWithPassives.json', 'utf8'));
    const missing = Object.values(units).flatMap((unit) =>
      [
        rarityPictureId(unit.id, unit.max_rarity),
        ...(unit['6_form'] ? [rarityPictureId(unit.id, '6')] : []),
        ...(unit['7_form'] ? [rarityPictureId(unit.id, '7')] : []),
      ].filter((id) => !existsSync(`public/img/units/unit_icon_${id}.png`)),
    );
    expect(missing).toEqual(['777700006']); // Holiday Hero has no picture at all
  });
});

describe('7* pictures that share the id of a Japan unit', () => {
  it('have their own picture, while the Japan unit keeps its own', () => {
    expect(rarityPictureId('401008705', 7)).toBe('401008705-7');
    expect(rarityPictureId('401008505', 7)).toBe('401008505-7');
    expect(rarityPictureId('401008605', 7)).toBe('401008605-7');
    expect(rarityPictureId('401008707', 'NV')).toBe('401008707');
  });
});
