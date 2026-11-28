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
import { NgTemplateOutlet } from '@angular/common';
import { ShareLinkState } from '../../shared/state/share-link-state';
import { ActivatedRoute } from '@angular/router';
import { PageContent } from '../../layout/page-content/page-content';
import { SiteFooter } from '../../layout/site-footer/site-footer';
import { downloadBlob } from '../../shared/helpers/export';
import { Inventory, OwnedUnits } from '../../shared/services/inventory';
import { collectionCsv, collectionText, LinkedUnit, sharedCollection } from './unit-export';
import { LinkStore } from '../../shared/services/link-store';
import { PageChrome } from '../../shared/services/page-chrome';
import { ServerContext } from '../../shared/services/server-context';
import { highlightText } from '../../shared/helpers/highlight';
import { searchTokens } from '../../game/helpers/item';
import type { ReleasedUnit } from '../../game/models/unit.model';
import { showMoreOnScroll } from '../../shared/helpers/infinite-scroll';
import { SearchBox } from '../../shared/components/search-box/search-box';
import { StaticData } from '../../shared/services/static-data';
import { Toast } from '../../shared/services/toast';
import { ClearFilters } from '../../shared/components/clear-filters/clear-filters';
import { Icon } from '../../shared/components/icon/icon';
import { Button } from '../../shared/components/button/button';
import { ChoiceGroup } from '../../shared/components/choice-group/choice-group';
import { releaseDate } from '../../game/helpers/release-date';
import { RarityFilter } from '../../shared/components/rarity-filter/rarity-filter';
import { RarityStars } from '../../shared/components/rarity-stars/rarity-stars';
import { copyToClipboard } from '../../shared/helpers/clipboard';
import { DropdownMenu, MenuItem } from '../../shared/components/dropdown-menu/dropdown-menu';
import { LoadStatus } from '../../shared/components/load-status/load-status';
import { ActionLink } from '../../shared/components/action-link/action-link';
import { CollectionLayout } from '../../shared/components/collection-layout/collection-layout';
import { TabItem } from '../../shared/components/tab-bar/tab-bar';
import { TabPanel } from '../../shared/components/tab-panel/tab-panel';
import { ShareLinkModal } from '../../shared/components/share-link-modal/share-link-modal';
import { TextExportModal } from '../../shared/components/text-export-modal/text-export-modal';
import { Card, UnitCard } from './unit-card/unit-card';
import { UnitCollectionStats } from './unit-collection-stats/unit-collection-stats';
import { UnitAwakenModal } from './unit-awaken-modal/unit-awaken-modal';
import { UnitEditModal } from './unit-edit-modal/unit-edit-modal';
import { UnitStmrModal } from './unit-stmr-modal/unit-stmr-modal';
import {
  addOne,
  awaken,
  collectionStats,
  farmedStmrSources,
  filterByName,
  filterByTrustName,
  GameUnit,
  RarityCopies,
  exCounts,
  raiseEx,
  canAwaken,
  limitTrust,
  removeOne,
  sortAlphabetically,
  sortByTrustName,
  StmrSource,
  TrustItem,
  useStmrSource,
} from './unit-model';
import { buildCard, firstCards, Group, HistoryEntry, historyGroups, letterGroups, rarityGroups } from './unit-cards';
import { letterChoicesOf, UnitFilters } from './unit-filters';
import { STRINGS } from '../../strings/en';

/** The cards drawn at first, and each time the end of the list comes into view: the whole collection is a lot of cards. */
const PAGE_SIZE = 60;

type Tab = 'rarity' | 'alphabetical' | 'tmr' | 'history';

