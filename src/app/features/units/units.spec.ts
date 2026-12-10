import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Rarity } from '../../../core/constants/unit-restrictions';
import { Inventory } from '../../shared/services/inventory';
import { UserData } from '../../shared/services/user-data';
import { StaticData } from '../../shared/services/static-data';
import { UnitFilters } from './unit-filters';
import { GameUnit } from './unit-model';
import { Units } from './units';

const unit = (id: string, name: string, min: Rarity, max: Rarity, extra: Partial<GameUnit> = {}): GameUnit => ({
  id,
  name,
  min_rarity: min,
  max_rarity: max,
  sex: 'male',
  equip: ['sword'],
  stats: { maxStats: {}, pots: {} },
  ...extra,
});

const units = Object.fromEntries(
  [unit('100000107', 'Rain', '5', '7'), unit('100000206', 'Fina', '4', '6'), unit('100000305', 'Sakura', '3', '5')].map(
    (u) => [u.id, u],
  ),
);

const gameData: Record<string, unknown> = {
  units,
  releasedUnits: { '100000107': { type: 'story' }, '100000206': { type: 'event' }, '100000305': { type: 'summon' } },
  data: [{ id: '500', name: 'Rain TMR', tmrUnit: '100000107' }],
  lastItemReleases: [{ date: 'May 1st, 2024', sources: [{ type: 'banner', units: ['100000206'] }] }],
};

// the "Owned" filter is saved for the next visit: no test starts with the one of another
beforeEach(() => localStorage.clear());

