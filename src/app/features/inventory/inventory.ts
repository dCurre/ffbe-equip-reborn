import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  effect,
  ElementRef,
  HostListener,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { typeList, weaponList } from '../../../core/constants/item-types';
import { Item, containsText, buildSearchString } from '../../game/helpers/item';
import { releaseDate } from '../../game/helpers/release-date';
import { VisionCard } from '../../game/helpers/vision-cards';
import type { ReleasedUnit } from '../../game/models/unit.model';
import type { GameUnit } from '../units/unit-model';
import { PageContent } from '../../layout/page-content/page-content';
import { downloadBlob } from '../../shared/helpers/export';
import { Inventory as UserInventory } from '../../shared/services/inventory';
import { escapeClearsSearch, SearchBox } from '../../shared/components/search-box/search-box';
import { StaticData } from '../../shared/services/static-data';
import { Toast } from '../../shared/services/toast';
import { Button } from '../../shared/components/button/button';
import { Modal } from '../../shared/components/modal/modal';
import { InventoryCard } from './inventory-card/inventory-card';
import { Consumable, consumableEntry } from './consumable';
import { InventoryStats } from './inventory-stats/inventory-stats';
import { InventoryEnhancementModal } from './inventory-enhancement-modal/inventory-enhancement-modal';
import { DropdownMenu, MenuItem } from '../../shared/components/dropdown-menu/dropdown-menu';
import { LoadStatus } from '../../shared/components/load-status/load-status';
import { ActionLink } from '../../shared/components/action-link/action-link';
import { CollectionLayout } from '../../shared/components/collection-layout/collection-layout';
import { CollectionTools } from '../../shared/components/collection-tools/collection-tools';
import { TabItem } from '../../shared/components/tab-bar/tab-bar';
import { TabPanel } from '../../shared/components/tab-panel/tab-panel';
import { showMoreOnScroll } from '../../shared/helpers/infinite-scroll';
import {
  ADD_ALL_EQUIPMENT,
  ADD_ALL_MATERIA,
  addAll,
  addItem,
  buildEntries,
  changeCardLevel,
  clearEnhancements,
  dropEmptyCopy,
  Enchantments,
  exportCsv,
  exportJson,
  inventoryStats,
  isLimitedTo,
  ItemEntry,
  removeItem,
  sortEntries,
  startEnhancement,
  toggleEnhancement,
  farmableStmrLines,
} from './inventory-model';
import { restrictionList } from '../../../core/constants/unit-restrictions';
import { iconInfo } from '../../shared/components/icon/icon-map';
import { ClearFilters } from '../../shared/components/clear-filters/clear-filters';
import { Icon } from '../../shared/components/icon/icon';
import { Choice, ChoiceGroup } from '../../shared/components/choice-group/choice-group';
import { STRINGS } from '../../strings/en';
import { savedView, saveView, SortChoice, SORTS } from './inventory-view';

type Tab = 'equipment' | 'materia' | 'consumables' | 'farmableStmr' | 'history' | 'settings';

interface Group {
  type: string;
  lines: ItemEntry[];
}

/** A group as drawn: the lines shown so far, and how many it has. */
interface ShownGroup extends Group {
  total: number;
}

interface Release {
  date: string;
  sources: { type: string; name?: string; units?: string[]; ids?: string[] }[];
}

const PAGE_SIZE = 60;
/** kana or kanji: the name of an item only Japan has (the Global data keeps the Japanese name) */
const JAPANESE = /[\u3040-\u30ff\u4e00-\u9fff]/;
const HISTORY_FIRST = 4;
const HISTORY_PAGE = 3;

/** The items the user owns: add, remove, enhance, with the statistics, the STMR that can be made and the items to sell. */
@Component({
  selector: 'app-inventory',
  imports: [
    InventoryStats,
    NgTemplateOutlet,
    PageContent,
    Button,
    DropdownMenu,
    LoadStatus,
    ActionLink,
    CollectionLayout,
    CollectionTools,
    TabPanel,
    InventoryCard,
    InventoryEnhancementModal,
    Modal,
    ClearFilters,
    Icon,
    ChoiceGroup,
    SearchBox,
  ],
  templateUrl: './inventory.html',
  styleUrls: ['../../shared/styles/filter-panel.css', './inventory.css'],
})
export class InventoryPage {
  protected readonly t = STRINGS.inventory;