/** The collection of units: which ones the user owns, with the TMR / STMR still to farm, plus statistics and exports. */
@Component({
  selector: 'app-units',
  imports: [
    NgTemplateOutlet,
    PageContent,
    SiteFooter,
    DropdownMenu,
    LoadStatus,
    ActionLink,
    CollectionLayout,
    TabPanel,
    ChoiceGroup,
    RarityFilter,
    RarityStars,
    SearchBox,
    Button,
    ClearFilters,
    ShareLinkModal,
    TextExportModal,
    UnitEditModal,
    UnitCard,
    UnitCollectionStats,
    UnitStmrModal,
    UnitAwakenModal,
    Icon,
  ],
  templateUrl: './units.html',
  styleUrl: './units.css',
})
export class Units {
  protected readonly t = STRINGS.units;

  private readonly route = inject(ActivatedRoute);
  private readonly staticData = inject(StaticData);
  private readonly inventory = inject(Inventory);
  private readonly serverContext = inject(ServerContext);
  private readonly linkStore = inject(LinkStore);
  private readonly toast = inject(Toast);
  private readonly chrome = inject(PageChrome);

  // --- Game data ---
  protected readonly allUnits = signal<Record<string, GameUnit>>({});
  private readonly released = signal<GameUnit[]>([]);
  private readonly items = signal<TrustItem[]>([]);
  private readonly history = signal<HistoryEntry[]>([]);
  private readonly gameDataReady = signal(false);
  protected readonly filters = new UnitFilters(this.released);

  // --- The collection shown: the user's, or the one of a shared link ---
  protected readonly readOnly = signal(false);
  private readonly linked = signal<Record<string, LinkedUnit>>({});
  private readonly linkLoaded = signal(false);

  protected readonly tab = signal<Tab>('rarity');
  protected readonly search = signal('');
  protected readonly sidebarCollapsed = signal(window.innerWidth < 990);
  protected readonly exportItems: MenuItem[] = [
    { label: STRINGS.units.exportAsCsv, run: () => this.exportCsv() },
    { label: STRINGS.units.exportAsSimpleText, run: () => this.exportText() },
    { label: STRINGS.units.getPublicUnitCollection, run: () => this.shareCollection() },
  ];
  protected readonly tabs: TabItem<Tab>[] = [
    { key: 'rarity', title: STRINGS.units.showUnitsByRarity, icon: 'units_stars' },
    { key: 'alphabetical', title: STRINGS.units.showUnitsInAlphabetical, icon: 'units' },
    { key: 'tmr', title: STRINGS.units.showUnitsByTrust, icon: 'units_tmr' },
    { key: 'history', title: STRINGS.units.showUnitsByEvents, icon: 'history' },
  ];
  private readonly searchBox = viewChild(SearchBox);
  private readonly results = viewChild<ElementRef<HTMLElement>>('results');

  protected readonly server = this.serverContext.server;
  protected readonly status = this.inventory.status;
  protected readonly ready = computed(
    () => this.gameDataReady() && (this.readOnly() ? this.linkLoaded() : this.status() !== 'loading'),
  );
  protected readonly loginNeeded = computed(() => !this.readOnly() && this.status() === 'notLoaded');
  protected readonly showCollection = computed(() => this.ready() && !this.loginNeeded());

  private readonly owned = computed<OwnedUnits>(() => (this.readOnly() ? this.linked() : this.inventory.units()));

  /** The TMR and STMR item of each unit. */
  private readonly trust = computed(() => {
    const tmr: Record<string, TrustItem> = {};
    const stmr: Record<string, TrustItem> = {};
    for (const item of this.items()) {
      if (item.tmrUnit) tmr[item.tmrUnit] = item;
      if (item.stmrUnit && !stmr[item.stmrUnit]) stmr[item.stmrUnit] = item;
    }
    return { tmr, stmr };
  });

  /** TMRs and STMRs of each unit that were farmed (the number of that item in the inventory). */
  private readonly farmed = computed(() => {
    const tmr: Record<string, number> = {};
    const stmr: Record<string, number> = {};
    if (this.readOnly()) {
      for (const [id, unit] of Object.entries(this.linked())) {
        tmr[id] = unit.farmed ?? 0;
        stmr[id] = unit.farmedStmr ?? 0;
      }
    } else {
      this.inventory.items();
      for (const [unit, item] of Object.entries(this.trust().tmr)) tmr[unit] = this.inventory.count(item.id);
      for (const [unit, item] of Object.entries(this.trust().stmr)) stmr[unit] = this.inventory.count(item.id);
    }
    return { tmr, stmr };
  });

