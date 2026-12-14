import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { DungeonMonsters, linkedMonster, Monster } from '../events-model';
import { MissionMonsters } from './mission-monsters';

const monster = (name: string, race: string): Monster => ({
  name,
  hp: 1,
  atk: 1,
  def: 1,
  mag: 1,
  spr: 1,
  races: [race],
  traits: { break: [race === 'human' ? 'atk' : 'def'] },
  source: 'table',
});

describe('MissionMonsters', () => {
  it('writes each battle of a stage, or how many they are when their monsters are not known', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const data: DungeonMonsters = {
      monsters: [monster('Knight', 'human'), monster('Wolf', 'beast')],
      missions: { 1: [0, 1], 2: [0] },
      battles: { 1: [[1], [0, 1]], 2: 3 },
    };
    const fixture = TestBed.createComponent(MissionMonsters);
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('mission', 1);
    await fixture.whenStable();
    const lines = () =>
      [...fixture.nativeElement.querySelectorAll('.battle [role=rowheader], .tbody .name')].map((e: Element) =>
        e.textContent?.trim(),
      );
    expect(lines()).toEqual(['Battle 1 of 2', 'Wolf', 'Battle 2 of 2', 'Knight', 'Wolf']);

    // the Colosseum: the boss, then the groups a battle draws from (one group has no number)
    fixture.componentRef.setInput('alternatives', true);
    await fixture.whenStable();
    expect(lines()).toEqual(['Boss', 'Wolf', 'Monsters', 'Knight', 'Wolf']);
    fixture.componentRef.setInput('alternatives', false);
    await fixture.whenStable();

    fixture.componentRef.setInput('mission', 2);
    await fixture.whenStable();
    expect(lines()).toEqual(['Knight']);
    expect(fixture.nativeElement.querySelector('.note').textContent).toContain('3 battles');

    const hints = { count: 3, last: [0], earlier: [1] };
    fixture.componentRef.setInput('data', { ...data, battles: { 2: hints, 1: { ...hints, count: 2, other: [1] } } });
    await fixture.whenStable();
    expect(lines()).toEqual(['Battles 1–2 of 3, from these', 'Wolf', 'Battle 3 of 3', 'Knight']);
    fixture.componentRef.setInput('mission', 1);
    await fixture.whenStable();
    expect(lines()).toEqual([
      'Battle 1 of 2, from these',
      'Wolf',
      'Battle 2 of 2',
      'Knight',
      'Battle not known',
      'Wolf',
    ]);
    expect(fixture.nativeElement.querySelector('.note')).toBeNull();
  });

  it('sends to the Builder a monster with resistances and no stats, not one with nothing', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const noStats = { atk: null, def: null, mag: null, spr: null };
    const data: DungeonMonsters = {
      monsters: [
        { ...monster('Anima', 'undead'), ...noStats },
        { ...monster('Shade', 'undead'), ...noStats, traits: {} },
      ],
      missions: { 1: [0, 1] },
    };
    const fixture = TestBed.createComponent(MissionMonsters);
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('mission', 1);
    await fixture.whenStable();
    const links = [...fixture.nativeElement.querySelectorAll('a.to-builder')] as HTMLElement[];
    expect(links.map((link) => link.getAttribute('aria-label'))).toEqual([expect.stringContaining('Anima')]);
    expect(links[0].title).toContain('not published');
    // the monster is in the address, so that a new tab has it too
    expect(links[0].getAttribute('href')).toBe('/builder?enemy=1.0');
  });

  it('draws the monsters of another stage without the track warning of Angular', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const data: DungeonMonsters = {
      monsters: [monster('Knight', 'human'), monster('Wolf', 'beast')],
      missions: { 1: [0], 2: [1] },
    };
    const warn = vi.spyOn(console, 'warn');
    const fixture = TestBed.createComponent(MissionMonsters);
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('mission', 1);
    await fixture.whenStable();
    fixture.componentRef.setInput('mission', 2);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Wolf');
    expect(warn.mock.calls.flat().filter((message) => String(message).includes('NG0956'))).toEqual([]);
    warn.mockRestore();
  });

  it('switches a monster Japan has other values for, and sends those to the Builder', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const data: DungeonMonsters = {
      monsters: [{ ...monster('Golem', 'stone'), hp: 120, jp: { hp: 300 } }],
      missions: { 1: [0] },
    };
    const fixture = TestBed.createComponent(MissionMonsters);
    fixture.componentRef.setInput('data', data);
    fixture.componentRef.setInput('mission', 1);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    [...element.querySelectorAll<HTMLButtonElement>('.server button')].at(-1)!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-label=HP]')!.textContent!.trim()).toBe('300');
    expect(element.querySelector('a.to-builder')!.getAttribute('href')).toBe('/builder?enemy=1.0.jp');
    expect(linkedMonster(data, '1.0.jp')!.hp).toBe(300);
    expect(linkedMonster(data, '1.0')!.hp).toBe(120);
  });
});