  private readonly route = inject(ActivatedRoute);
  private readonly staticData = inject(StaticData);
  protected readonly user = inject(UserInventory);
  private readonly toast = inject(Toast);

  // --- Game data ---
  private readonly data = signal<Item[]>([]);
  private readonly cards = signal<VisionCard[]>([]);
  protected readonly units = signal<Record<string, GameUnit>>({});
  protected readonly enchantments = signal<Enchantments>({});
  private readonly releases = signal<Release[]>([]);
  private readonly consumableList = signal<Consumable[]>([]);
  private readonly dataReady = signal(false);

  protected readonly ready = computed(() => this.dataReady() && this.user.status() !== 'loading');
  protected readonly loginNeeded = computed(() => this.user.status() === 'notLoaded');
  protected readonly showInventory = computed(() => this.ready() && !this.loginNeeded());

  // --- What is shown ---
  private readonly saved = savedView();
  protected readonly tab = signal<Tab>(this.saved.tab);
  /** the search is the same on every tab (the box is only hidden on the others) */
  protected readonly search = signal('');
  protected readonly searchable = computed(() =>
    ['equipment', 'materia', 'consumables', 'farmableStmr', 'history'].includes(this.tab()),
  );
  /** on the equipment and materia tabs: only what the user owns */
  protected readonly onlyOwned = signal(this.saved.onlyOwned);
  protected readonly onlyEnhanced = signal(this.saved.onlyEnhanced);
  protected readonly onlyExAbilities = signal(this.saved.onlyExAbilities);
  protected readonly stmrMoogle = signal(this.saved.stmrMoogle);
  protected readonly onlyTimeLimited = signal(this.saved.onlyTimeLimited);
  protected readonly excludeJp = signal(this.saved.excludeJp);
  /** on a phone the filters are closed until asked for */
  protected readonly filtersOpen = signal(false);
  protected readonly sidebarCollapsed = signal(window.innerWidth < 990);
  protected readonly exportItems: MenuItem[] = [
    { label: STRINGS.inventory.exportAsCsv, run: () => this.exportCsv() },
    { label: STRINGS.inventory.exportAsJson, run: () => this.exportJson() },
  ];
  protected readonly tabs: TabItem<Tab>[] = [
    { key: 'equipment', title: STRINGS.inventory.showAllEquipments, icon: 'equipments' },
    { key: 'materia', title: STRINGS.inventory.showAllMateria, icon: 'materia' },
    {
      key: 'consumables',
      title: STRINGS.inventory.showAllConsumables,
      image: 'img/items/item_1000.png',
      kind: 'large',
    },
    {
      key: 'farmableStmr',
      title: STRINGS.inventory.showObtainableStmr,
      image: 'img/units/unit_ills_906000105.png',
      kind: 'stmr',
    },
    { key: 'history', title: STRINGS.inventory.showInventoryByEvents, icon: 'history' },
    { key: 'settings', title: STRINGS.inventory.showInventoryTools, icon: 'settings' },
  ];
  private readonly searchBox = viewChild(SearchBox);

  /** the types to show on the tabs that list by type; none selected shows every type */
  protected readonly selectedTypes = signal<readonly string[]>(this.saved.types);
  /** the kinds of consumable to show (none selected: all) */
  protected readonly selectedGroups = signal<readonly string[]>([]);
  protected readonly groupChoices: Choice[] = Object.entries(STRINGS.inventory.consumableGroups).map(
    ([value, label]) => ({ value, label }),
  );
  /** the sexes and roles the items are limited to (an item matching any of them is shown) */
  protected readonly selectedRestrictions = signal<readonly string[]>(this.saved.restrictions);
  /** the types to hide (a second click on a type button) */
  protected readonly excludedTypes = signal<readonly string[]>(this.saved.excludedTypes);
  /** the sort chosen on each tab (none: the default of the tab, shown as selected): a stat from the highest and off, the name ascending, descending and off */
  private readonly sorts = signal<Record<string, SortChoice | null>>(this.saved.sorts);
  /** the sort of the open tab: each tab keeps its own */
  protected readonly sort = computed(() => this.sorts()[this.tab()] ?? null);
  private setSort(value: SortChoice | null): void {
    this.sorts.update((sorts) => ({ ...sorts, [this.tab()]: value }));
  }
  protected readonly sortChoices = computed<Choice[]>(() => {
    const current = this.sort();
    // the items have a name only
    return SORTS.filter((value) => this.tab() !== 'consumables' || value === 'name')
      .map((value): Choice => (value === 'name' ? { value, label: 'A-Z' } : { value }))
      .map((choice) => {
        const on = current?.stat === choice.value;
        const single = choice.value !== 'name';
        const standard = this.byType()
          ? STRINGS.inventory.groupedByType
          : this.tab() === 'consumables'
            ? STRINGS.inventory.inGameOrder
            : this.defaultSortStat() === 'name'
              ? STRINGS.inventory.aToZ
              : STRINGS.inventory.atkFromTheHighest;
        const next = single
          ? on
            ? STRINGS.inventory.theDefault(standard)
            : STRINGS.inventory.theHighestFirst
          : !on
            ? STRINGS.inventory.ascending
            : current.ascending
              ? STRINGS.inventory.descending
              : STRINGS.inventory.theDefault(standard);
        return {
          ...choice,
          label: on && !single ? `${choice.label ?? ''} ${current.ascending ? '↑' : '↓'}`.trim() : choice.label,
          tooltip: STRINGS.inventory.sortByClickFor(
            choice.value === 'name' ? STRINGS.inventory.name : choice.value.toUpperCase(),
            next,
          ),
        };
      });
  });

