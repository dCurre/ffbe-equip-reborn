import { Location } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { ailmentList, baseStats, isBaseStat, elementList, killerList } from '../../../core/constants/base-lists';
import {
  shieldList,
  bodyList,
  headList,
  typeList,
  weaponList,
} from '../../../core/constants/item-types';
import {
  EX_ABILITY_FILTER,
  Item,
  ItemQuery,
  exclusiveHands,
  filterItems,
  sortItems,
  searchTokens,
  buildSearchString,
  withExclusiveBonus,
} from '../../game/helpers/item';
import { TargetUnitPanel } from './target-unit-panel/target-unit-panel';
import type { UnitData } from '../../game/models/unit.model';
import { ItemList } from './item-list/item-list';
import { ItemDetail } from './item-detail/item-detail';
import { SplitView } from '../../shared/components/split-view/split-view';
import { cardsAsItems, VisionCard, withCardBonuses } from '../../game/helpers/vision-cards';
import { PageContent } from '../../layout/page-content/page-content';
import { escapeClearsSearch, SearchBox } from '../../shared/components/search-box/search-box';
import { TabPanel } from '../../shared/components/tab-panel/tab-panel';
import { tabsWithCounts } from '../../shared/components/tab-bar/tab-bar';
import { ActiveFilter, ActiveFilters } from '../../shared/components/active-filters/active-filters';
import { highlightText } from '../../shared/helpers/highlight';
import { Inventory } from '../../shared/services/inventory';
import { StaticData } from '../../shared/services/static-data';
import { oneOfEach } from '../inventory/inventory-model';
import { Choice, ChoiceGroup } from '../../shared/components/choice-group/choice-group';
import { Button } from '../../shared/components/button/button';
import { Panel } from '../../shared/components/panel/panel';
import { FilterHeading } from '../../shared/components/filter-heading/filter-heading';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { ResultsHeading } from '../../shared/components/results-heading/results-heading';
import { ResultsBar } from '../../shared/components/results-bar/results-bar';
import { showMoreOnScroll } from '../../shared/helpers/infinite-scroll';
import { SearchBar } from '../../shared/components/search-bar/search-bar';
import { runLoad } from '../../shared/helpers/load';
import { Folds } from '../../shared/helpers/folds';
import { fields, finite, text, texts } from '../../shared/helpers/unknown-values';
import { STRINGS } from '../../strings/en';
import { versionChoices } from '../../game/helpers/game-version';

/** The filters as they are saved in the `#...` of the URL (base64 of this object; the old site wrote the same). */
interface SavedState {
  stat?: string;
  types?: string[];
  elements?: string[];
  ailments?: string[];
  physicalKillers?: string[];
  magicalKillers?: string[];
  accessToRemove?: string[];
  additionalStat?: string[];
  search?: string;
  unit?: string;
  baseStats?: Record<string, string>;
  onlyShowOwnedItems?: boolean;
  /** the old "show the JP items" checkbox: every version (no version chosen) */
  showJpItems?: boolean;
  /** the versions shown, when not Global alone */
  versions?: string[];
  elementsAnd?: boolean;
  ailmentsAnd?: boolean;
  killersAnd?: boolean;
  ailmentsMin?: number;
  killersMin?: number;
  ailmentsFrom?: string[];
  elementsMin?: number;
  elementsFrom?: string[];
}

type Group = 'item' | 'stats' | 'effects';
const GROUPS: { key: Group; title: string }[] = [
  { key: 'item', title: STRINGS.encyclopedia.item },
  { key: 'stats', title: STRINGS.encyclopedia.stats },
  { key: 'effects', title: STRINGS.encyclopedia.effects },
];

