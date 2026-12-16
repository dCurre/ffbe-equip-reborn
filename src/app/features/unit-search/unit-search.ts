import { Location } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  ElementRef,
  HostListener,
  inject,
  linkedSignal,
  resource,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ailmentList, elementList, killerList, racialMitigationList } from '../../../core/constants/base-lists';
import { series } from '../../../core/constants/series';
import { roleList } from '../../../core/constants/unit-restrictions';
import { iconInfo } from '../../shared/components/icon/icon-map';
import { typeList, weaponList } from '../../../core/constants/item-types';
import { Item, searchTokens } from '../../game/helpers/item';
import { cardsAsItems, VisionCard } from '../../game/helpers/vision-cards';
import { PageContent } from '../../layout/page-content/page-content';
import { highlightText } from '../../shared/helpers/highlight';
import { Inventory } from '../../shared/services/inventory';
import { ServerContext } from '../../shared/services/server-context';
import { debouncer } from '../../shared/helpers/search-input';
import { escapeClearsSearch, SearchBox } from '../../shared/components/search-box/search-box';
import { StaticData } from '../../shared/services/static-data';
import { Choice, ChoiceGroup } from '../../shared/components/choice-group/choice-group';
import { RarityFilter, rarityName } from '../../shared/components/rarity-filter/rarity-filter';
import { Panel } from '../../shared/components/panel/panel';
import { FilterHeading } from '../../shared/components/filter-heading/filter-heading';
import { Checkbox } from '../../shared/components/checkbox/checkbox';
import { ResultsHeading } from '../../shared/components/results-heading/results-heading';
import { Button } from '../../shared/components/button/button';
import { showMoreOnScroll } from '../../shared/helpers/infinite-scroll';
import { TabPanel } from '../../shared/components/tab-panel/tab-panel';
import { tabsWithCounts } from '../../shared/components/tab-bar/tab-bar';
import { ActiveFilter, ActiveFilters } from '../../shared/components/active-filters/active-filters';
import { ChainingPanel } from './chaining-panel/chaining-panel';
import { atOwnedRank, BuilderForms } from './form-search-data';
import { askedValues, matchedValues, valueId } from './matched-values';
import { DetailTab, UnitDetail } from './unit-detail/unit-detail';
import { UnitList } from './unit-list/unit-list';
import { ResultsBar } from '../../shared/components/results-bar/results-bar';
import {
  AllCriteria,
  Criteria,
  CriteriaKey,
  defaultCriteria,
  defaultSkillFilter,
  defaultState,
  filterUnits,
  hasSearch,
  prepareUnitSearch,
  rarityPairs,
  sameSearch,
  Result,
  SearchContext,
  SearchUnit,
  SkillFilter,
  SkillUnit,
  sortResults,
  stateFromHash,
  stateToHash,
  UnitSearchState,
} from './unit-search-model';
import { SearchBar } from '../../shared/components/search-bar/search-bar';
import { runLoad } from '../../shared/helpers/load';
import { Folds } from '../../shared/helpers/folds';
import { SplitView } from '../../shared/components/split-view/split-view';
import { STRINGS } from '../../strings/en';
import { versionChoices } from '../../game/helpers/game-version';

const PAGE_SIZE = 5;
/** The columns the list has room for: the detail shows every value. */
const COLUMNS = 3;
const ucFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const text = (...pairs: [string, string][]): Choice[] => pairs.map(([label, value]) => ({ value, label }));

const ACTIVES = text(
  [STRINGS.unitSearch.activeSkills, 'actives'],
  ['LB', 'lb'],
  [STRINGS.unitSearch.counterSkills, 'counter'],
);
const AREAS = text([STRINGS.unitSearch.self, 'SELF'], ['ST', 'ST'], ['AOE', 'AOE']);
const ELEMENT_CHOICES = (tooltip: (e: string) => string): Choice[] =>
  elementList.map((value) => ({ value, tooltip: tooltip(value) }));