  // --- The lines ---
  private readonly entries = computed(() =>
    buildEntries(this.data(), this.cards(), this.user.items(), this.enchantments()),
  );
  private readonly allLines = computed(() => [...this.entries().equipments, ...this.entries().materia]);
  protected readonly stats = computed(() => inventoryStats(this.data(), this.user.items()));

  private readonly stmrLines = computed<ItemEntry[]>(() =>
    farmableStmrLines(this.data(), this.user.units(), this.user.items())
      .filter((line) => (line.stmrAccess?.stmrMoogle ?? 0) <= this.stmrMoogle())
      .filter((line) => !this.onlyTimeLimited() || this.units()[line.item['stmrUnit']!]?.summon_type === 'event'),
  );

  private readonly tabLines = computed<ItemEntry[]>(() => {
    switch (this.tab()) {
      case 'equipment':
        return this.entries().equipments;
      case 'materia':
        return this.entries().materia;
      case 'farmableStmr':
        return this.stmrLines();
      default:
        return [];
    }
  });

  protected readonly lines = computed<ItemEntry[]>(() => {
    const tab = this.tab();
    if (tab === 'history' || tab === 'settings' || tab === 'consumables') return [];
    const text = this.search();
    const restrictions = this.shownRestrictions();
    const lines = this.tabLines()
      .filter((line) => !text || containsText(text, line.item))
      .filter((line) => !this.ownedFilter() || line.ownedNumber)
      .filter((line) => !this.enhancedFilter() || line.enhanced)
      .filter((line) => !this.exAbilityFilter() || line.item.exAbility)
      .filter((line) => !restrictions.length || restrictions.some((value) => isLimitedTo(line.item, value)));
    const types = this.shownTypes();
    const hidden = this.shownExcluded();
    return sortEntries(
      lines.filter(
        (line) =>
          !this.byType() || ((!types.length || types.includes(line.item.type)) && !hidden.includes(line.item.type)),
      ),
      this.sort()?.stat ?? this.defaultSortStat(),
      // the stats go from the highest and the names from A unless turned around
      this.sort() ? this.sort()!.ascending !== (this.sort()!.stat === 'name') : false,
      !this.sort(),
    );
  });

