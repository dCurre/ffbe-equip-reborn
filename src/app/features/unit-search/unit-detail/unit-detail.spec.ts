import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { defaultState, Result } from '../unit-search-model';
import { UnitDetail } from './unit-detail';

const skill = (id: string, name: string, effects: unknown[]): unknown => ({ id, name, icon: `${id}.png`, effects });

const unit = {
  id: '100000105',
  name: 'Rain',
  min_rarity: '3',
  max_rarity: '5',
  actives: [
    skill('a1', 'Sword Slash', [
      { desc: 'Damage to one enemy', effect: { damage: { mechanism: 'physical', elements: ['fire'] } } },
      {
        desc: 'ignored',
        effect: {
          counterSkill: skill('a2', 'Counter', [{ desc: 'Counter damage' }]),
          percent: 50,
          counterType: 'physical',
        },
      },
    ]),
  ],
  passives: [skill('p1', 'Resist', [{ desc: 'Resist boost', effect: { resist: [{ name: 'fire', percent: 20 }] } }])],
  magics: [],
  lb: { name: 'Big Burst', minEffects: [{ desc: 'Min damage' }], maxEffects: [{ desc: 'Max damage' }] },
};

describe('UnitDetail', () => {
  let fixture: ComponentFixture<UnitDetail>;

  const render = async (): Promise<HTMLElement> => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(UnitDetail);
    const result = {
      unit,
      searchData: { id: unit.id, maxRarity: unit.max_rarity, passives: { elementalResist: { fire: 20 } } },
    } as unknown as Result;
    fixture.componentRef.setInput('result', result);
    fixture.componentRef.setInput('state', { ...defaultState(), fullyDisplayedUnits: [unit.id] });
    fixture.componentRef.setInput('itemsById', {});
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };

  it('shows the unit, its skills with their effects and the skills they use', async () => {
    const text = (await render()).textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('Rain');
    expect(text).toContain('Sword Slash');
    expect(text).toContain('Damage to one enemy');
    expect(text).toContain('50% chance to counter physical attacks with :');
    expect(text).toContain('Counter damage');
    expect(text).toContain('20%');
  });

  it('links to the Builder with the unit in the link', async () => {
    const link = (await render()).querySelector('a.to-builder');
    expect(link?.getAttribute('href')).toBe('/builder?unit=100000105');
  });

  it('links to the Builder at the rarity shown', async () => {
    const page = await render();
    fixture.componentRef.setInput('pickedForm', unit.min_rarity);
    await fixture.whenStable();
    expect(page.querySelector('a.to-builder')?.getAttribute('href')).toBe(`/builder?unit=100000105-${unit.min_rarity}`);
  });

  it('writes the resistances of an effect with pictures', async () => {
    const page = await render();
    expect(page.querySelector('.img-element-fire')).not.toBeNull();
  });
});