/** One filter panel of the page: its values (pictures), and where the skills are looked for. */
interface PanelConfig {
  key: CriteriaKey;
  /** the tab the panel is on */
  group: Group;
  title: string;
  iconType: string;
  choices: Choice[];
  /** killers have a second line of choices (the magical ones) sharing the skill types and the threshold */
  second?: { key: CriteriaKey; iconType: string; choices: Choice[]; chip?: (value: string) => string };
  skillTypes: Choice[];
  areas: boolean;
  /** how a chosen value reads in the chips of the filters on, under the title of the panel (default: its tooltip) */
  chip?: (value: string) => string;
  /** the smallest value asked (a step: its input is shown) */
  threshold?: number;
}

type Group = 'unit' | 'buffs' | 'debuffs' | 'defense';

const GROUPS: { key: Group; title: string }[] = [
  { key: 'unit', title: STRINGS.unitSearch.unit },
  { key: 'buffs', title: STRINGS.unitSearch.buffs },
  { key: 'debuffs', title: STRINGS.unitSearch.debuffs },
  { key: 'defense', title: STRINGS.unitSearch.defense },
];

const BREAKS = ['atk', 'def', 'mag', 'spr'];

const PANELS: PanelConfig[] = [
  {
    key: 'buffs',
    group: 'buffs',
    title: STRINGS.unitSearch.statBuffs,
    chip: (v) => v.toUpperCase(),
    iconType: 'stat',
    choices: ['atk', 'def', 'mag', 'spr'].map((value) => ({
      value,
      tooltip: STRINGS.unitSearch.buffOf(ucFirst(value)),
    })),
    skillTypes: ACTIVES,
    areas: true,
    threshold: 5,
  },
  {
    key: 'breaks',
    group: 'debuffs',
    title: STRINGS.unitSearch.breaks,
    chip: (v) => v.toUpperCase(),
    iconType: 'ailment',
    // the value is the stat; the picture is the break of that stat
    choices: BREAKS.map((value) => ({
      value,
      icon: `break_${value}`,
      tooltip: STRINGS.unitSearch.breakOf(value.toUpperCase()),
    })),
    skillTypes: ACTIVES,
    areas: true,
    threshold: 1,
  },
  {
    key: 'tankAbilities',
    group: 'defense',
    title: STRINGS.unitSearch.tankAbilities,
    iconType: 'tankAbilities',
    choices: [
      { value: 'drawAttacks', tooltip: STRINGS.unitSearch.drawAttacks },
      { value: 'stCover', tooltip: STRINGS.unitSearch.stCover },
      { value: 'physicalAoeCover', tooltip: STRINGS.unitSearch.physicalAoeCover },
      { value: 'magicalAoeCover', tooltip: STRINGS.unitSearch.magicalAoeCover },
    ],
    skillTypes: text(
      [STRINGS.unitSearch.passiveSkills, 'passives'],
      [STRINGS.unitSearch.activeSkills, 'actives'],
      ['LB', 'lb'],
    ),
    areas: false,
  },
  {
    key: 'mitigation',
    group: 'defense',
    title: STRINGS.unitSearch.mitigation,
    iconType: 'mitigation',
    choices: [
      { value: 'globalMitigation', tooltip: STRINGS.unitSearch.mitigation },
      { value: 'magicalMitigation', tooltip: STRINGS.unitSearch.magicMitigation },
      { value: 'physicalMitigation', tooltip: STRINGS.unitSearch.physicalMitigation },
      { value: 'mirage', tooltip: STRINGS.unitSearch.mirage },
    ],
    skillTypes: text(
      [STRINGS.unitSearch.passiveSkills, 'passives'],
      [STRINGS.unitSearch.activeSkills, 'actives'],
      ['LB', 'lb'],
    ),
    areas: true,
    threshold: 5,
  },
  {
    key: 'morale',
    group: 'buffs',
    title: STRINGS.unitSearch.morale,
    iconType: 'morale',
    choices: [{ value: 'moraleFill', tooltip: STRINGS.unitSearch.increaseMorale }],
    skillTypes: text(
      [STRINGS.unitSearch.passiveSkills, 'passives'],
      [STRINGS.unitSearch.activeSkills, 'actives'],
      ['LB', 'lb'],
    ),
    areas: false,
    threshold: 50,
  },
  {
    key: 'elements',
    group: 'defense',
    title: STRINGS.unitSearch.elementalResistance,
    chip: ucFirst,
    iconType: 'element',
    choices: ELEMENT_CHOICES((e) => STRINGS.unitSearch.resistanceOf(ucFirst(e))),
    skillTypes: text(
      [STRINGS.unitSearch.passiveSkills, 'passives'],
      [STRINGS.unitSearch.activeSkills, 'actives'],
      ['LB', 'lb'],
      [STRINGS.unitSearch.counterSkills, 'counter'],
    ),
    areas: true,
    threshold: 5,
  },
  {
    key: 'physicalElementDamageBoosts',
    group: 'buffs',
    title: STRINGS.unitSearch.physicalDamageBoosts,
    chip: ucFirst,
    iconType: 'element',
    choices: ELEMENT_CHOICES((e) => STRINGS.unitSearch.physicalDamageBoost(e)),
    skillTypes: ACTIVES,
    areas: true,
    threshold: 5,
  },
  {
    key: 'magicalElementDamageBoosts',
    group: 'buffs',
    title: STRINGS.unitSearch.magicDamageBoosts,
    chip: ucFirst,
    iconType: 'element',
    choices: ELEMENT_CHOICES((e) => STRINGS.unitSearch.magicalDamageBoost(e)),
    skillTypes: ACTIVES,
    areas: true,
    threshold: 5,
  },
  {
    key: 'imbues',
    group: 'buffs',
    title: STRINGS.unitSearch.imbues,
    chip: ucFirst,
    iconType: 'element',
    choices: ELEMENT_CHOICES((e) => STRINGS.unitSearch.imbue(e)),
    skillTypes: text([STRINGS.unitSearch.activeSkills, 'actives'], ['LB', 'lb']),
    areas: true,
  },
  {
    key: 'imperils',
    group: 'debuffs',
    title: STRINGS.unitSearch.imperils,
    chip: ucFirst,
    iconType: 'element',
    choices: ELEMENT_CHOICES((e) => STRINGS.unitSearch.imperilOf(ucFirst(e))),
    skillTypes: ACTIVES,
    areas: true,
    threshold: 5,
  },
  {
    key: 'physicalKillers',
    group: 'buffs',
    title: STRINGS.unitSearch.killers,
    chip: (v) => STRINGS.unitSearch.physical(ucFirst(v)),
    iconType: 'killer-physical',
    choices: killerList.map((value) => ({ value, tooltip: STRINGS.unitSearch.physicalKiller(value) })),
    second: {
      key: 'magicalKillers',
      iconType: 'killer-magical',
      chip: (v) => STRINGS.unitSearch.magical(ucFirst(v)),
      choices: killerList.map((value) => ({ value, tooltip: STRINGS.unitSearch.magicalKiller(value) })),
    },
    skillTypes: text(
      [STRINGS.unitSearch.passiveSkills, 'passives'],
      [STRINGS.unitSearch.activeSkills, 'actives'],
      ['LB', 'lb'],
    ),
    areas: true,
    threshold: 5,
  },
  {
    key: 'racialMitigations',
    group: 'defense',
    title: STRINGS.unitSearch.racialMitigations,
    chip: ucFirst,
    iconType: 'racialMitigations',
    choices: racialMitigationList.map((value) => ({ value, tooltip: STRINGS.unitSearch.racialMitigation(value) })),
    skillTypes: text([STRINGS.unitSearch.activeSkills, 'actives'], ['LB', 'lb']),
    areas: true,
    threshold: 5,
  },
  {
    key: 'ailments',
    group: 'defense',
    title: STRINGS.unitSearch.ailmentResistance,
    chip: (v) => (v.startsWith('break_') ? STRINGS.unitSearch.breakChip(v.slice(6).toUpperCase()) : ucFirst(v)),
    iconType: 'ailment',
    choices: [...ailmentList, ...BREAKS.map((b) => `break_${b}`)].map((value) => ({
      value,
      tooltip: STRINGS.unitSearch.resistanceOf(
        value.startsWith('break')
          ? STRINGS.unitSearch.breakChip(value.replace('break_', '').toUpperCase())
          : ucFirst(value),
      ),
    })),
    skillTypes: text(
      [STRINGS.unitSearch.passiveSkills, 'passives'],
      [STRINGS.unitSearch.activeSkills, 'actives'],
      ['LB', 'lb'],
      [STRINGS.unitSearch.counterSkills, 'counter'],
    ),
    areas: true,
  },
  {
    key: 'weaponImperils',
    group: 'debuffs',
    title: STRINGS.unitSearch.weaponImperils,
    chip: (v) => (STRINGS.itemTypeNames as Record<string, string>)[v] ?? ucFirst(v),
    iconType: 'equipment',
    choices: weaponList.map((value) => ({ value, tooltip: STRINGS.unitSearch.imperilOf(ucFirst(value)) })),
    skillTypes: ACTIVES,
    areas: true,
    threshold: 5,
  },
];