  /** The types of the tab (before the type filter), to choose from. */
  protected readonly typeChoices = computed<Choice[]>(() => {
    const present = new Set(this.tabLines().map((line) => line.item.type));
    return typeList
      .filter((type) => present.has(type))
      .map((value) => ({ value, tooltip: (STRINGS.itemTypeNames as Record<string, string>)[value] ?? value }));
  });
  /** The sexes and roles some item of the tab is limited to, to choose from (they can hide an item from the Builder). */
  protected readonly restrictionChoices = computed<Choice[]>(() => {
    if (!['equipment', 'materia'].includes(this.tab())) return [];
    const values = new Set<string>();
    for (const { item } of this.tabLines()) {
      if (item['exclusiveSex']) values.add(item['exclusiveSex']);
      for (const role of item['exclusiveRoles'] ?? []) values.add(role);
    }
    // only the icon (`restriction-<value>`), with the tooltip of the table of icons, as the type buttons have theirs
    return restrictionList
      .filter((value) => values.has(value))
      .map((value) => ({ value, tooltip: iconInfo(`restriction-${value}`)?.title }));
  });
  private readonly shownRestrictions = computed(() => {
    const available = new Set(this.restrictionChoices().map((choice) => choice.value));
    return this.selectedRestrictions().filter((value) => available.has(value));
  });
  /** The type buttons in two rows: the weapons, then what protects (and the materia, the cards). */
  protected readonly weaponChoices = computed(() => this.typeChoices().filter((c) => weaponList.includes(c.value)));
  protected readonly defenseChoices = computed(() => this.typeChoices().filter((c) => !weaponList.includes(c.value)));
  /** What is selected and still on the tab (a type of another tab is ignored). */
  private readonly shownTypes = computed(() => {
    const available = new Set(this.typeChoices().map((choice) => choice.value));
    return this.selectedTypes().filter((type) => available.has(type));
  });
  private readonly shownExcluded = computed(() => {
    const available = new Set(this.typeChoices().map((choice) => choice.value));
    return this.excludedTypes().filter((type) => available.has(type));
  });
  /** how many of the filters are on: the types chosen or excluded, a sort */
  protected readonly activeFilters = computed(
    () =>
      this.shownTypes().length +
      this.shownExcluded().length +
      this.shownRestrictions().length +
      (this.tab() === 'consumables' ? this.selectedGroups().length : 0) +
      (this.sort() ? 1 : 0) +
      (this.ownedFilter() ? 1 : 0) +
      (this.enhancedFilter() ? 1 : 0) +
      (this.exAbilityFilter() ? 1 : 0) +
      (this.timeLimitedFilter() ? 1 : 0),
  );
  /** the "only owned" filter is on, on a tab it applies to */
  protected readonly ownedFilter = computed(
    () => this.onlyOwned() && ['equipment', 'materia', 'consumables'].includes(this.tab()),
  );
  /** the "has enhancement" filter is on: only equipment can be enhanced */
  protected readonly enhancedFilter = computed(() => this.onlyEnhanced() && this.tab() === 'equipment');
  /** the "EX ability" filter is on: they are materia */
  private readonly exAbilityFilter = computed(() => this.onlyExAbilities() && this.tab() === 'materia');
  /** the "time limited" filter is on: only the STMR tab has it */
  private readonly timeLimitedFilter = computed(() => this.onlyTimeLimited() && this.tab() === 'farmableStmr');
  protected readonly showSort = computed(() => !['history', 'settings'].includes(this.tab()));
  /** what is selected while nothing is chosen: the materia go by name, the equipment by ATK */
  private readonly defaultSortStat = computed(() => (this.tab() === 'materia' ? 'name' : 'atk'));

  /** what is pressed: the sort chosen (the equipment list has none until one is chosen: it is grouped by type) */
  protected readonly sortSelected = computed(() => {
    const stat =
      this.sort()?.stat ?? (this.byType() || this.tab() === 'consumables' ? undefined : this.defaultSortStat());
    return stat ? [stat] : [];
  });

  protected readonly byType = computed(() => this.tab() === 'equipment');
  protected readonly groups = computed<Group[]>(() => {
    // a sort chosen is over all the items: the type of the weapon does not split it
    if (this.sort()) return this.lines().length ? [{ type: 'all', lines: this.lines() }] : [];
    // one group for each type, even when the lines of a type are not next to each other (the groups are tracked by type)
    const groups = new Map<string, Group>();
    for (const line of this.lines()) {
      const group = groups.get(line.item.type) ?? { type: line.item.type, lines: [] };
      group.lines.push(line);
      groups.set(line.item.type, group);
    }
    return [...groups.values()];
  });

  /** The lines drawn: more of them are drawn when the end of the list comes into view. */
  private readonly limit = linkedSignal<ItemEntry[], number>({ source: this.lines, computation: () => PAGE_SIZE });
  protected readonly visibleGroups = computed(() => {
    let left = this.limit();
    const result: ShownGroup[] = [];
    for (const group of this.groups()) {
      if (left <= 0) break;
      result.push({ type: group.type, lines: group.lines.slice(0, left), total: group.lines.length });
      left -= group.lines.length;
    }
    return result;
  });
  private readonly end = viewChild<ElementRef<HTMLElement>>('end');

