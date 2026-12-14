import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { Button } from '../../../shared/components/button/button';
import { RichSelect } from '../../../shared/components/rich-select/rich-select';
import { Icon } from '../../../shared/components/icon/icon';
import { SearchBox } from '../../../shared/components/search-box/search-box';
import { OfflineBadge } from '../../../shared/components/offline-badge/offline-badge';
import { WikiLink } from '../../../shared/components/wiki-link/wiki-link';
import { StaticData } from '../../../shared/services/static-data';
import { UserData } from '../../../shared/services/user-data';
import { STRINGS } from '../../../strings/en';
import {
  DungeonMonsters,
  eventKey,
  EventSort,
  eventType,
  GameEvent,
  Hit,
  matchingDungeons,
  matchingStages,
  questCount,
  monsterHits,
  sortEvents,
  dungeonProgress,
  savedSort,
  saveSort,
} from '../events-model';
import { EventDetail } from '../event-detail/event-detail';

/** How many of the stages, dungeons or monsters found are written under an event. */
const SHOWN = 3;

/**
 * A line under a found event: the first names found (each opens its stage), all of them when the line is in `expanded`,
 * and how many more than the first there are.
 */
const line = (event: string, label: string, hits: Hit[], expanded: ReadonlySet<string>) => {
  const key = `${event}|${label}`;
  const all = expanded.has(key);
  return { key, label, all, hits: all ? hits : hits.slice(0, SHOWN), more: hits.length - SHOWN };
};

const distinct = (values: (string | undefined)[]): string[] =>
  [...new Set(values.filter((value): value is string => !!value))].sort((a, b) => a.localeCompare(b));

/**
 * All the events, with search (by name, stage, dungeon or monster), filters by type and series, and the order by name or
 * release. As the story: its areas in game order under a heading for each season, with the completed dungeons, and the
 * search only. One event at a time opens under its row; the link of the page keeps which one and which stage, with the
 * search and the filters.
 */
@Component({
  selector: 'app-event-table',
  imports: [Button, RichSelect, EventDetail, Icon, OfflineBadge, SearchBox, WikiLink],
  templateUrl: './event-table.html',
  styleUrl: './event-table.css',
})
export class EventTable {
  protected readonly t = STRINGS.events;
  readonly events = input.required<readonly GameEvent[]>();
  readonly loading = input(false);
  /** the events are the areas of the story */
  readonly story = input(false);
  /** the Colosseum levels: one column, the order of the list (no date), no type or series to filter by */
  readonly ordered = input(false);
  private readonly searchBox = viewChild.required(SearchBox);
  /** the key of the event opened, and the stage shown in it */
  readonly opened = input<string | null>(null);
  readonly stage = input<number | null>(null);
  private readonly staticData = inject(StaticData);
  private readonly userData = inject(UserData);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly openedRow = viewChild<ElementRef<HTMLElement>>('openedRow');
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');

  private readonly params = toSignal(this.route.queryParamMap);
  protected readonly query = this.linked('search');
  protected readonly type = this.linked('type');
  protected readonly series = this.linked('series');
  /** the lines showing every name found; another search starts again from the first ones */
  private readonly expanded = linkedSignal({ source: this.query, computation: () => new Set<string>() });
  protected readonly sort = signal(savedSort());
  protected readonly types = computed(() => distinct(this.events().map(eventType)));
  protected readonly allSeries = computed(() => distinct(this.events().map((event) => event.series)));
  /** the stages of the imported save, in the account of the user */
  protected readonly cleared = resource({
    params: () => this.userData.loggedIn() || undefined,
    loader: async () => new Set(await this.userData.read<number[]>('clearedMissions', [])),
  });
  protected readonly completed = computed(() => (this.cleared.hasValue() ? this.cleared.value() : new Set<number>()));
  /** the bonus objectives completed in each stage, by their position */
  protected readonly challenges = resource({
    params: () => this.userData.loggedIn() || undefined,
    loader: () => this.userData.read<Record<string, number[]>>('clearedChallenges', {}),
  });
  /** the best score of each stage that has one */
  protected readonly scores = resource({
    params: () => this.userData.loggedIn() || undefined,
    loader: () => this.userData.read<Record<string, number>>('stageScores', {}),
  });
  /** the monsters (over 2 MB) are downloaded at the first search */
  protected readonly monsters = resource({
    params: () => (this.query().trim() ? true : undefined),
    loader: () => this.staticData.get<DungeonMonsters>('dungeonMonsters'),
  });
  private readonly monsterNames = computed(() => {
    const data = this.monsters.hasValue() ? this.monsters.value() : undefined;
    return new Map(data ? this.events().map((event) => [event, monsterHits(event, data)]) : []);
  });
  protected readonly rows = computed(() => {
    const text = this.query().trim().toLowerCase();
    const story = this.story();
    // the story has no filters: what was chosen for the events waits for them
    const filtered = !story && !this.ordered();
    const type = filtered ? this.type() : '';
    const series = filtered ? this.series() : '';
    const names = this.monsterNames();
    // the monsters of an event with the text in their name
    const monstersOf = (event: GameEvent): Hit[] =>
      text ? (names.get(event) ?? []).filter(({ name }) => name.toLowerCase().includes(text)) : [];
    const found = this.events()
      .filter((event) => (!type || eventType(event) === type) && (!series || event.series === series))
      .map((event) => ({
        event,
        dungeons: text ? matchingDungeons(event, text) : [],
        stages: text ? matchingStages(event, text) : [],
        monsters: monstersOf(event),
      }))
      .filter(
        ({ event, dungeons, stages, monsters }) =>
          dungeons.length ||
          stages.length ||
          monsters.length ||
          // an area of the story is also found by its season, world and region
          [event.name, event.world, event.region, event.area ? event.series : ''].some((name) =>
            name?.toLowerCase().includes(text),
          ),
      );
    const matched = new Map(found.map((hit) => [hit.event, hit]));
    const shown = story || this.ordered() ? [...matched.keys()] : sortEvents([...matched.keys()], this.sort());
    return shown.map((event, index) => {
      const hit = matched.get(event);
      const quests = questCount(event);
      const key = eventKey(event);
      return {
        event,
        key,
        quests,
        several: quests > 1,
        kind: [event.kind, event.series && `(${event.series})`].filter(Boolean).join(' '),
        season: story && event.series !== shown[index - 1]?.series ? event.series : undefined,
        progress: story ? dungeonProgress(event, this.completed()) : undefined,
        lines: [
          line(key, this.t.dungeons, hit?.dungeons ?? [], this.expanded()),
          line(key, this.t.missions, hit?.stages ?? [], this.expanded()),
          line(key, this.t.monsters, hit?.monsters ?? [], this.expanded()),
        ].filter(({ hits }) => hits.length),
      };
    });
  });