/** Looks for the units by what their skills do (killers, imperils, chains, resistances...): a list of units and the detail of one. */
const ONLY_OWNED_KEY = 'unitSearchOnlyOwned';

const OWNED_RANK_KEY = 'unitSearchOwnedRank';

function savedFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function saveFlag(key: string, value: boolean): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // private window or blocked storage: the choice just lasts for this visit
  }
}

@Component({
  selector: 'app-unit-search',
  imports: [
    ActiveFilters,
    SearchBox,
    ChainingPanel,
    TabPanel,
    UnitList,
    UnitDetail,
    PageContent,
    ResultsBar,
    SearchBar,
    SplitView,
    Button,
    Checkbox,
    FilterHeading,
    ResultsHeading,
    Panel,
    ChoiceGroup,
    RarityFilter,
  ],
  templateUrl: './unit-search.html',
  styleUrls: ['../../shared/styles/search-page.css', '../../shared/styles/filter-options.css', './unit-search.css'],
})
export class UnitSearch {
  protected readonly t = STRINGS.unitSearch;
  private readonly staticData = inject(StaticData);
  private readonly inventory = inject(Inventory);
  private readonly route = inject(ActivatedRoute);
  private readonly location = inject(Location);
  private readonly serverContext = inject(ServerContext);

  // --- Game data ---
  private readonly searchUnits = signal<SearchUnit[]>([]);
  private readonly units = signal<Record<string, SkillUnit>>({});
  private readonly released = signal<Record<string, unknown>>({});
  protected readonly itemsById = signal<Record<string, Item>>({});
  protected readonly ready = signal(false);