  protected readonly stats = computed(() => collectionStats(this.released(), this.owned()));
  protected readonly statRows = [
    { key: 'NVA', crystal: 'crystal-NVA', title: STRINGS.units.nvaUnits },
    { key: 'NV', crystal: 'crystal-NV', title: STRINGS.units.nvUnits },
    { key: '7', crystal: 'crystal-sevenStarCrystal', title: STRINGS.units.unitsAwakenedTo7 },
    { key: '5', crystal: 'crystal-rainbowCrystal', title: STRINGS.units.unitsWithBase5 },
    { key: '4', crystal: 'crystal-goldCrystal', title: STRINGS.units.unitsWithBase4 },
    { key: '3', crystal: 'crystal-blueCrystal', title: STRINGS.units.unitsWithBase3 },
  ] as const;
  protected readonly statGroups = [
    { key: 'all', title: STRINGS.units.allUnits },
    { key: 'notLimited', title: STRINGS.units.notLimitedUnits, short: STRINGS.units.notLimitedShort },
    { key: 'timeLimited', title: STRINGS.units.timeLimitedUnits, short: STRINGS.units.timeLimitedShort },
  ] as const;

  protected readonly placeholder = computed(() => (this.tab() === 'tmr' ? 'Enter TMR name' : 'Enter unit name'));

  /** The units of the tab, after the search and the filters. */
  private readonly visible = computed(() => {
    const owned = this.owned();
    const tab = this.tab();
    let units: GameUnit[] = this.released();
    const search = this.search().trim();
    if (tab === 'tmr') units = filterByTrustName(units, this.trust().tmr, search);
    else if (search) units = filterByName(units, search);
    if (tab === 'alphabetical' || tab === 'tmr') {
      units = units.filter((unit) => this.filters.passesLetter(this.sortName(unit, tab === 'tmr')));
    }
    return units.filter((unit) => this.filters.passes(unit, owned[unit.id]));
  });

  protected readonly groups = computed<Group[]>(() => {
    const tab = this.tab();
    const visible = this.visible();
    if (tab === 'history') return historyGroups(this.history(), new Set(visible.map((unit) => unit.id)), this.cards());
    if (tab === 'rarity') return rarityGroups(visible, (unit) => this.cards().get(unit.id)!);
    const byTrustName = tab === 'tmr';
    const sorted = byTrustName ? sortByTrustName(visible, this.trust().tmr) : sortAlphabetically(visible);
    const cards = byTrustName ? this.trustCards : this.cards;
    return letterGroups(
      sorted,
      (unit) => this.sortName(unit, byTrustName),
      (unit) => cards().get(unit.id)!,
    );
  });

  protected readonly shown = computed(() => this.groups().reduce((sum, group) => sum + group.cards.length, 0));

  /** The cards drawn so far: it starts again from the first page when the search or a filter changes (not when a unit is edited). */
  private readonly limit = linkedSignal<unknown, number>({
    source: () => [this.tab(), this.search(), ...this.filters.state()],
    computation: () => PAGE_SIZE,
  });
  private readonly end = viewChild<ElementRef<HTMLElement>>('end');

  protected readonly visibleGroups = computed(() => firstCards(this.groups(), this.limit()));

  // --- Dialogs ---
  protected readonly editModal = viewChild.required(UnitEditModal);
  protected readonly stmrOpen = signal(false);
  protected readonly stmrUnit = signal<GameUnit | null>(null);
  protected readonly stmrSources = computed(() => {
    const unit = this.stmrUnit();
    return unit && this.owned()[unit.id] ? farmedStmrSources(this.owned()[unit.id]) : [];
  });
  protected readonly awakenOpen = signal(false);
  protected readonly awakenUnit = signal<GameUnit | null>(null);
  protected readonly textOpen = signal(false);
  protected readonly textExport = signal('');
  protected readonly share = new ShareLinkState();

