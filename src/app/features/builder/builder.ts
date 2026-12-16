import {
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  Injector,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { DataStorage } from '../../../core/builder/data-storage';
import { leaderBoost, type LeaderSkill } from '../../../core/builder/leader-skill';
import type { EsperBoard, EsperInfo } from '../espers/esper-model';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { LinkStore } from '../../shared/services/link-store';
import { buildSearchString, Item } from '../../game/helpers/item';
import { cardsAsItems, VisionCard } from '../../game/helpers/vision-cards';
import type {
  BuildItem,
  CoreEsper,
  GoalVariance,
  ItemEnchantments,
  StatValues,
} from '../../../core/builder/build-types';
import { PageContent } from '../../layout/page-content/page-content';
import { BusyOverlay } from '../../shared/components/busy-overlay/busy-overlay';
import { OFFLINE_BADGE } from '../../shared/components/offline-badge/offline-badge';
import { Inventory } from '../../shared/services/inventory';
import { rarityPictureId } from '../../shared/helpers/unit-picture';
import { ServerContext } from '../../shared/services/server-context';
import { StaticData } from '../../shared/services/static-data';
import { Toast } from '../../shared/services/toast';
import { UserData } from '../../shared/services/user-data';
import { LoadStatus } from '../../shared/components/load-status/load-status';
import { TabItem } from '../../shared/components/tab-bar/tab-bar';
import { Alert } from '../../shared/components/alert/alert';
import { Button } from '../../shared/components/button/button';
import { Panel } from '../../shared/components/panel/panel';
import { Modal } from '../../shared/components/modal/modal';
import { TabPanel } from '../../shared/components/tab-panel/tab-panel';
import { ShareLinkModal } from '../../shared/components/share-link-modal/share-link-modal';
import { TextExportModal } from '../../shared/components/text-export-modal/text-export-modal';
import { ImageExportModal } from './image-export-modal/image-export-modal';
import { ItemPicker } from './item-picker/item-picker';
import { DungeonMonsters, GameEvent, isClashOfWills, linkedMonster } from '../events/events-model';
import { setEnemy } from './shared/enemy';
import { OptimizerRunner, RunCallbacks } from './shared/optimizer-runner';
import { ParamChallenge } from './shared/param-challenge';
import { ChallengePanel } from './challenge-panel/challenge-panel';
import { enemy, readItemOptions } from './shared/build-inputs';
import { BuildHelp } from './build-help/build-help';
import { BuildResult } from './build-result/build-result';
import { BuildSharing } from './shared/build-sharing';
import { BuilderTabs } from './builder-tabs/builder-tabs';
import { LeaderMember, LeaderSkillCard } from './leader-skill/leader-skill';
import { CustomGoalModal } from './custom-goal-modal/custom-goal-modal';
import { EnhancementModal } from './enhancement-modal/enhancement-modal';
import { CustomGoal } from './shared/custom-goal';
import { EnemyPanel } from './enemy-panel/enemy-panel';
import { EquipmentsPanel } from './equipments-panel/equipments-panel';
import { GameData } from './shared/game-data';
import { GoalPanel } from './goal-panel/goal-panel';
import { ItemActions } from './shared/item-actions';
import { RulesPanel } from './rules-panel/rules-panel';
import { SavedTeamsPanel } from './saved-teams/saved-teams';
import { SavedTeams } from './shared/saved-teams';
import { BuilderState, BuilderUnit } from './shared/builder-state';
import { UnitLoader } from './shared/unit-loader';
import type { LinkData } from './shared/state-hash';
import { UnitPanel } from './unit-panel/unit-panel';
import { STRINGS } from '../../strings/en';

/** An Esper with the text the search of the item picker looks into: `esperItem` gives it the fields of every item. */
function searchable(esper: BuildItem, units: Record<string, BuilderUnit>): Item {
  const item = esper as Item;
  item.searchString = buildSearchString(item, units);
  return item;
}

/** An Esper of `defaultBuilderEspers.json`: `global` holds the values of its older Global board. */
type DefaultEsper = CoreEsper & { jpOnly?: boolean; global?: Omit<CoreEsper, 'id' | 'name'> };

type SettingsTab = 'rules' | 'monster' | 'equipments' | 'challenge';

/** One tab of the page: a unit being built. */
interface BuilderTab {
  s: BuilderState;
  loader: UnitLoader;
  items: ItemActions;
  customGoal: CustomGoal;
  sharing: BuildSharing;
  challenge: ParamChallenge;
}

/** Builds the best equipment of a unit for a goal (damage, a stat, a skill...), from the items of the game or the owned ones. */
@Component({
  selector: 'app-builder',
  imports: [
    PageContent,
    BusyOverlay,
    ItemPicker,
    LoadStatus,
    BuilderTabs,
    LeaderSkillCard,
    TabPanel,
    Panel,
    Modal,
    Alert,
    Button,
    ChallengePanel,
    EnhancementModal,
    CustomGoalModal,
    ShareLinkModal,
    TextExportModal,
    ImageExportModal,
    UnitPanel,
    GoalPanel,
    EnemyPanel,
    RulesPanel,
    SavedTeamsPanel,
    EquipmentsPanel,
    BuildResult,
    BuildHelp,
  ],
  templateUrl: './builder.html',
  styleUrl: './builder.css',
  // the names of what Elvlin made for Exvius Offline carry no badge here, as the other labels
  providers: [{ provide: OFFLINE_BADGE, useValue: false }],
})
export class Builder {
  protected readonly t = STRINGS.builder;
  private readonly staticData = inject(StaticData);
  protected readonly inventory = inject(Inventory);
  private readonly serverContext = inject(ServerContext);
  private readonly toast = inject(Toast);
  private readonly linkStore = inject(LinkStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly userData = inject(UserData);
  protected readonly savedTeams = new SavedTeams(this.userData, this.toast);

  // --- Game data ---
  protected readonly game = new GameData();
  protected readonly ready = signal(false);

  private readonly dataStorage = new DataStorage({
    currentBuild: () => this.s.build(),
    ownedUnits: () => (this.inventory.status() === 'loaded' ? this.inventory.units() : null),
    itemEnchantments: () => this.game.enchantments,
    allBuilds: () => ({ builds: this.tabs().map((tab) => tab.s.build()), index: this.active() }),
  });
  protected readonly runner = new OptimizerRunner(this.dataStorage);
  private readonly picker = viewChild(ItemPicker);
  private readonly chooser = viewChild<UnitPanel>('chooser');
  private readonly injector = inject(Injector);

  // --- The tabs: each one is a unit being built, with its own state and helpers ---
  protected readonly tabs = signal<BuilderTab[]>([this.makeTab()]);
  protected readonly active = signal(0);
  protected readonly maxTabs = 10;
  /** The tab of the leader: the first one marked, else the first tab. A team has one leader skill, and it is for all the units. */
  protected readonly leaderIndex = computed(() => {
    const tabs = this.tabs();
    const marked = tabs.findIndex((tab) => tab.s.leader());
    // a tab without a unit cannot lead: the first one with a unit does
    return tabs[marked]?.s.unit()
      ? marked
      : Math.max(
          0,
          tabs.findIndex((tab) => tab.s.unit()),
        );
  });
  private get tab(): BuilderTab {
    return this.tabs()[this.active()];
  }
  protected get s(): BuilderState {
    return this.tab.s;
  }
  protected get loader(): UnitLoader {
    return this.tab.loader;
  }
  protected get items(): ItemActions {
    return this.tab.items;
  }
  protected get customGoal(): CustomGoal {
    return this.tab.customGoal;
  }
  protected get sharing(): BuildSharing {
    return this.tab.sharing;
  }
  protected get challenge(): ParamChallenge {
    return this.tab.challenge;
  }

  /** the heading of the unit card: the Parameter Challenges are a tab of the settings, not a page of their own */

  protected readonly helpOpen = signal(false);
  protected readonly loggedIn = computed(() => this.userData.loggedIn());

  /** The settings of the build, in tabs. */
  protected readonly settingsTab = signal<SettingsTab>('rules');
  protected readonly settingsTabs: TabItem<SettingsTab>[] = [
    { key: 'rules', title: STRINGS.builder.buildRules },
    { key: 'monster', title: STRINGS.builder.monster },
    { key: 'equipments', title: STRINGS.builder.equipments },
    { key: 'challenge', title: STRINGS.builder.parameterChallenges },
  ];

  private iconOf(tab: BuilderTab): string {
    const unit = tab.s.unit();
    return unit ? `img/units/unit_icon_${rarityPictureId(unit.id, unit.max_rarity)}.png` : '';
  }

  protected tabIcons(): string[] {
    return this.tabs().map((tab) => this.iconOf(tab));
  }

  protected tabNames(): string[] {
    return this.tabs().map((tab) => tab.s.unit()?.name ?? STRINGS.builder.newUnit);
  }

  private makeTab(from?: BuilderState): BuilderTab {
    const s = new BuilderState(
      this.serverContext,
      from,
      () => (this.inventory.status() === 'loaded' ? this.inventory.units() : null),
      () => this.runner.running(),
    );
    if (from) s.workerCount.set(from.workerCount());
    if (this.inventory.status() === 'loaded') s.source.set('owned');
    const loader = new UnitLoader(s, this.staticData, this.toast, this.dataStorage);
    const items = new ItemActions(s, this.game, this.dataStorage, this.toast, this.inventory, () => this.picker());
    const customGoal = new CustomGoal(s, this.toast);
    const sharing = new BuildSharing(
      s,
      this.game,
      this.dataStorage,
      this.toast,
      this.linkStore,
      this.router,
      this.route,
      this.inventory,
      loader,
      items,
      customGoal,
    );
    const challenge = new ParamChallenge(
      s,
      loader,
      this.runner,
      this.toast,
      () => this.inventory.units(),
      (callbacks) => this.startRun(callbacks),
    );
    return { s, loader, items, customGoal, sharing, challenge };
  }

  /** The old values chosen: the items change for every tab, then each unit is read again. */
  protected async setLegacy(ids: readonly string[]): Promise<void> {
    const before = this.tab.s.legacy();
    this.tab.s.legacy.set(ids);
    try {
      this.game.setLegacy(await this.tab.loader.legacyValues());
    } catch {
      this.tab.s.legacy.set(before);
      this.toast.show(STRINGS.unitLoader.errorWhileLoadingThe, 'error');
      return;
    }
    this.dataStorage.setData(this.game.data);
    for (const tab of this.tabs()) await tab.loader.reload((item) => this.game.current(item));
  }

  /** The + of the tabs: a new tab with the list of the units open, as the old page did. */
  protected addTabAndChoose(): void {
    if (this.addTab()) afterNextRender(() => this.chooser()?.focusUnit(), { injector: this.injector });
  }

  protected addTab(): BuilderTab | null {
    if (this.tabs().length >= this.maxTabs) return null;
    const tab = this.makeTab(this.tabs()[0].s);
    this.tabs.update((tabs) => [...tabs, tab]);
    this.active.set(this.tabs().length - 1);
    return tab;
  }

  /** The tabs with a unit, the active one first: what the "all units" link and text are made of. */
  protected allSharing(): BuildSharing[] {
    return this.tabs().map((tab) => tab.sharing);
  }

  /** Saves the units of all the tabs over the team being edited (or as a new one with a name). */
  protected saveTeam(name?: string): void {
    const data = this.tab.sharing.linkData(this.allSharing());
    if (name === undefined) void this.savedTeams.save(data);
    else void this.savedTeams.saveAs(name, data);
  }

  /** Replaces the units of the builder with the ones of a saved team; the message offers to put the old ones back. */
  protected async loadTeam(index: number): Promise<void> {
    const hadUnits = this.tabs().length > 1 || !!this.tab.s.unit();
    const [before, current] = [this.tab.sharing.linkData(this.allSharing()), this.savedTeams.current()];
    await this.replaceUnits(this.savedTeams.teams()[index].team);
    this.savedTeams.current.set(index);
    if (!hadUnits) return;
    this.toast.show(STRINGS.savedTeams.teamLoaded, 'success', {
      label: STRINGS.savedTeams.undo,
      run: () => void this.replaceUnits(before).then(() => this.savedTeams.current.set(current)),
    });
  }

  private async replaceUnits(team: LinkData): Promise<void> {
    while (this.tabs().length > 1) this.closeTab(this.tabs().length - 1);
    this.active.set(0);
    await this.tab.sharing.loadData(team, () => this.addTab()?.sharing ?? null);
    this.active.set(0);
  }

  /** Adds the units of a saved team to the ones of the builder. */
  protected async importTeam(index: number): Promise<void> {
    const team = this.savedTeams.teams()[index].team;
    const empty = this.tabs().length === 1 && !this.tab.s.unit();
    if ((empty ? 0 : this.tabs().length) + team.units.length > this.maxTabs) {
      this.toast.show(STRINGS.builder.importingThisTeamWould, 'error');
      return;
    }
    const leader = this.leaderIndex();
    const morale = this.tab.s.morale();
    const legacy = this.tab.s.legacy();
    const target = empty ? this.tab : this.addTab();
    await target?.sharing.loadData(team, () => this.addTab()?.sharing ?? null);
    if (!empty) {
      // the team of the builder keeps its leader, its morale and its old values
      this.setLeader(leader);
      this.tab.s.morale.set(morale);
      if (legacy.join() !== this.tab.s.legacy().join()) await this.setLegacy(legacy);
    }
  }

  /** The leader skill of the team and what it gives to each unit: the card shows it. Null while the leader has no unit. */
  protected readonly leaderCard = computed(() => {
    const tabs = this.tabs();
    const unit = tabs[this.leaderIndex()]?.s.unit();
    if (!unit) return null;
    const morale = tabs[0].s.morale();
    const skill = this.leaderSkillOf(unit);
    const members: LeaderMember[] = tabs.flatMap((tab) => {
      const member = tab.s.unit();
      if (!member) return [];
      return [
        {
          name: member.name,
          icon: this.iconOf(tab),
          boost: leaderBoost(skill, member.categories, morale),
        },
      ];
    });
    return { name: unit.name, skill, morale, members };
  });

  private leaderSkillOf(unit: BuilderUnit | null | undefined): LeaderSkill | undefined {
    return this.game.leaderSkills[unit?.leaderSkill ?? ''];
  }

  /** The units of the team the leader is chosen among. */
  protected readonly team = computed(() =>
    this.tabs().flatMap((tab, index) => {
      const unit = tab.s.unit();
      return unit ? [{ index, name: unit.name }] : [];
    }),
  );

  protected setLeader(index: number): void {
    this.tabs().forEach((tab, i) => tab.s.leader.set(i === index));
  }

  protected closeTab(index: number): void {
    if (this.tabs().length === 1) return;
    this.tabs.update((tabs) => tabs.filter((_, i) => i !== index));
    this.active.update((active) => Math.min(index < active ? active - 1 : active, this.tabs().length - 1));
  }

  constructor() {
    this.start();
    // a link pasted while the page is open (only the # changes): it opens as at start; the empty # the page leaves is skipped
    this.route.fragment.pipe(filter(Boolean), takeUntilDestroyed()).subscribe(() => {
      if (this.ready()) void this.sharing.loadFromFragment(() => this.addTab()?.sharing ?? null);
    });
    // the saved teams are read as soon as the Drive is: the list opens at once and the bar knows how many there are
    effect(() => {
      if (this.inventory.status() === 'loaded') void this.savedTeams.load();
    });
    // the leader skill gives its boost to each unit of the team that has one of its categories
    effect(() => {
      const tabs = this.tabs();
      const skill = this.leaderSkillOf(tabs[this.leaderIndex()]?.s.unit());
      const morale = tabs[0].s.morale();
      for (const tab of tabs) {
        const boost = leaderBoost(skill, tab.s.unit()?.categories, morale);
        const build = tab.s.build();
        if (JSON.stringify(boost) === JSON.stringify(build.leaderBoost)) continue;
        build.leaderBoost = boost;
        untracked(() => tab.s.refresh());
      }
    });
    // the Builder stays alive behind Events and Unit Search (`KeepBuilder`): what is chosen there arrives when it is shown again
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (this.ready()) void this.useChosenUnit().then(() => this.useChosenMonster());
      });
  }

  private async start(): Promise<void> {
    const [data, cards, enchantments, units, leaderSkills, espers, boards, esperInfo] = await Promise.all([
      this.staticData.get<Item[]>('data', true),
      this.staticData.get<Record<string, VisionCard>>('visionCards'),
      this.staticData.get<ItemEnchantments>('itemEnchants'),
      this.staticData.get<Record<string, BuilderUnit>>('unitsWithPassives', true),
      this.staticData.get<Record<string, LeaderSkill>>('leaderSkills'),
      this.staticData.get<DefaultEsper[]>('defaultBuilderEspers'),
      this.staticData.get<Record<string, EsperBoard>>('esperBoards'),
      this.staticData.get<EsperInfo[]>('espers'),
    ]);
    this.game.esperBoards = boards;
    this.game.leaderSkills = leaderSkills;
    this.game.esperSummons = Object.fromEntries(esperInfo.map((esper) => [esper.name, esper.summon ?? []]));
    this.game.data = [...data, ...cardsAsItems(cards)];
    this.game.globalData = this.game.data.filter((item) => !item['server']); // no Japan or Exvius Offline items
    // the search of the item picker looks into this text
    for (const item of this.game.data) item.searchString = buildSearchString(item, units);
    this.game.enchantments = enchantments;
    this.s.units.set(units);
    this.game.espers = espers.map((esper) => searchable(this.game.esperItem(esper), units));
    // the Global version: no Esper that only Japan has, and the older board of the others (`global` holds all its values)
    this.game.globalEspers = espers
      .filter((esper) => !esper.jpOnly)
      .map((esper) =>
        searchable(this.game.esperItem(esper.global ? { id: esper.id, name: esper.name, ...esper.global } : esper), units),
      );
    this.dataStorage.setData(this.game.data);
    this.runner.init(this.s.workerCount(), enchantments);
    if (this.inventory.status() === 'loading') await this.inventory.load();
    if (this.inventory.status() === 'loaded') {
      // logged in: the equipment the user owns, unless a link says otherwise (it comes after)
      this.s.source.set('owned');
      await this.useOwnedEspers();
    }
    this.ready.set(true);
    await this.sharing.loadFromFragment(() => this.addTab()?.sharing ?? null);
    this.active.set(0);
    await this.useChosenUnit();
    await this.useChosenMonster();
  }

  /** A unit chosen in Unit Search arrives in the link: the open tab builds it, or a new tab when that one has a unit. */
  private async useChosenUnit(): Promise<void> {
    const url = this.router.parseUrl(this.router.url);
    const id = url.queryParams['unit'];
    if (!id) return;
    // used once, as the monster of Events
    delete url.queryParams['unit'];
    await this.router.navigateByUrl(url, { replaceUrl: true });
    // the id may say the rarity (`-5`, `-NV`): `choose` reads it
    if (!this.s.units()[String(id).replace(/-(\d|NV)$/, '')]) {
      this.toast.show(STRINGS.builder.unitNotFound, 'warn');
      return;
    }
    const tab = this.tab.s.unit() ? this.addTab() : this.tab;
    if (!tab) {
      this.toast.show(STRINGS.builder.tooManyTabs, 'error');
      return;
    }
    await tab.loader.choose(String(id));
  }

  /** A monster chosen in the Events page arrives in the link: it becomes the enemy of every tab. */
  private async useChosenMonster(): Promise<void> {
    const url = this.router.parseUrl(this.router.url);
    const ref = url.queryParams['enemy'];
    if (!ref) return;
    // used once: a reload, or coming back to this page of the history, must not undo what was changed since
    delete url.queryParams['enemy'];
    await this.router.navigateByUrl(url, { replaceUrl: true });
    let enemy;
    try {
      enemy = linkedMonster(await this.staticData.get<DungeonMonsters>('dungeonMonsters'), String(ref));
    } catch {
      this.toast.show(STRINGS.events.errorWhileLoadingMonsters, 'error');
      return;
    }
    if (!enemy) {
      this.toast.show(STRINGS.builder.enemyNotFound, 'warn');
      return;
    }
    // the wiki does not say which stats can be broken
    setEnemy(this.s, enemy, enemy.buffs ?? {}, enemy.source === 'wiki' || enemy.source === 'wikiResists');
    // the dungeon type follows the boss: Clash of Wills, else a trial (the other events have no morale)
    const events = await this.staticData.get<GameEvent[]>('events').catch(() => null);
    if (events) this.s.morale.set(isClashOfWills(events, Number(String(ref).split('.')[0])));
    this.settingsTab.set('monster');
    const set = `${STRINGS.builder.enemySet} ${enemy.name}`;
    if ([enemy.atk, enemy.def, enemy.mag, enemy.spr].includes(null))
      this.toast.show(`${set}. ${STRINGS.builder.statsNotPublished}`, 'warn');
    else this.toast.show(set, 'success');
  }

  /** With owned Espers saved in the Esper page, those are the ones the builder uses instead of the default ones. */
  private async useOwnedEspers(): Promise<void> {
    try {
      const owned = Object.values(await this.userData.read<Record<string, CoreEsper>>('espers'));
      for (const esper of owned) {
        // old saves kept the ST Reflection Boost without the `all` level
        if (esper.esperStatsBonus && !esper.esperStatsBonus.all) esper.esperStatsBonus = { all: esper.esperStatsBonus as unknown as StatValues };
      }
      const ownedItems = owned.map((esper) => searchable(this.game.esperItem(esper), this.s.units()));
      // set even when empty: a save without Espers means no Esper in an "owned only" build
      this.game.ownedEsperIds = new Set(ownedItems.map((esper) => esper.id));
      if (owned.length) {
        // the owned ones, with the progress of the user, and the default ones he does not have
        const japanOnly = new Set(
          this.game.espers.map((e) => e.id).filter((id) => !this.game.globalEspers.some((e) => e.id === id)),
        );
        this.game.espers = [
          ...ownedItems,
          ...this.game.espers.filter((esper) => !this.game.ownedEsperIds!.has(esper.id)),
        ];
        this.game.globalEspers = [
          ...ownedItems.filter((esper) => !japanOnly.has(esper.id)),
          ...this.game.globalEspers.filter((esper) => !this.game.ownedEsperIds!.has(esper.id)),
        ];
      }
    } catch {
      // the default Espers stay
    }
  }

  protected onBuildClick(): void {
    this.applyWorkers();
    const build = this.s.build();
    // the Stop of the build bar is the one above the dimmed page: it stops a Parameter Challenge too
    if (this.challenge.running()) return void this.challenge.find();
    if (!build.unit) return;
    if (this.runner.running()) {
      this.runner.stop();
      this.s.message.set(STRINGS.builder.calculationStopped);
      return;
    }
    this.s.message.set('');
    this.startRun();
  }

  /** Looks for the best build of the unit of the tab; `callbacks` replace the ones of the page. */
  private startRun(callbacks: Partial<RunCallbacks> = {}): void {
    const build = this.s.build();
    // from now: emptying the build does not take the abilities of its items out of the goal select
    this.runner.running.set(true);
    build.emptyBuild();
    this.s.refresh();
    this.dataStorage.calculateAlreadyUsedItems([build], 0);
    readItemOptions(this.s, this.dataStorage, this.inventory);
    this.dataStorage.useElementConditionedMateria = this.s.useElementConditionedMateria();
    const espers: Record<string, Item> = {};
    for (const esper of this.game.espersFor(this.s.source())) espers[esper.id] = esper;
    try {
      this.runner.run(
        build,
        {
          forceDoubleHand: this.s.forceDoubleHand(),
          forceDualWield: this.s.forceDualWield(),
          tryEquipSources: this.s.tryEquipSources(),
          forceTmrAbility: this.s.forceTmrAbility(),
          espers,
          enemyStats: enemy(this.s),
          monsterAttackFormula: this.s.monsterAttackFormula(),
          goalVariation: this.s.goalVariation() as GoalVariance,
          reduceOvercapStat: this.s.tryReduceOvercap() ? this.s.reduceOvercapStat() : null,
        },
        {
          onBetter: () => this.s.tick.update((n) => n + 1),
          onDone: () => this.s.tick.update((n) => n + 1),
          onNoCombination: () => this.s.message.set(STRINGS.builder.rulesNotCompatible),
          onConditionNotMet: () => this.s.message.set(STRINGS.builder.conditionsImpossible),
          onWeaponsSwitched: () => this.toast.show(STRINGS.builder.weaponsHandsWereSwitched, 'success'),
          ...callbacks,
        },
        this.s.excluded(),
      );
    } catch (error) {
      this.runner.running.set(false);
      this.s.message.set(STRINGS.builder.optimizeError((error as Error).message));
    }
  }

  protected setWorkers(value: string): void {
    const count = parseInt(value, 10);
    const number = !count || count < 1 || count > 16 ? 2 : count;
    this.s.workerCount.set(number);
    // creating the workers sends them all the items: wait until the user stops clicking the arrows
    clearTimeout(this.workersTimer);
    this.workersTimer = setTimeout(() => this.applyWorkers(), 500);
  }

  private workersTimer: ReturnType<typeof setTimeout> | undefined;

  /** Creates the workers now if a change of their number is waiting. */
  private applyWorkers(): void {
    if (this.workersTimer === undefined) return;
    clearTimeout(this.workersTimer);
    this.workersTimer = undefined;
    this.runner.init(this.s.workerCount(), this.game.enchantments);
  }
}