  // --- The search ---
  protected readonly state = signal<UnitSearchState>({
    ...defaultState(),
    onlyOwned: savedFlag(ONLY_OWNED_KEY),
    ownedRank: savedFlag(OWNED_RANK_KEY),
  });
  protected readonly versionChoices = versionChoices;
  protected readonly versionsLabel = STRINGS.gameVersions.label;
  private readonly searchBox = viewChild(SearchBox);
  private readonly resultsElement = viewChild<ElementRef<HTMLElement>>('resultsBox');
  private readonly end = viewChild<ElementRef<HTMLElement>>('end');
  protected readonly showingResults = signal(false);
  private readonly debounce = debouncer();
  protected readonly failed = signal(false);

  protected readonly panels = PANELS;
  protected readonly rarityPairs = computed(() => rarityPairs(this.searchUnits(), this.released()));
  protected readonly typeChoices: Choice[] = typeList
    .slice(0, typeList.length - 2)
    .map((value) => ({ value, tooltip: (STRINGS.itemTypeNames as Record<string, string>)[value] }));
  protected readonly seriesChoices: Choice[] = Object.entries(series).map(([label, ids]) => ({
    value: String(ids),
    label,
  }));
  /** only the icon (`restriction-<role>`), with its tooltip */
  protected readonly roleChoices: Choice[] = roleList.map((value) => ({
    value,
    tooltip: iconInfo(`restriction-${value}`)?.title,
  }));
  protected readonly loggedIn = computed(() => this.inventory.status() === 'loaded');