  constructor() {
    showMoreOnScroll(this.end, this.limit, () => this.shown(), PAGE_SIZE, '600px');
    afterRenderEffect(() => {
      this.visibleGroups();
      const results = this.results()?.nativeElement;
      if (results) highlightText(results, searchTokens(this.search().trim()));
    });
    this.start();
  }

  @HostListener('window:keyup.escape')
  protected clearSearch(): void {
    this.search.set('');
    this.searchBox()?.clear();
  }

  private async start(): Promise<void> {
    const fragment = this.route.snapshot.fragment ?? '';
    const linkId = this.linkStore.isLinkId(fragment) ? fragment : null;
    this.readOnly.set(!!linkId);
    this.chrome.headerHidden.set(!!linkId);
    try {
      const [units, released, items] = await Promise.all([
        this.staticData.get<Record<string, GameUnit>>('units', true),
        this.staticData.get<Record<string, ReleasedUnit>>('releasedUnits'),
        this.staticData.get<TrustItem[]>('data', true),
      ]);
      // a [JP] version of a unit (`variantOf`) is not another unit to own: it only shows in the builder and the search
      const list = Object.values(units).filter((unit) => !unit.braveShifted && !unit.variantOf);
      this.allUnits.set(units);
      this.released.set(
        list.filter((unit) => released[unit.id]).map((unit) => ({ ...unit, summon_type: released[unit.id].type })),
      );
      this.items.set(items);
      this.gameDataReady.set(true);
      this.staticData
        .get<HistoryEntry[]>('lastItemReleases')
        .then((history) => this.history.set(history.map((entry) => ({ ...entry, date: releaseDate(entry.date) }))));
    } catch {
      this.toast.show(STRINGS.units.errorWhileLoadingThe, 'error');
      return;
    }
    if (linkId) {
      try {
        this.linked.set(await this.linkStore.load<Record<string, LinkedUnit>>(linkId));
      } catch {
        this.toast.show(STRINGS.units.errorNoDataFound, 'error');
      }
      this.linkLoaded.set(true);
    }
  }

  // --- Display ---

  /**
   * The card of every unit, built once and again only when the collection changes: a filter or a search then only adds or
   * removes cards, the others are the same objects and are not drawn again.
   */
  private readonly cards = computed(() => {
    const cards = new Map<string, Card>();
    const { tmr, stmr } = this.trust();
    const farmed = this.farmed();
    const owned = this.owned();
    const readOnly = this.readOnly();
    for (const unit of this.released()) {
      const { id, fragmentId } = unit;
      const card = buildCard(unit, {
        owned: owned[id],
        readOnly,
        tmr: tmr[id],
        stmr: stmr[id],
        farmedTmr: farmed.tmr[id] ?? 0,
        farmedStmr: farmed.stmr[id] ?? 0,
        fragments: fragmentId ? (this.inventory.consumables()[fragmentId] ?? 0) : 0,
      });
      cards.set(id, card);
    }
    return cards;
  });

  /** The same cards for the Trust tab: named after their TMR. */
  private readonly trustCards = computed(() => {
    const cards = new Map<string, Card>();
    for (const [id, card] of this.cards()) {
      const tmr = this.trust().tmr[id];
      if (tmr) cards.set(id, { ...card, name: tmr.name });
    }
    return cards;
  });

  private sortName(unit: GameUnit, byTrustName: boolean): string {
    return byTrustName ? this.trust().tmr[unit.id].name : unit.name;
  }

  /** The letters to choose from on the tabs that sort by name: the ones some unit (or TMR) starts with. */
  protected readonly letterChoices = computed(() => {
    const byTrustName = this.tab() === 'tmr';
    const units = this.released().filter((unit) => !byTrustName || this.trust().tmr[unit.id]);
    return letterChoicesOf(units.map((unit) => this.sortName(unit, byTrustName)));
  });