  /** A filter that starts as the link of the page has it. */
  private linked(param: string) {
    return signal(this.route.snapshot.queryParamMap.get(param) ?? '');
  }

  constructor() {
    // the link follows the search and the filters, so that coming back (from the Builder) finds the same list; it is also
    // written again when "back" in the browser brings an older link, as the list stays as it is
    effect(() => {
      const filters = { search: this.query(), type: this.type(), series: this.series() };
      const params = this.params();
      if (Object.entries(filters).every(([key, value]) => (params?.get(key) ?? '') === value)) return;
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, value || null])),
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
    // wide screens: the box ends at the bottom of the window (CSS), so it needs where it starts in the page; anything
    // above it changing height (a banner loading, the filters wrapping) changes the height of the page too
    const box = () => this.box().nativeElement;
    const measure = new ResizeObserver(() =>
      box().style.setProperty('--top', `${box().getBoundingClientRect().top + window.scrollY}px`),
    );
    measure.observe(document.body);
    inject(DestroyRef).onDestroy(() => measure.disconnect());
    // a link to an event, or the one above closing, can leave the opened row out of sight
    afterRenderEffect(() => {
      const row = this.openedRow()?.nativeElement.previousElementSibling as HTMLElement | undefined;
      if (!row) return;
      // the header stays at the top of the list and would cover the row; on a phone it can take two lines
      const header = row.closest('table')?.tHead?.offsetHeight ?? 0;
      // the rows scroll in the box on a wide screen, in the window otherwise
      const inside = box().scrollHeight > box().clientHeight;
      const area = inside ? box().getBoundingClientRect() : { top: 0, height: window.innerHeight };
      const top = row.getBoundingClientRect().top - area.top;
      if (top >= header && top <= area.height * 0.7) return;
      if (inside) {
        box().scrollTop += top - header;
        return;
      }
      row.style.scrollMarginTop = `${header}px`;
      row.scrollIntoView({ block: 'start' });
    });
  }

  /** Back to every event: the search and the two filters empty. */
  protected clearFilters(): void {
    this.type.set('');
    this.series.set('');
    this.searchBox().clear();
  }

  protected toggleLine(key: string): void {
    this.expanded.update((lines) => {
      const next = new Set(lines);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  }

  protected toggle(key: string): void {
    this.show(key === this.opened() ? null : key, null);
  }

  /** The link of the page says what is open; changing the stage does not add a step to the history. */
  protected show(event: string | null, stage: number | null): void {
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { event, stage },
      queryParamsHandling: 'merge',
      replaceUrl: event === this.opened(),
    });
  }

  /** A second click on a column turns the order around; a new column starts with A–Z or the oldest. */
  protected sortBy(by: EventSort['by']): void {
    this.sort.update((sort) => ({ by, descending: sort.by === by && !sort.descending }));
    saveSort(this.sort());
  }

  protected ariaSort(by: EventSort['by']): string | null {
    if (this.sort().by !== by) return null;
    return this.sort().descending ? 'descending' : 'ascending';
  }
}