  // --- The tabs and the filters that are on ---
  protected readonly tab = signal<Group>('unit');
  protected readonly filters = computed<(ActiveFilter & { group: Group })[]>(() => {
    const { baseRarity, maxRarity, types, series, roles, versions, skillFilter, criteria } = this.state();
    const nameOf = (choices: Choice[], v: string): string => {
      const choice = choices.find((c) => c.value === v);
      return choice?.label ?? choice?.tooltip ?? v;
    };
    const named = (choices: Choice[], values: string[]): string => values.map((v) => nameOf(choices, v)).join(', ');
    const list: (ActiveFilter & { group: Group })[] = [];
    if (baseRarity.length)
      list.push({
        key: 'baseRarity',
        group: 'unit',
        label: STRINGS.unitSearch.baseRarityChip(baseRarity.map(rarityName).join(', ')),
      });
    if (maxRarity.length)
      list.push({
        key: 'maxRarity',
        group: 'unit',
        label: STRINGS.unitSearch.maxRarityChip(maxRarity.map(rarityName).join(', ')),
      });
    if (types.length) list.push({ key: 'types', group: 'unit', label: named(this.typeChoices, types) });
    if (roles.length) list.push({ key: 'roles', group: 'unit', label: named(this.roleChoices, roles) });
    if (series.length) list.push({ key: 'series', group: 'unit', label: named(this.seriesChoices, series) });
    if (versions.length) list.push({ key: 'versions', group: 'unit', label: named(versionChoices, versions) });
    if (skillFilter.chainFamily !== 'none') {
      const cast = skillFilter.multicastCount > 1 ? ` x${skillFilter.multicastCount}` : '';
      list.push({
        key: 'chain',
        group: 'unit',
        label: STRINGS.unitSearch.chainChip(
          (skillFilter.chainFamily === 'chainTag' ? STRINGS.unitSearch.chainByItselfChip : skillFilter.chainFamily) + cast,
        ),
      });
    }
    for (const panel of PANELS) {
      const values = [
        ...criteria[panel.key].values.map((v) => panel.chip?.(v) ?? nameOf(panel.choices, v)),
        ...(panel.second
          ? criteria[panel.second.key].values.map((v) => panel.second!.chip?.(v) ?? nameOf(panel.second!.choices, v))
          : []),
      ];
      if (!values.length) continue;
      const least = criteria[panel.key].threshold;
      list.push({
        key: panel.key,
        group: panel.group,
        label: `${panel.title}: ${values.join(', ')}${least ? ` ≥${least}` : ''}`,
      });
    }
    return list;
  });
  protected readonly tabs = computed(() => tabsWithCounts(GROUPS, this.filters()));
  protected panelsOf(group: Group): PanelConfig[] {
    return PANELS.filter((panel) => panel.group === group);
  }

  // --- The results ---
  private readonly allRanks = computed<SearchContext>(() => ({
    searchUnits: this.searchUnits(),
    units: this.units(),
    released: this.released(),
    owned: this.loggedIn() ? this.inventory.units() : undefined,
  }));
  private readonly atRank = computed(() => this.state().onlyOwned && this.state().ownedRank && this.loggedIn());
  /** the Builder data of the lower rarities (`withFormData`): loaded once the owned rank is asked */
  protected readonly builderForms = resource({
    params: () => this.atRank() || undefined,
    loader: () => this.staticData.get<BuilderForms>('unitsWithPassives', true),
  });
  protected readonly loadingRank = computed(() => this.atRank() && !this.builderForms.hasValue());
  private readonly context = computed<SearchContext>(() => {
    const context = this.allRanks();
    return this.atRank() && this.builderForms.hasValue() ? atOwnedRank(context, this.builderForms.value()) : context;
  });
  /** the state the results come from: they are not searched again (back to the first page) when skills are opened */
  private readonly search = computed(() => this.state(), { equal: sameSearch });
  protected readonly results = computed<Result[]>(() =>
    this.ready() && hasSearch(this.search()) && !this.loadingRank()
      ? sortResults(filterUnits(this.search(), this.context()), this.search())
      : [],
  );
  private readonly limit = linkedSignal<Result[], number>({ source: this.results, computation: () => PAGE_SIZE });
  /** the results shown so far: more come as the page is scrolled */
  protected readonly visible = computed(() => this.ordered(this.results()).slice(0, this.limit()));
  protected readonly searched = computed(() => hasSearch(this.state()));