  // --- Consumables ---
  /** the consumables of the game that match the search (and are owned, with the filter), the owned count of each */
  protected readonly consumables = computed(() => {
    const text = this.search().toLowerCase();
    const owned = this.user.consumables();
    const lines = this.consumableList()
      .filter((item) => !text || item.name.toLowerCase().includes(text) || item.alt?.toLowerCase().includes(text))
      .filter((item) => !this.excludeJp() || !(item.jp || JAPANESE.test(item.name)))
      .filter((item) => !this.selectedGroups().length || this.selectedGroups().includes(item.group))
      .map((item) => consumableEntry(item, Number(owned[item.id]) || 0))
      .filter((line) => !this.ownedFilter() || line.ownedNumber);
    const sort = this.sort();
    if (sort) lines.sort((a, b) => a.item.name.localeCompare(b.item.name) * (sort.ascending ? 1 : -1));
    return lines;
  });
  private readonly consumableLimit = linkedSignal<unknown, number>({
    source: this.consumables,
    computation: () => PAGE_SIZE,
  });
  protected readonly visibleConsumables = computed(() => this.consumables().slice(0, this.consumableLimit()));

  // --- History ---
  protected readonly historyCount = linkedSignal<Tab, number>({ source: this.tab, computation: () => HISTORY_FIRST });
  protected readonly history = computed(() => {
    const lines = this.allLines();
    const tmr = new Map<string, ItemEntry>();
    const stmr = new Map<string, ItemEntry>();
    const byEvent = new Map<string, ItemEntry[]>();
    const byId = new Map<string, ItemEntry>();
    for (const line of lines) {
      const item = line.item;
      if (item['tmrUnit']) tmr.set(item['tmrUnit'], line);
      if (item['stmrUnit']) stmr.set(item['stmrUnit'], line);
      for (const event of item['eventNames'] ?? []) byEvent.set(event, [...(byEvent.get(event) ?? []), line]);
      byId.set(item.id, line);
    }
    const text = this.search();
    return this.releases()
      .map((release) => ({
        date: release.date,
        sources: release.sources
          .map((source) => {
            let items: (ItemEntry | undefined)[] = [];
            let title = source.name ?? '';
            if (source.type === 'banner') {
              const names = (source.units ?? []).map((id) => this.units()[id]?.name ?? id);
              title =
                names.length > 1
                  ? STRINGS.inventory.andLast(names.slice(0, -1).join(', '), names[names.length - 1])
                  : names.join('');
              items = (source.units ?? []).flatMap((id) => [tmr.get(id), stmr.get(id)]);
            } else if (source.type === 'event') items = byEvent.get(source.name ?? '') ?? [];
            else if (source.type === 'storyPart') items = (source.ids ?? []).map((id) => byId.get(id));
            return { title, items: items.filter((i): i is ItemEntry => !!i && (!text || containsText(text, i.item))) };
          })
          .filter((source) => !text || source.items.length), // a search keeps only what has a match
      }))
      .filter((release) => !text || release.sources.length);
  });

  // --- Dialogs ---
  protected readonly enhancing = signal<{ item: Item; pos: number } | null>(null);
  protected readonly enhancingOpen = signal(false);
  protected readonly enhancingLine = computed(() => {
    const current = this.enhancing();
    if (!current) return null;
    // a copy: the picker sees a new list when the bonuses change in place
    const enhancements = [...(this.user.items().enchantments[current.item.id]?.[current.pos] ?? [])] as (
      string | number
    )[];
    return { item: current.item, enhancements };
  });
  protected readonly limitOpen = signal(false);
  private limitLine: ItemEntry | null = null;
  protected readonly limitNumber = signal(0);
  protected readonly addAllOpen = signal(false);
  protected readonly removeAllOpen = signal(false);
  private addedWithAddAll: ItemEntry[] = [];
  protected readonly undoAvailable = signal(false);
  protected readonly busy = signal(false);