const PAGE_SIZE = 50;
const ucFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const ACCESS_FILTERS = [
  { icon: 'shop', value: 'shop', tooltip: STRINGS.encyclopedia.itemsFromTownShops },
  { icon: 'story', value: 'chest/quest', tooltip: STRINGS.encyclopedia.itemsFromStoryChests },
  { icon: 'key', value: 'key', tooltip: STRINGS.encyclopedia.itemsObtainedWithVault },
  { icon: 'colosseum', value: 'colosseum', tooltip: STRINGS.encyclopedia.itemsObtainedInThe },
  { icon: 'tmr_1-2stars', value: 'TMR-1*/TMR-2*', tooltip: STRINGS.encyclopedia.tmrOf1Or },
  { icon: 'tmr_3-4stars', value: 'TMR-3*/TMR-4*', tooltip: STRINGS.encyclopedia.tmrOf3Or },
  { icon: 'tmr_5stars', value: 'TMR-5*', tooltip: STRINGS.encyclopedia.tmrOf5Base },
  { icon: 'stmr', value: 'STMR', tooltip: STRINGS.encyclopedia.superTmrOf7 },
  { icon: 'event', value: 'event', tooltip: STRINGS.encyclopedia.itemsFromEventRewards },
  { icon: 'recipe', value: 'recipe', tooltip: STRINGS.encyclopedia.itemsCraftedFromRecipes },
  { icon: 'trophy', value: 'trophy', tooltip: STRINGS.encyclopedia.itemsEarnedFromTrophy },
  { icon: 'chocobo', value: 'chocobo', tooltip: STRINGS.encyclopedia.itemsExchangedWithFat },
  { icon: 'trial', value: 'trial', tooltip: STRINGS.encyclopedia.itemsFromTrialRewards },
  { icon: 'unitExclusive', value: 'unitExclusive', tooltip: STRINGS.encyclopedia.itemsHavingAnAbility },
  { icon: 'premium', value: 'premium', tooltip: STRINGS.encyclopedia.itemsFromPremiumPaid },
  { icon: 'darkVision', value: 'darkVision', tooltip: STRINGS.encyclopedia.itemsFromDarkVision },
].map((access) => ({ ...access, tooltip: STRINGS.encyclopedia.filterOut(access.tooltip) }));

const connector = (what: string): Choice[] => [
  { value: 'or', label: STRINGS.encyclopedia.or, tooltip: STRINGS.encyclopedia.atLeastOneOf(what) },
  { value: 'and', label: STRINGS.encyclopedia.and, tooltip: STRINGS.encyclopedia.allOf(what) },
];