  // --- The list and the detail ---
  protected readonly chainingTitle = STRINGS.chainingPanel.chainingFamily;
  protected readonly folds = new Folds();
  private readonly sort = signal<string | undefined>(undefined);
  protected readonly detailTab = signal<DetailTab>('skills');
  protected readonly columns = computed(() => askedValues(this.state()).slice(0, COLUMNS));
  /** none once its column is gone */
  protected readonly sortedBy = computed(() => this.columns().find((column) => column.id === this.sort())?.id);
  private readonly pickedResult = computed(() => this.results().find((result) => result.unit.id === this.state().unit));
  /** the unit of the detail: the one picked, else the first of the list */
  protected readonly selected = computed(() => this.pickedResult() ?? this.visible()[0]);
  /** a unit was picked: where there is room for one of the two only, the detail takes the place of the list */
  protected readonly opened = computed(() => !!this.pickedResult());
  private readonly split = viewChild(SplitView);

  constructor() {
    // a link pasted while the page is open (only the # changes): its filters replace the ones on screen
    this.route.fragment.pipe(takeUntilDestroyed()).subscribe((fragment) => {
      if (!this.ready() || !fragment) return;
      this.state.set({ ...stateFromHash(fragment), onlyOwned: this.state().onlyOwned, ownedRank: this.state().ownedRank });
      this.searchBox()?.show(this.state().searchText);
    });
    // the filters in the URL, so a search can be shared
    afterRenderEffect(() => {
      const state = this.state();
      if (!this.ready()) return;
      const hash = stateToHash(state);
      this.location.replaceState(this.location.path(false) + (hash ? `#${hash}` : ''));
    });
    showMoreOnScroll(this.end, this.limit, () => this.results().length, PAGE_SIZE, '600px');
    afterRenderEffect(() => {
      // the words searched are highlighted again whenever the list or the detail is redrawn
      this.visible();
      this.selected();
      this.detailTab();
      const results = this.resultsElement()?.nativeElement;
      if (results) highlightText(results, searchTokens(this.state().searchText));
    });
    this.load();
  }

  /** the results in the order of the column picked, else of the search */
  private ordered(results: Result[]): Result[] {
    const column = this.sortedBy();
    if (!column) return results;
    const state = this.state();
    const amount = new Map(
      results.map((result) => [
        result,
        matchedValues(result.searchData, state).find((match) => valueId(match) === column)?.amount ?? 0,
      ]),
    );
    return [...results].sort((a, b) => amount.get(b)! - amount.get(a)!);
  }

  /** a second click goes back to the order of the search */
  protected toggleSort(column: string): void {
    this.sort.set(this.sortedBy() === column ? undefined : column);
  }

  protected pick(unitId: string): void {
    // another unit is shown at its max rarity
    if (unitId !== this.state().unit) this.patch({ unit: unitId, form: '' });
    this.split()?.picking();
  }

  /** a panel not touched yet is open when it is the first of its tab, or has a choice */

  @HostListener('window:keydown.escape', ['$event'])
  protected escape(event: Event): void {
    if (escapeClearsSearch(event)) this.clearSearch();
  }

  protected clearSearch(): void {
    this.patch({ searchText: '' });
    this.searchBox()?.clear();
  }

  /** at start, and again after a failed download */
  protected load(): void {
    if (this.builderForms.error()) this.builderForms.reload();
    runLoad(this.failed, () => this.start());
  }