  protected showTab(tab: Tab): void {
    this.filters.selectedLetters.set([]); // the letters belong to the tab (unit names or TMR names)
    this.tab.set(tab);
  }

  // --- Changes of the collection ---

  protected changed(): void {
    this.inventory.changed('itemInventory', 'units', 'consumables');
  }

  /** One more copy: where the pill of `copy` says, or one of the lowest rarity (the "+" button). */
  protected add(unit: GameUnit, copy?: RarityCopies): void {
    if (this.readOnly()) return;
    const { tmr, stmr } = this.farmed();
    addOne(this.inventory.units(), unit, tmr, stmr, copy?.ex, copy?.ex === undefined ? copy?.rarity : undefined);
    this.changed();
  }

  protected remove(unit: GameUnit, copy?: RarityCopies): void {
    if (this.readOnly()) return;
    const farmed = this.farmed();
    const rarity = copy?.ex === undefined ? copy?.rarity : undefined;
    removeOne(this.inventory.units(), unit, farmed.tmr, farmed.stmr, copy?.ex, rarity);
    const { tmr, stmr } = this.trust();
    limitTrust(this.inventory.items(), unit, this.inventory.units()[unit.id], tmr[unit.id], stmr[unit.id]);
    this.changed();
  }

  protected raiseEx(unit: GameUnit): void {
    const mine = this.inventory.units()[unit.id];
    if (this.readOnly() || !mine || !(mine.nv && exCounts(mine)[3] < mine.nv)) return;
    raiseEx(mine);
    this.changed();
  }

  protected farmedTmr(unit: GameUnit): void {
    const item = this.trust().tmr[unit.id];
    const items = this.inventory.items();
    items[item.id] = this.inventory.count(item.id) + 1;
    this.inventory.units()[unit.id].farmable -= 1;
    this.changed();
  }

  protected askFarmedStmr(unit: GameUnit): void {
    this.stmrUnit.set(unit);
    this.stmrOpen.set(true);
  }

  protected farmedStmr(source: StmrSource): void {
    const unit = this.stmrUnit()!;
    const item = this.trust().stmr[unit.id];
    useStmrSource(this.inventory.units()[unit.id], source);
    this.inventory.items()[item.id] = this.inventory.count(item.id) + 1;
    this.stmrOpen.set(false);
    this.changed();
  }

  protected askAwaken(unit: GameUnit): void {
    const mine = this.inventory.units()[unit.id];
    if (this.readOnly() || !mine || !canAwaken(unit, mine)) return;
    if (mine.number === 1) {
      awaken(mine, unit, 1);
      this.changed();
    } else {
      this.awakenUnit.set(unit);
      this.awakenOpen.set(true);
    }
  }

  protected awakenWith(copies: 1 | 2): void {
    awaken(this.inventory.units()[this.awakenUnit()!.id], this.awakenUnit()!, copies);
    this.awakenOpen.set(false);
    this.changed();
  }

  // --- Exports ---

  protected exportCsv(): void {
    const csv = collectionCsv(Object.values(this.allUnits()), this.owned(), this.farmed());
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'FFBE_Equip - Unit collection.csv');
  }

  protected exportText(): void {
    this.textExport.set(collectionText(this.released(), this.owned()));
    this.textOpen.set(true);
  }

  protected copyText(): void {
    void copyToClipboard(this.textExport()).then((ok) => ok && this.toast.show(STRINGS.units.copiedToTheClipboard));
  }

  /** The link is a snapshot of the collection at the moment of the click (it is not updated afterwards). */
  protected async shareCollection(): Promise<void> {
    const snapshot = sharedCollection(this.released(), this.owned(), this.farmed());
    try {
      const id = await this.linkStore.save(snapshot);
      const url = new URL('units', document.baseURI);
      url.search = `?server=${this.server()}&o`;
      this.share.show(`${url.href}#${id}`);
    } catch {
      this.toast.show(STRINGS.units.errorWhileCreatingThe, 'error');
    }
  }
}