/** Search and filter every item of the game by type, element, stat, access, killer, ... */
@Component({
  selector: 'app-encyclopedia',
  imports: [
    PageContent,
    SearchBox,
    TabPanel,
    ActiveFilters,
    Checkbox,
    FilterHeading,
    ResultsHeading,
    Panel,
    Button,
    ChoiceGroup,
    ItemList,
    ItemDetail,
    SplitView,
    ResultsBar,
    SearchBar,
    TargetUnitPanel,
  ],
  templateUrl: './encyclopedia.html',
  styleUrls: ['../../shared/styles/search-page.css', '../../shared/styles/filter-options.css', './encyclopedia.css'],
})
export class Encyclopedia {
  protected readonly t = STRINGS.encyclopedia;
  private readonly staticData = inject(StaticData);
  private readonly inventory = inject(Inventory);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);

  // --- Game data ---
  protected readonly items = signal<Item[]>([]);
  protected readonly units = signal<Record<string, UnitData>>({});
  protected readonly unitList = computed(() =>
    Object.values(this.units()).sort((a, b) => a.name.localeCompare(b.name)),
  );
  protected readonly enchantments = signal<Record<string, { effects: string }>>({});
  protected readonly ready = signal(false);
  protected readonly failed = signal(false);

  // --- Filters ---
  protected readonly search = signal('');
  private readonly searchBox = viewChild(SearchBox);
  protected readonly tab = signal<Group>('item');
  protected readonly stat = signal<readonly string[]>([]);
  protected readonly percentageStat = signal(false);
  protected readonly staticStats = signal(false);
  protected readonly baseStatText = signal<Record<string, string>>({});
  protected readonly types = signal<readonly string[]>([]);
  protected readonly elements = signal<readonly string[]>([]);
  protected readonly ailments = signal<readonly string[]>([]);
  protected readonly physicalKillers = signal<readonly string[]>([]);
  protected readonly magicalKillers = signal<readonly string[]>([]);
  protected readonly accessToRemove = signal<readonly string[]>([]);
  protected readonly additionalStat = signal<readonly string[]>([]);
  protected readonly elementsLogic = signal<readonly string[]>(['or']);
  protected readonly ailmentsLogic = signal<readonly string[]>(['or']);
  protected readonly killersLogic = signal<readonly string[]>(['or']);
  /** the least % of a selected ailment or killer (0: any) */
  protected readonly ailmentsMin = signal(0);
  protected readonly killersMin = signal(0);
  /** `inflict` and/or `resist` (none: both) */
  protected readonly ailmentsFrom = signal<readonly string[]>([]);
  /** the least % of a selected element resisted (0: any), and `imbue` and/or `resist` (none: both) */
  protected readonly elementsMin = signal(0);
  protected readonly elementsFrom = signal<readonly string[]>([]);
  protected readonly onlyOwned = signal(false);
  /** checked by default; unchecked counts as a filter */
  protected readonly versionChoices = versionChoices;
  /** only the items of these versions of the game (none: all of them); Global alone by default */
  protected readonly versions = signal<readonly string[]>(['GL']);
  protected readonly versionsLabel = STRINGS.gameVersions.label;
  protected readonly globalOnly = computed(() => this.versions().length === 1 && this.versions()[0] === 'GL');
  protected readonly unitName = signal('');
  /** on a phone only the filters or the results are shown */
  protected readonly showingResults = signal(false);
  protected readonly folds = new Folds();

  // --- What the filters offer ---
  protected readonly statChoices: Choice[] = ['hp', 'mp', 'atk', 'def', 'mag', 'spr', 'evade', 'inflict', 'resist'].map(
    (value) => ({ value, tooltip: STRINGS.encyclopedia.havingStats(value.toUpperCase()) }),
  );
  /** the EX ability button after materia: it narrows the types (an EX ability is a materia) */
  protected readonly typeChoices: Choice[] = typeList
    .flatMap((type) => (type === 'materia' ? [type, EX_ABILITY_FILTER] : [type]))
    .map((value) => ({
      value,
      tooltip:
        value === EX_ABILITY_FILTER
          ? STRINGS.slots.exAbility
          : ((STRINGS.itemTypeNames as Record<string, string>)[value] ?? STRINGS.inventory.visionCards),
    }));
  protected readonly elementChoices: Choice[] = [...elementList, 'noElement'].map((value) => ({
    value,
    tooltip: ucFirst(value),
  }));
  protected readonly ailmentChoices: Choice[] = ailmentList.map((value) => ({ value, tooltip: ucFirst(value) }));
  protected readonly physicalKillerChoices: Choice[] = killerList.map((value) => ({
    value,
    tooltip: STRINGS.encyclopedia.physicalKiller(value),
  }));
  protected readonly magicalKillerChoices: Choice[] = killerList.map((value) => ({
    value,
    tooltip: STRINGS.encyclopedia.magicalKiller(value),
  }));
  protected readonly accessChoices: Choice[] = ACCESS_FILTERS;
  protected readonly additionalStatChoices: Choice[] = [
    ...baseStats.map((value) => ({ value, tooltip: value.toUpperCase() })),
    { value: 'oneHanded', tooltip: STRINGS.encyclopedia.oneHandedWeapons },
    { value: 'twoHanded', tooltip: STRINGS.encyclopedia.twoHandedWeapons },
    { value: 'lbDamage', tooltip: STRINGS.encyclopedia.increaseLbDamage },
    { value: 'evoMag', tooltip: STRINGS.encyclopedia.increaseEvoMag },
    { value: 'evokeDamageBoost', tooltip: STRINGS.encyclopedia.increaseEvokeDamage },
    { value: 'accuracy', tooltip: STRINGS.encyclopedia.increaseAccuracy },
    { value: 'morale', tooltip: STRINGS.unitSearch.increaseMorale },
  ];
  protected pickAdditionalStats(selected: readonly string[]): void {
    this.additionalStat.set(exclusiveHands(this.additionalStat(), selected));
  }
  protected readonly statModeChoices: Choice[] = [
    { value: 'percentage', label: '%', tooltip: STRINGS.encyclopedia.includeStatModifiersIn },
    { value: 'static', label: STRINGS.encyclopedia.static, tooltip: STRINGS.encyclopedia.includeStaticStatsIn },
  ];
  protected readonly statModes = computed(() => [
    ...(this.percentageStat() ? ['percentage'] : []),
    ...(this.staticStats() ? ['static'] : []),
  ]);
  protected setStatModes(modes: readonly string[]): void {
    this.percentageStat.set(modes.includes('percentage'));
    this.staticStats.set(modes.includes('static'));
  }
  protected readonly elementsConnector = connector('elements');
  protected readonly ailmentsConnector = connector('ailments');
  protected readonly killersConnector = connector('killers');
  protected readonly ailmentsFromChoices: Choice[] = [
    { value: 'inflict', label: STRINGS.encyclopedia.inflict, tooltip: STRINGS.encyclopedia.inflictTooltip },
    { value: 'resist', label: STRINGS.encyclopedia.resist, tooltip: STRINGS.encyclopedia.resistTooltip },
  ];
  protected readonly elementsFromChoices: Choice[] = [
    { value: 'imbue', label: STRINGS.encyclopedia.imbue, tooltip: STRINGS.encyclopedia.imbueTooltip },
    { value: 'resist', label: STRINGS.encyclopedia.resist, tooltip: STRINGS.encyclopedia.resistElementTooltip },
  ];
  protected setMin(min: { set(value: number): void }, event: Event): void {
    const value = parseInt((event.target as HTMLInputElement).value, 10);
    min.set(Number.isNaN(value) || value < 0 ? 0 : value);
  }

  protected readonly unit = computed(() => this.unitList().find((u) => u.name === this.unitName()));

  /** the pills that select a whole group of types at once (the unit's only when a unit is chosen) */
  private readonly typeGroups = computed(() => {
    const equip = this.unit()?.equip;
    const armors = [...shieldList, ...headList, ...bodyList];
    const groups: (Choice & { types: readonly string[] })[] = [
      {
        value: 'weapons',
        label: STRINGS.encyclopedia.allWeapons,
        tooltip: STRINGS.encyclopedia.everyWeapon,
        types: weaponList,
      },
      {
        value: 'armors',
        label: STRINGS.encyclopedia.allArmors,
        tooltip: STRINGS.encyclopedia.everyArmor,
        types: armors,
      },
    ];
    if (equip)
      groups.push(
        {
          value: 'unitWeapons',
          label: STRINGS.encyclopedia.unitWeapons,
          tooltip: STRINGS.encyclopedia.everyUnitWeapon,
          types: weaponList.filter((t) => equip.includes(t)),
        },
        {
          value: 'unitArmors',
          label: STRINGS.encyclopedia.unitArmors,
          tooltip: STRINGS.encyclopedia.everyUnitArmor,
          types: armors.filter((t) => equip.includes(t)),
        },
      );
    return groups;
  });
  protected readonly typeGroupChoices = computed<Choice[]>(() =>
    this.typeGroups().map(({ value, label, tooltip }) => ({ value, label, tooltip })),
  );
  /** a pill is on when every type of its group is selected */
  protected readonly fullTypeGroups = computed(() =>
    this.typeGroups()
      .filter((group) => group.types.length > 0 && group.types.every((t) => this.types().includes(t)))
      .map((group) => group.value),
  );
  /** the pill clicked selects its whole group, or unselects it when it was on */
  protected pickTypeGroups(selected: readonly string[]): void {
    const group = this.typeGroups().find((g) => selected.includes(g.value) !== this.fullTypeGroups().includes(g.value));
    if (!group) return;
    this.types.set(
      selected.includes(group.value)
        ? [...new Set([...this.types(), ...group.types])]
        : this.types().filter((t) => !group.types.includes(t)),
    );
  }

  protected readonly selectedStat = computed(() => this.stat()[0] ?? '');
  /** the unit's base stat for the selected stat: what the % of the items is computed on */
  private readonly baseStat = computed(() => {
    const stat = this.selectedStat();
    if (!isBaseStat(stat)) return 0;
    const value = parseInt(this.baseStatText()[stat] ?? '', 10);
    return Number.isNaN(value) ? (stat === 'hp' ? 3500 : 180) : value;
  });

  protected readonly hasFilter = computed(
    () =>
      this.onlyOwned() ||
      !this.globalOnly() ||
      !!this.unit() ||
      !!(this.selectedStat() || this.search().trim()) ||
      [
        this.types(),
        this.elements(),
        this.ailments(),
        this.physicalKillers(),
        this.magicalKillers(),
        this.accessToRemove(),
        this.additionalStat(),
      ].some((filter) => filter.length > 0),
  );

  protected readonly results = computed<Item[]>(() => {
    if (!this.hasFilter() || !this.ready()) return [];
    const unit = this.unit();
    const query: ItemQuery = {
      stat: this.selectedStat(),
      text: this.search(),
      types: this.types(),
      elements: this.elements(),
      ailments: this.ailments(),
      physicalKillers: this.physicalKillers(),
      magicalKillers: this.magicalKillers(),
      accessToRemove: this.accessToRemove(),
      additionalStats: this.additionalStat(),
      elementsAnd: this.elementsLogic()[0] === 'and',
      ailmentsAnd: this.ailmentsLogic()[0] === 'and',
      killersAnd: this.killersLogic()[0] === 'and',
      ailmentsMin: this.ailmentsMin(),
      killersMin: this.killersMin(),
      ailmentsFrom: this.ailmentsFrom(),
      elementsMin: this.elementsMin(),
      elementsFrom: this.elementsFrom(),
      unit: unit && { id: unit.id, variantOf: unit.variantOf, roles: unit.roles, sex: unit.sex },
      versions: this.versions(),
      onlyOwned: this.onlyOwned() && this.loggedIn() ? this.inventory.items() : undefined,
      owned: this.loggedIn() ? this.inventory.items() : undefined,
    };
    // after the filters, so a unit that misses the exclusive bonus still gets the plain version
    return sortItems(
      oneOfEach(
        filterItems(this.items(), query, {
          baseStat: this.baseStat(),
          percentageStat: this.percentageStat(),
          staticStats: this.staticStats(),
        }),
      ),
    );
  });

  /** The rows drawn: more of them are added when the end of the list comes into view. */
  private readonly limit = linkedSignal<Item[], number>({ source: this.results, computation: () => PAGE_SIZE });
  protected readonly visible = computed(() => this.results().slice(0, this.limit()));
  private readonly end = viewChild<ElementRef<HTMLElement>>('end');
  private readonly resultsBox = viewChild<ElementRef<HTMLElement>>('resultsBox');
  protected readonly picked = signal<Item | undefined>(undefined);
  private readonly split = viewChild(SplitView);
  /** the item of the detail: the one picked, else the first of the list */
  protected readonly selected = computed(() => {
    const picked = this.picked();
    // by id: the list is made of new copies each time it changes (filterItems)
    return (picked && this.results().find((item) => item.id === picked.id)) ?? this.visible()[0];
  });
  /** an item was picked: where there is room for one of the two only, the detail takes the place of the list */
  protected readonly opened = computed(() => !!this.picked() && this.selected()?.id === this.picked()!.id);

  protected readonly loggedIn = computed(() => this.inventory.status() === 'loaded');
  protected readonly dimmedStats = computed(() => {
    const additional = this.additionalStat();
    if (additional.length === 0) return '';
    return baseStats
      .filter((stat) => !additional.includes(stat) && stat !== this.selectedStat())
      .map((stat) => `dim-${stat}`)
      .join(' ');
  });
  protected readonly hasKillers = computed(() => this.physicalKillers().length + this.magicalKillers().length > 0);
  /** The filters that are on, as chips under the search box; the tabs count them. */
  protected readonly filters = computed<(ActiveFilter & { group: Group })[]>(() => {
    const names = (choices: Choice[], values: readonly string[]): string =>
      values.map((v) => choices.find((c) => c.value === v)?.tooltip ?? v).join(', ');
    const upper = (values: readonly string[]): string => values.map((v) => v.toUpperCase()).join(', ');
    const logic = (and: readonly string[]): string => (and[0] === 'and' ? STRINGS.encyclopedia.allSuffix : '');
    const min = (value: number): string => (value ? STRINGS.encyclopedia.minSuffix(value) : '');
    // both kinds checked is the same as none
    const from = (kinds: readonly string[]): string => (kinds.length === 1 ? ` (${kinds[0]})` : '');
    const killers = [
      ...this.physicalKillers().map((v) => STRINGS.encyclopedia.physical(v)),
      ...this.magicalKillers().map((v) => STRINGS.encyclopedia.magical(v)),
    ];
    const list: (ActiveFilter & { group: Group })[] = [];
    const add = (key: string, group: Group, label: string, present: boolean): void => {
      if (present) list.push({ key, group, label });
    };
    add(
      'types',
      'item',
      `${STRINGS.encyclopedia.typesFilter}: ${names(this.typeChoices, this.types())}`,
      this.types().length > 0,
    );
    add(
      'accessToRemove',
      'item',
      `${STRINGS.encyclopedia.withoutFilter}: ${this.accessToRemove().join(', ')}`,
      this.accessToRemove().length > 0,
    );
    // Global alone is the default: the chip shows another choice (none: every version)
    add(
      'versions',
      'item',
      `${STRINGS.gameVersions.label}: ${this.versions().map((v) => versionChoices.find((c) => c.value === v)?.label ?? v).join(', ') || STRINGS.gameVersions.all}`,
      !this.globalOnly(),
    );
    add('unit', 'stats', `${STRINGS.encyclopedia.unitFilter}: ${this.unitName()}`, !!this.unit());
    add('stat', 'stats', STRINGS.encyclopedia.sortedBy(upper(this.stat())), this.stat().length > 0);
    add(
      'additionalStat',
      'stats',
      `${STRINGS.encyclopedia.alsoFilter}: ${this.additionalStat()
        .map((v) => this.additionalStatChoices.find((c) => c.value === v)?.tooltip ?? v.toUpperCase())
        .join(', ')}`,
      this.additionalStat().length > 0,
    );
    add(
      'elements',
      'effects',
      `${STRINGS.encyclopedia.elementsFilter}${logic(this.elementsLogic())}${from(this.elementsFrom())}${min(this.elementsMin())}: ${names(this.elementChoices, this.elements())}`,
      this.elements().length > 0,
    );
    add(
      'ailments',
      'effects',
      `${STRINGS.encyclopedia.ailmentsFilter}${logic(this.ailmentsLogic())}${from(this.ailmentsFrom())}${min(this.ailmentsMin())}: ${names(this.ailmentChoices, this.ailments())}`,
      this.ailments().length > 0,
    );
    add(
      'killers',
      'effects',
      `${STRINGS.encyclopedia.killersFilter}${logic(this.killersLogic())}${min(this.killersMin())}: ${killers.join(', ')}`,
      killers.length > 0,
    );
    return list;
  });
  protected readonly tabs = computed(() => tabsWithCounts(GROUPS, this.filters()));
  protected readonly ownedCount = (item: Item): number | null =>
    this.loggedIn() ? this.inventory.count(item.id) : null;

  /** The filters, as they are written in the URL. */
  private readonly saved = computed<SavedState>(() => {
    const state: SavedState = {};
    const add = <K extends keyof SavedState>(key: K, value: SavedState[K], present: boolean): void => {
      if (present) state[key] = value;
    };
    add('stat', this.selectedStat(), !!this.selectedStat());
    add('types', [...this.types()], this.types().length > 0);
    add('elements', [...this.elements()], this.elements().length > 0);
    add('ailments', [...this.ailments()], this.ailments().length > 0);
    add('physicalKillers', [...this.physicalKillers()], this.physicalKillers().length > 0);
    add('magicalKillers', [...this.magicalKillers()], this.magicalKillers().length > 0);
    add('accessToRemove', [...this.accessToRemove()], this.accessToRemove().length > 0);
    add('additionalStat', [...this.additionalStat()], this.additionalStat().length > 0);
    add('search', this.search(), !!this.search());
    add('unit', this.unitName(), !!this.unit());
    const stats = Object.fromEntries(Object.entries(this.baseStatText()).filter(([, value]) => value));
    add('baseStats', stats, Object.keys(stats).length > 0);
    add('onlyShowOwnedItems', true, this.onlyOwned());
    add('versions', [...this.versions()], !this.globalOnly());
    add('elementsAnd', true, this.elementsLogic()[0] === 'and');
    add('ailmentsAnd', true, this.ailmentsLogic()[0] === 'and');
    add('killersAnd', true, this.killersLogic()[0] === 'and');
    add('ailmentsMin', this.ailmentsMin(), this.ailmentsMin() > 0);
    add('killersMin', this.killersMin(), this.killersMin() > 0);
    add('ailmentsFrom', [...this.ailmentsFrom()], this.ailmentsFrom().length > 0);
    add('elementsMin', this.elementsMin(), this.elementsMin() > 0);
    add('elementsFrom', [...this.elementsFrom()], this.elementsFrom().length > 0);
    return state;
  });

  constructor() {
    // keep the filters in the URL, so a search can be shared
    afterRenderEffect(() => {
      const state = this.saved();
      if (!this.ready()) return;
      const hash = Object.keys(state).length ? window.btoa(unescape(encodeURIComponent(JSON.stringify(state)))) : '';
      this.location.replaceState(this.location.path(false) + (hash ? `#${hash}` : ''));
    });
    // the end of the list in view: draw more rows
    showMoreOnScroll(this.end, this.limit, () => this.results().length, PAGE_SIZE, '400px');
    afterRenderEffect(() => {
      // the words searched are highlighted again whenever the list or the detail is redrawn
      this.visible();
      this.selected();
      const results = this.resultsBox()?.nativeElement;
      if (results) highlightText(results, searchTokens(this.search()));
    });
    // a shared link pasted while the page is open: its filters replace the ones on screen
    this.route.fragment.pipe(takeUntilDestroyed()).subscribe((fragment) => {
      if (!this.ready()) return;
      this.loadFromUrl(this.units(), fragment);
      this.searchBox()?.show(this.search());
    });
    this.load();
  }

  /** at start, and again after a failed download */
  protected load(): void {
    runLoad(this.failed, () => this.start());
  }

  private async start(): Promise<void> {
    const [data, cards, units, enchantments] = await Promise.all([
      this.staticData.get<Item[]>('data', true),
      this.staticData.get<Record<string, VisionCard>>('visionCards'),
      this.staticData.get<Record<string, UnitData>>('units', true),
      this.staticData.get<Record<string, { effects: string }>>('itemEnchants'),
    ]);
    const items = [...withExclusiveBonus(data, units), ...withCardBonuses(cardsAsItems(cards))];
    for (const item of items) item.searchString = buildSearchString(item, units);
    this.items.set(items);
    this.units.set(units);
    this.enchantments.set(enchantments);
    this.loadFromUrl(units, this.route.snapshot.fragment);
    this.ready.set(true);
  }

  /** Reads the filters of the `#...` of the URL (base64 or plain JSON, as the old links). */
  private loadFromUrl(units: Record<string, UnitData>, fragment: string | null): void {
    if (!fragment) return;
    let state: Record<string, unknown>;
    try {
      state = fields(
        fragment.startsWith('{')
          ? JSON.parse(decodeURIComponent(fragment))
          : JSON.parse(decodeURIComponent(escape(window.atob(fragment)))),
      );
    } catch {
      return;
    }
    // a link edited by hand: a value of another kind is left out
    const name = text(state['unit']);
    const stat = text(state['stat']);
    // every filter is set, the ones the link does not have emptied: a link pasted later replaces the search on screen
    const unit = name
      ? ((Object.hasOwn(units, name) ? units[name] : undefined) ??
        Object.values(units).find((u) => [u.name, u.jpname, `${u.jpname} [JP]`].includes(name)))
      : undefined;
    this.unitName.set(unit?.name ?? '');
    const baseStats = Object.entries(fields(state['baseStats'])).filter((entry): entry is [string, string] => typeof entry[1] === 'string');
    this.baseStatText.set(Object.fromEntries(baseStats));
    this.stat.set(stat ? [stat] : []);
    this.search.set(text(state['search']) ?? '');
    this.types.set(texts(state['types']));
    this.elements.set(texts(state['elements']));
    this.ailments.set(texts(state['ailments']));
    this.physicalKillers.set(texts(state['physicalKillers']));
    this.magicalKillers.set(texts(state['magicalKillers']));
    this.accessToRemove.set(texts(state['accessToRemove']));
    this.additionalStat.set(texts(state['additionalStat']));
    this.onlyOwned.set(!!state['onlyShowOwnedItems']);
    this.versions.set(
      Array.isArray(state['versions']) ? texts(state['versions']) : state['showJpItems'] ? [] : ['GL'],
    );
    this.elementsLogic.set([state['elementsAnd'] ? 'and' : 'or']);
    this.ailmentsLogic.set([state['ailmentsAnd'] ? 'and' : 'or']);
    this.killersLogic.set([state['killersAnd'] ? 'and' : 'or']);
    this.ailmentsMin.set(finite(state['ailmentsMin']) ?? 0);
    this.killersMin.set(finite(state['killersMin']) ?? 0);
    this.ailmentsFrom.set(texts(state['ailmentsFrom']));
    this.elementsMin.set(finite(state['elementsMin']) ?? 0);
    this.elementsFrom.set(texts(state['elementsFrom']));
  }

  // --- Actions ---

  protected pick(item: Item): void {
    this.picked.set(item);
    this.split()?.picking();
  }

  @HostListener('window:keydown.escape', ['$event'])
  protected escape(event: Event): void {
    if (escapeClearsSearch(event)) this.clearSearch();
  }

  protected clearSearch(): void {
    this.search.set('');
    this.searchBox()?.clear();
  }

  protected removeFilter(key: string): void {
    const signals: Record<string, { set(value: never[]): void }> = {
      types: this.types,
      accessToRemove: this.accessToRemove,
      additionalStat: this.additionalStat,
      stat: this.stat,
    };
    if (key === 'killers') {
      this.physicalKillers.set([]);
      this.magicalKillers.set([]);
      this.killersMin.set(0);
    } else if (key === 'elements') {
      this.elements.set([]);
      this.elementsMin.set(0);
      this.elementsFrom.set([]);
    } else if (key === 'ailments') {
      this.ailments.set([]);
      this.ailmentsMin.set(0);
      this.ailmentsFrom.set([]);
    } else if (key === 'versions') {
      this.versions.set(['GL']);
    } else if (key === 'unit') {
      this.unitName.set('');
      this.baseStatText.set({});
    } else signals[key].set([]);
  }

  protected clearFilters(): void {
    for (const key of ['types', 'versions', 'elements', 'ailments', 'accessToRemove', 'additionalStat', 'stat', 'killers', 'unit'])
      this.removeFilter(key);
  }
}
