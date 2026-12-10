import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ServerContext } from '../../../shared/services/server-context';
import { StaticData } from '../../../shared/services/static-data';
import { UserData } from '../../../shared/services/user-data';
import { Events } from '../events';

// jsdom lays nothing out: the box has no size to follow
globalThis.ResizeObserver ??= class {
  observe(): void {}
  disconnect(): void {}
} as unknown as typeof ResizeObserver;

const open = (url: string, get: (name: string) => Promise<unknown> = async () => []) => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'events', component: Events }]),
      { provide: StaticData, useValue: { get } },
      { provide: UserData, useValue: { loggedIn: () => false } },
      { provide: ServerContext, useValue: { linkParams: () => ({}) } },
    ],
  });
  return RouterTestingHarness.create(url);
};

describe('event table', () => {
  it('shows every dungeon found after "+N", without opening the event', async () => {
    const dungeons = [1, 2, 3, 4, 5].map((id) => ({ id, name: `Siren ${id}`, missions: [{ id, name: null }] }));
    const harness = await open('/events?search=siren', async (name) =>
      name === 'events' ? [{ name: 'Rush', dungeons }] : { monsters: [], missions: {} },
    );
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;
    const names = () => page.querySelectorAll('.found button:not(.more)').length;
    const more = page.querySelector<HTMLButtonElement>('.found .more')!;
    expect([names(), more.textContent?.trim()]).toEqual([3, '+2']);

    more.click();
    await harness.fixture.whenStable();
    expect([names(), more.textContent?.trim()]).toEqual([5, 'Show less']);
    expect(page.querySelector('.drawer')).toBeNull();
  });

  it('starts with the search of the link and writes its changes in it', async () => {
    const harness = await open('/events?search=siren');
    const field = harness.routeNativeElement!.querySelector<HTMLInputElement>('app-search-box input')!;
    expect(field.value).toBe('siren');

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('app-search-box button')!.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/events');
  });
});
