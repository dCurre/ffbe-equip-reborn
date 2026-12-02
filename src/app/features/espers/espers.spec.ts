import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { StaticData } from '../../shared/services/static-data';
import { UserData } from '../../shared/services/user-data';
import { Espers } from './espers';

describe('Espers: the open Esper in the URL', () => {
  beforeEach(() => vi.spyOn(window, 'scrollTo').mockImplementation(() => {})); // jsdom has none

  async function open(url: string) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'espers', component: Espers }]),
        {
          provide: StaticData,
          useValue: { get: async (name: string) => (name === 'espers' ? [{ name: 'Ifrit' }] : {}) },
        },
        { provide: UserData, useValue: { loggedIn: () => true, read: async () => ({}) } },
      ],
    });
    TestBed.overrideComponent(Espers, { set: { template: '', imports: [] } });
    const harness = await RouterTestingHarness.create();
    const page = await harness.navigateByUrl(url, Espers);
    await harness.fixture.whenStable();
    return { harness, page: page as unknown as { tab(): string; showTab(name: string): void } };
  }

  it('opens the Esper of the parameter and follows the navigation', async () => {
    const { harness, page } = await open('/espers?esper=Ifrit');
    expect(page.tab()).toBe('Ifrit');

    page.showTab('ALL');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/espers');
    expect(page.tab()).toBe('ALL');

    await harness.navigateByUrl('/espers?esper=Ifrit');
    expect(page.tab()).toBe('Ifrit');
  });

  it('shows the table for an unknown name', async () => {
    expect((await open('/espers?esper=Nobody')).page.tab()).toBe('ALL');
  });
});