describe('Units page', () => {
  let page: HTMLElement;
  let inventory: Inventory;
  let fixture: ReturnType<typeof TestBed.createComponent<Units>>;

  const text = () => page.textContent ?? '';
  const settle = async () => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: StaticData, useValue: { get: async (name: string) => gameData[name] } },
      ],
    });
    inventory = TestBed.inject(Inventory);
    inventory.status.set('loaded');
    inventory.units.set({ '100000107': { number: 1, farmable: 1, sevenStar: 1, farmableStmr: 1 } });
    fixture = TestBed.createComponent(Units);
    await settle();
    page = fixture.nativeElement;
  });

  it('shows the units by rarity, each under the heading of its rarity', () => {
    // the stars of each heading: the filled ones of the base, then the empty ones up to the max
    const headings = [...page.querySelectorAll('.separator')].map((h) =>
      [...h.querySelectorAll('app-icon')].map((icon) => icon.getAttribute('data-icon')).join(' '),
    );
    expect(headings).toEqual([
      'star-5 star-5 star-5 star-5 star-5 star-empty star-empty',
      'star-4 star-4 star-4 star-4 star-empty star-empty',
      'star-3 star-3 star-3 star-empty star-empty',
    ]);
    expect(page.querySelectorAll('.unit').length).toBe(3);
    expect(page.querySelector('.unit.owned.sevenStars')?.textContent).toContain('Rain');
  });

  it('counts the owned units in the statistics', () => {
    const rows = [...page.querySelectorAll('app-unit-collection-stats tbody tr')];
    const base5 = rows.find((row) => row.querySelector('[data-icon="crystal-rainbowCrystal"]'));
    expect(base5?.textContent?.replace(/\s+/g, ' ')).toContain('1/1');
  });

  it('shows the copies that unlocked the TMR and the buttons to change the collection', () => {
    const rain = page.querySelector('.unit.owned') as HTMLElement;
    expect(rain.querySelector('.trust-counter.tmr')?.textContent?.replace(/\s+/g, '')).toBe('TMR1/2'); // two copies, one still to farm
    expect(rain.querySelector('.edit')).not.toBeNull();
  });

  it('adds a copy of a unit and marks the inventory to be saved', async () => {
    const save = vi.spyOn(inventory, 'save').mockResolvedValue();
    (page.querySelector('.unit.notOwned .actions .add') as HTMLElement).click();
    await settle();
    expect(inventory.units()['100000206'].number).toBe(1);
    expect(page.querySelectorAll('.unit.owned').length).toBe(2);
    save.mockRestore();
    clearTimeout((inventory as unknown as { saveTimer: ReturnType<typeof setTimeout> }).saveTimer);
  });

  it('empties the collection and gives it back with Undo Remove All, keeping a unit added since', async () => {
    const changed = vi.spyOn(inventory, 'changed').mockImplementation(() => {});
    const page = fixture.componentInstance as unknown as { removeAllUnits(): void; undoRemoveAll(): void };
    page.removeAllUnits();
    expect(inventory.units()).toEqual({});
    inventory.units()['100000206'] = { number: 3, farmable: 0 };
    page.undoRemoveAll();
    expect(inventory.units()['100000107']).toEqual({ number: 1, farmable: 1, sevenStar: 1, farmableStmr: 1 });
    expect(inventory.units()['100000206'].number).toBe(3);
    changed.mockRestore();
  });

  it('saves the edit dialog into the inventory and writes the three tables to Drive', async () => {
    const proto = HTMLDialogElement.prototype;
    proto.showModal ??= function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close ??= function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    };
    const write = vi.spyOn(TestBed.inject(UserData), 'write').mockResolvedValue();
    const changed = vi.spyOn(inventory, 'changed');
    (page.querySelector('.unit.owned .edit') as HTMLElement).click();
    await settle();
    const field = page.querySelector('app-unit-edit-modal input[type="number"]') as HTMLInputElement;
    field.value = '2';
    field.dispatchEvent(new Event('input'));
    await settle();
    const buttons = [...page.querySelectorAll('app-unit-edit-modal .footer button')] as HTMLElement[];
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    buttons.find((button) => button.textContent?.trim() === 'Save')!.click();
    await vi.advanceTimersByTimeAsync(3500);
    vi.useRealTimers();
    expect(write).toHaveBeenCalledTimes(3);
    await settle();
    expect(inventory.units()['100000107'].number).toBe(2);
    expect(changed).toHaveBeenCalled();
    changed.mockRestore();
    write.mockRestore();
  });

  it('searches by name and keeps the owned units only on request', async () => {
    const box = page.querySelector('.search') as HTMLInputElement;
    box.value = 'sak';
    box.dispatchEvent(new Event('input'));
    await new Promise((done) => setTimeout(done, 350));
    await settle();
    expect(page.querySelectorAll('.unit').length).toBe(1);
    box.value = '';
    box.dispatchEvent(new Event('input'));
    await new Promise((done) => setTimeout(done, 350));
    (page.querySelector('.chips .chip') as HTMLElement).click();
    await settle();
    expect(page.querySelectorAll('.unit').length).toBe(1);
  });

  it('shows the history of the banners by date', async () => {
    (page.querySelectorAll('.tabs li')[3] as HTMLElement).click();
    await settle();
    expect(page.querySelector('.separator')?.textContent?.trim()).toBe('2024 May 1st');
    expect(page.querySelectorAll('.unit').length).toBe(1);
  });
});

describe('Units page rarity filter', () => {
  it('puts the NV+ units under their own heading, first, and has an NV+ choice that keeps them only', async () => {
    const nv = [unit('100000207', 'Plain NV', 'NV', 'NV'), unit('100000307', 'Plus NV', 'NV', 'NV', { nvPlus: true })];
    const data: Record<string, unknown> = {
      units: Object.fromEntries(nv.map((u) => [u.id, u])),
      releasedUnits: { '100000207': { type: 'summon' }, '100000307': { type: 'summon' } },
      data: [],
      lastItemReleases: [],
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: StaticData, useValue: { get: async (name: string) => data[name] } }],
    });
    TestBed.inject(Inventory).status.set('loaded');
    const fixture = TestBed.createComponent(Units);
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    expect(page.querySelectorAll('.unit').length).toBe(2);
    const headings = [...page.querySelectorAll('.separator app-icon')].map((icon) => icon.getAttribute('data-icon'));
    expect(headings).toEqual(['crystal-NVPlus', 'crystal-NV']);
    (fixture.componentInstance as unknown as { filters: UnitFilters }).filters.selectedMax.set(['NV+']);
    fixture.detectChanges();
    const names = [...page.querySelectorAll('.unit .unit-name')].map((n) => n.textContent?.trim());
    expect(names).toEqual(['Plus NV']);
  });
});