  constructor() {
    showMoreOnScroll(this.end, this.limit, () => this.lines().length, PAGE_SIZE, '600px');
    showMoreOnScroll(
      this.end,
      this.historyCount,
      () => (this.tab() === 'history' ? this.history().length : 0),
      HISTORY_PAGE,
      '600px',
    );
    showMoreOnScroll(
      this.end,
      this.consumableLimit,
      () => (this.tab() === 'consumables' ? this.consumables().length : 0),
      PAGE_SIZE,
      '600px',
    );
    effect(() =>
      saveView({
        tab: this.tab(),
        onlyOwned: this.onlyOwned(),
        onlyEnhanced: this.onlyEnhanced(),
        onlyExAbilities: this.onlyExAbilities(),
        onlyTimeLimited: this.onlyTimeLimited(),
        excludeJp: this.excludeJp(),
        stmrMoogle: this.stmrMoogle(),
        types: [...this.selectedTypes()],
        excludedTypes: [...this.excludedTypes()],
        restrictions: [...this.selectedRestrictions()],
        sorts: this.sorts(),
      }),
    );
    this.start();
  }

  protected typeName(type: string): string {
    return (STRINGS.itemTypeNames as Record<string, string>)[type] ?? STRINGS.inventory.visionCards;
  }

  @HostListener('window:keydown.escape', ['$event'])
  protected escape(event: Event): void {
    if (escapeClearsSearch(event)) this.clearSearch();
  }

  protected clearSearch(): void {
    this.search.set('');
    this.searchBox()?.clear();
  }

  private async start(): Promise<void> {
    try {
      const [data, units, cards, enchantments, released, releases, consumables] = await Promise.all([
        this.staticData.get<Item[]>('data', true),
        this.staticData.get<Record<string, GameUnit>>('units', true),
        this.staticData.get<Record<string, VisionCard>>('visionCards'),
        this.staticData.get<Enchantments>('itemEnchants'),
        this.staticData.get<Record<string, ReleasedUnit>>('releasedUnits'),
        this.staticData.get<Release[]>('lastItemReleases'),
        this.staticData.get<Consumable[]>('consumables'),
      ]);
      for (const [id, unit] of Object.entries(units)) if (released[id]) unit.summon_type = released[id].type;
      for (const item of data) item.searchString = buildSearchString(item, units);
      const cardList = Object.values(cards);
      for (const card of cardList) card.searchString = card.name + (card['jpname'] ? `|${card['jpname']}` : '');
      this.data.set(data);
      this.units.set(units);
      this.cards.set(cardList);
      this.enchantments.set(enchantments);
      this.consumableList.set(consumables);
      this.releases.set(releases.map((release) => ({ ...release, date: releaseDate(release.date) })));
      this.dataReady.set(true);
    } catch {
      this.toast.show(STRINGS.inventory.errorWhileLoadingThe, 'error');
    }
  }

  // --- Navigation ---

  protected showTab(tab: Tab): void {
    this.tab.set(tab);
  }

  /** A stat: pressed once it sorts from the highest, again it goes back to the default. The name: ascending, descending, off. */
  protected pickSort(value: readonly string[]): void {
    const stat = value[0];
    const current = this.sort();
    // the stats have one order only (the highest first): a press turns it on, the next off
    if (stat !== 'name') {
      this.setSort(stat && current?.stat !== stat ? { stat, ascending: false } : null);
      return;
    }
    if (!stat || current?.stat !== stat) this.setSort(stat ? { stat, ascending: true } : null);
    else this.setSort(current.ascending ? { stat, ascending: false } : null);
  }

  protected clearFilters(): void {
    this.selectedTypes.set([]);
    this.excludedTypes.set([]);
    this.selectedRestrictions.set([]);
    this.selectedGroups.set([]);
    this.onlyOwned.set(false);
    this.onlyEnhanced.set(false);
    this.onlyExAbilities.set(false);
    this.onlyTimeLimited.set(false);
    this.setSort(null);
  }

  protected numberInput(target: EventTarget | null, signalToSet: { set(value: number): void }, fallback: number): void {
    const value = parseInt((target as HTMLInputElement).value, 10);
    signalToSet.set(Number.isNaN(value) ? fallback : value);
  }

  // --- A line ---

  protected classes(line: ItemEntry): string {
    const item = line.item;
    const classes = [
      line.ownedNumber ? '' : 'notOwned',
      line.enhanced ? 'enhanced' : '',
      this.user.count(item.id) && item['maxNumber'] && this.user.count(item.id) > item['maxNumber']
        ? 'maxNumberOverflow'
        : '',
      this.tab() === 'farmableStmr' && line.stmrAccess ? 'stmr' : '',
    ];
    return `item ${classes.filter(Boolean).join(' ')}`;
  }