  private async start(): Promise<void> {
    const [data, cards, units, searchUnits, released] = await Promise.all([
      this.staticData.get<Item[]>('data', true),
      this.staticData.get<Record<string, VisionCard>>('visionCards'),
      this.staticData.get<Record<string, SkillUnit>>('unitsWithSkill', true),
      this.staticData.get<SearchUnit[]>('unitSearch'),
      this.staticData.get<Record<string, unknown>>('releasedUnits'),
    ]);
    prepareUnitSearch(units);
    const byId: Record<string, Item> = {};
    for (const item of [...data, ...cardsAsItems(cards)]) byId[item.id] = item;
    this.itemsById.set(byId);
    this.units.set(units);
    this.searchUnits.set(searchUnits);
    this.released.set(released);
    const fragment = this.route.snapshot.fragment;
    if (fragment) {
      const { onlyOwned, ownedRank } = this.state();
      this.state.set({ ...stateFromHash(fragment), onlyOwned, ownedRank });
    }
    this.ready.set(true);
  }

  // --- Changing the filters ---

  /** the choices are kept for the next visits: a link does not carry them */
  protected setOnlyOwned(checked: boolean): void {
    this.patch({ onlyOwned: checked });
    saveFlag(ONLY_OWNED_KEY, checked);
  }

  protected setOwnedRank(checked: boolean): void {
    this.patch({ ownedRank: checked });
    saveFlag(OWNED_RANK_KEY, checked);
  }

  protected patch(change: Partial<UnitSearchState>): void {
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected criteria(key: CriteriaKey): Criteria {
    return this.state().criteria[key];
  }

  protected setCriteria(key: CriteriaKey, change: Partial<Criteria>): void {
    this.state.update((state) => ({
      ...state,
      criteria: { ...state.criteria, [key]: { ...state.criteria[key], ...change } } as AllCriteria,
    }));
  }

  /** The killers share the skill types, the target areas and the threshold of their panel. */
  protected setPanel(panel: PanelConfig, change: Partial<Criteria>): void {
    this.setCriteria(panel.key, change);
    if (panel.second) this.setCriteria(panel.second.key, change);
  }

  protected setThreshold(panel: PanelConfig, event: Event): void {
    const value = parseInt((event.target as HTMLInputElement).value, 10);
    this.debounce(() => this.setPanel(panel, { threshold: Number.isNaN(value) ? 0 : value }));
  }

  protected hasValues(panel: PanelConfig): boolean {
    return (
      this.criteria(panel.key).values.length + (panel.second ? this.criteria(panel.second.key).values.length : 0) > 0
    );
  }

  protected clearPanel(panel: PanelConfig): void {
    this.setCriteria(panel.key, { values: [] });
    if (panel.second) this.setCriteria(panel.second.key, { values: [] });
  }

  /** The target areas matter only for the skills that have a target. */
  protected showAreas(panel: PanelConfig): boolean {
    if (!panel.areas) return false;
    const types = this.criteria(panel.key).skillTypes;
    return types.some((t) => ['actives', 'lb', 'counter'].includes(t));
  }

  protected removeFilter(key: string): void {
    const panel = PANELS.find((p) => p.key === key);
    if (panel) this.clearPanel(panel);
    else if (key === 'chain') this.setSkillFilter(defaultSkillFilter());
    else if (key === 'baseRarity' || key === 'maxRarity' || key === 'types' || key === 'series' || key === 'roles' || key === 'versions')
      this.patch({ [key]: [] });
  }

  protected clearFilters(): void {
    this.patch({
      baseRarity: [],
      maxRarity: [],
      types: [],
      series: [],
      roles: [],
      versions: [],
      skillFilter: defaultSkillFilter(),
      criteria: defaultCriteria(),
    });
  }

  protected setSkillFilter(skillFilter: SkillFilter): void {
    this.state.update((state) => ({ ...state, skillFilter }));
  }

  protected toggleAllSkills(unitId: string): void {
    const shown = this.state().fullyDisplayedUnits;
    this.patch({
      fullyDisplayedUnits: shown.includes(unitId) ? shown.filter((id) => id !== unitId) : [...shown, unitId],
    });
  }
}