  /** the quantity of a consumable (0 takes it out of the save) */
  protected setConsumable(id: string, count: number): void {
    const owned = this.user.consumables();
    if (count > 0) owned[id] = count;
    else delete owned[id];
    this.user.changed('consumables');
  }

  protected add(line: ItemEntry): void {
    if (this.tab() === 'consumables') return this.setConsumable(line.item.id, line.ownedNumber + 1);
    if (addItem(this.user.items(), line) === 'limit') {
      this.limitLine = line;
      this.limitNumber.set(line.item['maxNumber']!);
      this.limitOpen.set(true);
      return;
    }
    this.user.changed('itemInventory');
  }

  protected addAnyway(): void {
    if (this.limitLine) addItem(this.user.items(), this.limitLine, true);
    this.limitOpen.set(false);
    this.user.changed('itemInventory');
  }

  protected remove(line: ItemEntry): void {
    if (this.tab() === 'consumables') return this.setConsumable(line.item.id, line.ownedNumber - 1);
    removeItem(this.user.items(), line);
    this.user.changed('itemInventory');
  }

  protected cardLevel(line: ItemEntry, change: 1 | -1): void {
    changeCardLevel(this.user.items(), line, change);
    this.user.changed('itemInventory');
  }

  protected openEnhancements(line: ItemEntry): void {
    const pos = startEnhancement(this.user.items(), line);
    // a not enhanced copy became an enhanced one: the dialog shows it, and the list follows
    this.user.changed('itemInventory');
    this.enhancing.set({ item: (line.item['originalItem'] as Item | undefined) ?? line.item, pos });
    this.enhancingOpen.set(true);
  }

  protected toggleEnhancementValue(value: string | number): void {
    const current = this.enhancing();
    if (!current) return;
    const result = toggleEnhancement(this.user.items(), current.item.id, current.pos, value);
    if (result === 'full') {
      this.toast.show(STRINGS.inventory.noMoreThan3, 'warn');
      return;
    }
    if (result === 'copyRemoved') this.setEnhancingOpen(false);
    this.user.changed('itemInventory');
  }

  protected setEnhancingOpen(open: boolean): void {
    this.enhancingOpen.set(open);
    if (open) return;
    const current = this.enhancing();
    this.enhancing.set(null);
    if (current && dropEmptyCopy(this.user.items(), current.item.id, current.pos)) this.user.changed('itemInventory');
  }

  protected clearEnhancementValues(): void {
    const current = this.enhancing();
    if (!current) return;
    clearEnhancements(this.user.items(), current.item.id, current.pos);
    this.user.changed('itemInventory');
  }

  protected stmrUnitName(line: ItemEntry): string {
    return this.units()[line.item['stmrUnit']!]?.name ?? '';
  }

  // --- Tools ---

  protected addAllItems(): void {
    const added = [
      ...addAll(this.user.items(), this.entries().materia, ADD_ALL_MATERIA),
      ...addAll(
        this.user.items(),
        this.entries().equipments.filter((l) => !l.visionCard),
        ADD_ALL_EQUIPMENT,
      ),
    ];
    this.addedWithAddAll = added;
    this.undoAvailable.set(added.length > 0);
    this.addAllOpen.set(false);
    this.user.changed('itemInventory');
    this.toast.show(STRINGS.inventory.copiesAdded(added.length));
  }

  protected undoAddAll(): void {
    for (const line of this.addedWithAddAll) removeItem(this.user.items(), line);
    this.addedWithAddAll = [];
    this.undoAvailable.set(false);
    this.user.changed('itemInventory');
  }

  protected removeAllItems(): void {
    const items = this.user.items();
    for (const id of Object.keys(items)) delete items[id];
    items.enchantments = {};
    items.visionCardsLevels = {};
    this.removeAllOpen.set(false);
    this.user.changed('itemInventory');
    this.toast.show(STRINGS.inventory.inventoryEmptied);
  }

  // --- Exports and imports ---

  protected exportCsv(): void {
    const lines = [...sortEntries(this.entries().equipments), ...sortEntries(this.entries().materia)];
    const csv = exportCsv(lines, this.user.items(), this.units());
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'FFBE_Equip - Equipment.csv');
  }

  protected exportJson(): void {
    const json = exportJson(this.user.items(), this.data(), this.enchantments());
    downloadBlob(new Blob([json], { type: 'application/json;charset=utf-8' }), 'FFBE_Equip - Equipment.json');
  }
}
