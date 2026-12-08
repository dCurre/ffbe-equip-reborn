import { Component, computed, inject, signal } from '@angular/core';
import { itemEnhancementBySkillId } from '../../../core/constants/item-enhancement-skills';
import { PageColumn } from '../../layout/page-column/page-column';
import { PageContent } from '../../layout/page-content/page-content';
import { Item } from '../../game/helpers/item';
import { VisionCard } from '../../game/helpers/vision-cards';
import type { ReleasedUnit } from '../../game/models/unit.model';
import { Alert } from '../../shared/components/alert/alert';
import { BusyOverlay } from '../../shared/components/busy-overlay/busy-overlay';
import { Button } from '../../shared/components/button/button';
import { FileDrop } from '../../shared/components/file-drop/file-drop';
import { Icon } from '../../shared/components/icon/icon';
import { ProgressBar } from '../../shared/components/progress-bar/progress-bar';
import { Panel } from '../../shared/components/panel/panel';
import { showSaveError } from '../../shared/helpers/drive-errors';
import { Inventory, totalCopies } from '../../shared/services/inventory';
import { ServerContext } from '../../shared/services/server-context';
import { StaticData } from '../../shared/services/static-data';
import { Toast } from '../../shared/services/toast';
import { UserData } from '../../shared/services/user-data';
import { EsperBoard, EsperInfo } from '../espers/esper-model';
import { ImportedEsper, importEspers, knownEspers } from '../espers/esper-import';
import { Enchantments, ImportedItem, importInventory } from '../inventory/inventory-model';
import { GameEvent } from '../events/events-model';
import { consumablesFromFile, ImportedUnit, importUnits } from '../units/unit-import';
import { GameUnit, TrustItem } from '../units/unit-model';
import { detectImportKind, ImportKind } from './import-kind';
import {
  challengesFromSave,
  clearedFromSave,
  colosseumFromSave,
  consumablesFromSaveFile,
  espersFromSave,
  GameSave,
  GameIds,
  itemsFromSave,
  scoresFromSave,
  saveSource,
  toSiteIds,
  unitsFromSave,
} from './save-import';
import { STRINGS } from '../../strings/en';

interface KindInfo {
  heading: string;
  text: string;
  /** what the user is told before the file replaces the data */
  warning: string;
}

interface RecapLine {
  label: string;
  found: number;
  /** what the site does not know (yet), one text each: left out of the import, unless `ignoredText` says otherwise */
  ignored: string[];
  /** replaces the text of the count, for what is kept anyway */
  ignoredText?: string;
  /** where of the file it comes from (a full save only) */
  source?: string;
}

const KINDS: Record<ImportKind, KindInfo> = {
  units: {
    heading: STRINGS.dataImport.unitCollection,
    text: STRINGS.dataImport.theUnitsYouOwn,
    warning: STRINGS.dataImport.overrideUnits,
  },
  consumables: {
    heading: STRINGS.dataImport.consumables,
    text: STRINGS.dataImport.theConsumablesYouOwn,
    warning: STRINGS.dataImport.overrideConsumables,
  },
  inventory: {
    heading: STRINGS.dataImport.inventory,
    text: STRINGS.dataImport.theEquipmentMateriaAnd,
    warning: STRINGS.dataImport.overrideInventory,
  },
  save: {
    heading: STRINGS.dataImport.fullSave,
    text: STRINGS.dataImport.saveOfFfbeOffline,
    warning: STRINGS.dataImport.overrideEverything,
  },
  espers: {
    heading: STRINGS.dataImport.espers,
    text: STRINGS.dataImport.theEspersYouOwn,
    warning: STRINGS.dataImport.overrideEspers,
  },
};

/** Imports the data exported from the game (the files of the instructions) in the account of the user. */
@Component({
  selector: 'app-data-import',
  imports: [PageContent, PageColumn, Panel, Button, Alert, FileDrop, BusyOverlay, Icon, ProgressBar],
  templateUrl: './data-import.html',
  styleUrl: './data-import.css',
})
export class DataImport {
  protected readonly t = STRINGS.dataImport;
  private readonly staticData = inject(StaticData);
  private readonly toast = inject(Toast);
  private readonly userData = inject(UserData);
  private readonly inventory = inject(Inventory);
  private readonly serverContext = inject(ServerContext);

  protected readonly offlineUrl = 'https://github.com/Elvlin/exvius-offline';
  protected readonly kindNames = STRINGS.dataImport.kindNames;
  /** what the file would import: how many of each section the site knows, and how many it ignores */
  protected readonly recap = signal<RecapLine[]>([]);
  /** while the import writes the account: how far it is, and what it is saving */
  /** the import is finished: the recap stays on screen with a confirmation until the user closes it */
  protected readonly done = signal(false);
  protected readonly progress = signal<{ percent: number; text: string } | null>(null);
  /** what the chosen file holds, once it is known */
  protected readonly kind = signal<ImportKind | null>(null);
  /** the project that wrote the full save chosen */
  protected readonly saveSource = signal('');
  protected readonly busy = signal(false);
  protected readonly loggedIn = computed(() => this.userData.loggedIn());
  /** the account is read: what is imported replaces what the user has */
  protected readonly canImport = computed(() => this.loggedIn() && this.inventory.status() === 'loaded');
  /** the description of the kind of file chosen */
  protected readonly found = computed(() => (this.kind() ? KINDS[this.kind()!] : null));

  // the game data each import needs, read when it is first used
  private units: Record<string, GameUnit> | null = null;
  private released: GameUnit[] = [];
  private items: TrustItem[] = [];
  private cardList: VisionCard[] = [];
  private enchantments: Enchantments = {};
  private espers: EsperInfo[] = [];
  private boards: Record<string, EsperBoard> = {};
  private gameIds: GameIds | null = null;
  /** the ids of the stages the Events page lists */
  private knownStages: Set<number> | null = null;

  // what the chosen file would import
  private pendingUnits: ReturnType<typeof importUnits>['owned'] | null = null;
  private pendingConsumables: Record<string, number> | null = null;
  private pendingInventory: ReturnType<typeof importInventory>['inventory'] | null = null;
  private pendingEspers: ImportedEsper[] | null = null;
  private pendingCleared: number[] | null = null;
  private pendingChallenges: Record<string, number[]> | null = null;
  private pendingScores: Record<string, number> | null = null;

  private async loadGameData(kind: ImportKind): Promise<void> {
    if ((kind === 'units' || kind === 'save') && !this.units) {
      const [units, released, items] = await Promise.all([
        this.staticData.get<Record<string, GameUnit>>('units', true),
        this.staticData.get<Record<string, ReleasedUnit>>('releasedUnits'),
        this.staticData.get<TrustItem[]>('data', true),
      ]);
      this.released = Object.values(units)
        .filter((unit) => !unit.braveShifted && released[unit.id])
        .map((unit) => ({ ...unit, summon_type: released[unit.id].type }));
      this.units = units;
      this.items = items;
    }
    if ((kind === 'inventory' || kind === 'save') && !this.cardList.length) {
      const [data, cards, enchantments] = await Promise.all([
        this.staticData.get<Item[]>('data', true),
        this.staticData.get<Record<string, VisionCard>>('visionCards'),
        this.staticData.get<Enchantments>('itemEnchants'),
      ]);
      this.items = data as unknown as TrustItem[];
      this.cardList = Object.values(cards);
      this.enchantments = enchantments;
    }
    if ((kind === 'espers' || kind === 'save') && !this.espers.length) {
      [this.espers, this.boards] = await Promise.all([
        this.staticData.get<EsperInfo[]>('espers'),
        this.staticData.get<Record<string, EsperBoard>>('esperBoards'),
      ]);
    }
    if (kind === 'save' && !this.gameIds) {
      const [gameIds, events, story] = await Promise.all([
        this.staticData.get<GameIds>('gameIds'),
        this.staticData.get<GameEvent[]>('events'),
        this.staticData.get<GameEvent[]>('storyChapters'),
      ]);
      this.knownStages = new Set(
        [...events, ...story].flatMap((e) => (e.dungeons ?? []).flatMap((d) => d.missions.map((m) => m.id))),
      );
      this.gameIds = gameIds;
    }
  }

  /** The items the site does not know (new or custom) are ignored: a later save imports them once they are known. */
  private readInventory(file: ImportedItem[], unknown: string[] = []): RecapLine {
    const { inventory, messages } = importInventory(
      file,
      this.items as unknown as Item[],
      this.cardList,
      this.enchantments,
      itemEnhancementBySkillId as unknown as Record<string, string>,
      this.serverContext.server(),
    );
    this.pendingInventory = inventory;
    const found = file.length - messages.length;
    return {
      label: STRINGS.dataImport.inventory,
      found,
      ignored: [...unknown.map(STRINGS.inventory.unknownItem), ...messages],
    };
  }

  /** Forgets the file: nothing is imported. */
  protected cancel(): void {
    this.kind.set(null);
    this.saveSource.set('');
    this.pendingUnits = this.pendingConsumables = this.pendingInventory = this.pendingEspers = null;
    this.pendingCleared = null;
    this.pendingChallenges = null;
    this.pendingScores = null;
    this.recap.set([]);
    this.done.set(false);
  }

  /** The file chosen: its content says what it is, and the summary tells what it would import. */
  protected async loadFile(data: unknown): Promise<void> {
    this.cancel();
    const kind = detectImportKind(data);
    if (kind === 'empty') return this.toast.show(STRINGS.dataImport.theFileIsEmpty, 'error');
    if (!kind) {
      return this.toast.show(STRINGS.dataImport.thisFileIsNot, 'error');
    }
    this.busy.set(true);
    try {
      await this.loadGameData(kind);
    } catch {
      this.toast.show(STRINGS.dataImport.errorWhileLoadingThe, 'error');
      return;
    } finally {
      this.busy.set(false);
    }
    const recap: RecapLine[] = [];
    switch (kind) {
      case 'units':
        recap.push(this.readUnits(data as never));
        // the unit file says nothing of the favourites: the ones of the site stay
        for (const [id, unit] of Object.entries(this.pendingUnits ?? {})) {
          if (this.inventory.units()[id]?.favourite) unit.favourite = true;
        }
        break;
      case 'save': {
        const save = data as GameSave;
        this.saveSource.set(saveSource(save));
        const roster = toSiteIds(unitsFromSave(save), this.gameIds!.units);
        recap.push({ ...this.readUnits(roster.known, roster.unknown), source: 'roster' });
        // a save replaces everything: what it does not have is erased from the site
        this.pendingEspers = espersFromSave(save);
        recap.push({ ...this.espersLine(this.pendingEspers), source: 'beasts' });
        const items = toSiteIds(itemsFromSave(save), this.gameIds!.items);
        recap.push({ ...this.readInventory(items.known, items.unknown), source: 'inventory, vision_cards' });
        const consumables = consumablesFromSaveFile(save);
        this.pendingConsumables = consumablesFromFile(consumables);
        recap.push({
          label: STRINGS.dataImport.consumables,
          found: consumables.length,
          ignored: [],
          source: 'inventory',
        });
        this.pendingCleared = clearedFromSave(save);
        const unknownStages = this.pendingCleared.filter((id) => !this.knownStages!.has(id));
        // the Colosseum rounds are stages of the Colosseum tab of the Events page
        this.pendingCleared.push(...colosseumFromSave(save));
        recap.push({
          label: STRINGS.dataImport.completedStages,
          found: this.pendingCleared.length,
          ignored: unknownStages.map(STRINGS.dataImport.unknownStage),
          ignoredText: STRINGS.dataImport.notOnEventsKept,
          source: 'progress',
        });
        this.pendingChallenges = challengesFromSave(save);
        const objectives = Object.entries(this.pendingChallenges);
        const unknownObjectives = objectives.filter(([stage]) => !this.knownStages!.has(Number(stage)));
        recap.push({
          label: STRINGS.dataImport.completedMissions,
          found: objectives.reduce((sum, [, done]) => sum + done.length, 0),
          ignored: unknownObjectives.map(([stage]) => STRINGS.dataImport.unknownStage(Number(stage))),
          ignoredText: STRINGS.dataImport.notOnEventsKept,
          source: 'progress',
        });
        this.pendingScores = scoresFromSave(save);
        break;
      }
      case 'consumables':
        this.pendingConsumables = consumablesFromFile(data as never);
        recap.push({
          label: STRINGS.dataImport.consumables,
          found: Object.keys(this.pendingConsumables).length,
          ignored: [],
        });
        break;
      case 'inventory':
        recap.push(this.readInventory(data as ImportedItem[]));
        break;
      case 'espers':
        this.pendingEspers = data as ImportedEsper[];
        recap.push(this.espersLine(this.pendingEspers));
        break;
    }
    this.recap.set(recap);
    this.kind.set(kind);
  }

  /** The units of the file as the collection of the site; what the site does not know is counted, not imported. */
  private readUnits(file: ImportedUnit[], unknown: string[] = []): RecapLine {
    const { owned, messages } = importUnits(file, {
      server: this.serverContext.server(),
      releasedUnits: this.released,
      units: this.units ?? {},
      items: this.items,
    });
    this.pendingUnits = owned;
    const found = Object.values(owned).reduce((sum, u) => sum + totalCopies(u), 0);
    return {
      label: STRINGS.dataImport.units,
      found,
      ignored: [...unknown.map(STRINGS.units.unknownUnit), ...messages],
    };
  }

  private espersLine(file: ImportedEsper[]): RecapLine {
    const found = knownEspers(file).length;
    const known = new Set(knownEspers(file));
    const ignored = file.filter((e) => !known.has(e)).map((e) => STRINGS.dataImport.unknownEsper(e.id));
    return { label: STRINGS.dataImport.espers, found, ignored };
  }

  /** What the chosen file writes in the account, one step each (the text is shown while it works). */
  private importSteps(): { text: string; work: () => Promise<unknown> }[] {
    const kind = this.kind();
    const { pendingUnits, pendingConsumables, pendingInventory, pendingEspers } = this;
    const all = kind === 'save';
    const steps: { text: string; work: () => Promise<unknown> }[] = [];
    if ((all || kind === 'units') && pendingUnits) {
      steps.push({
        text: STRINGS.dataImport.savingYourUnitCollection,
        work: () => this.inventory.replace('units', pendingUnits),
      });
    }
    if ((all || kind === 'consumables') && pendingConsumables) {
      steps.push({
        text: STRINGS.dataImport.savingYourConsumables,
        work: () => this.inventory.replace('consumables', pendingConsumables),
      });
    }
    if ((all || kind === 'inventory') && pendingInventory) {
      steps.push({ text: STRINGS.dataImport.savingYourInventory, work: () => this.replaceItems(pendingInventory) });
    }
    if ((all || kind === 'espers') && pendingEspers && (all || knownEspers(pendingEspers).length > 0)) {
      steps.push({
        text: STRINGS.dataImport.savingYourEspers,
        work: () => this.userData.write('espers', importEspers(pendingEspers, this.espers, this.boards)),
      });
    }
    const cleared = this.pendingCleared;
    if (all && cleared) {
      steps.push({
        text: STRINGS.dataImport.savingYourCompletedStages,
        work: () => this.userData.write('clearedMissions', cleared),
      });
    }
    const challenges = this.pendingChallenges;
    if (all && challenges) {
      steps.push({
        text: STRINGS.dataImport.savingYourCompletedMissions,
        work: () => this.userData.write('clearedChallenges', challenges),
      });
    }
    const scores = this.pendingScores;
    if (all && scores) {
      steps.push({
        text: STRINGS.dataImport.savingYourCompletedMissions,
        work: () => this.userData.write('stageScores', scores),
      });
    }
    return steps;
  }

  protected async run(): Promise<void> {
    const steps = this.importSteps();
    if (steps.length === 0) {
      this.toast.show(
        this.kind() === 'espers' ? STRINGS.dataImport.noKnownEsper : STRINGS.dataImport.selectAFile,
        'warn',
      );
      return;
    }
    this.busy.set(true);
    try {
      for (const [index, { text, work }] of steps.entries()) {
        this.progress.set({ percent: Math.round((index / steps.length) * 100), text });
        await work();
      }
    } catch (error) {
      showSaveError(this.toast, error);
      return;
    } finally {
      this.busy.set(false);
      this.progress.set(null);
    }
    this.done.set(true);
  }

  private async replaceItems(inventory: NonNullable<typeof this.pendingInventory>): Promise<void> {
    const items = this.inventory.items();
    for (const id of Object.keys(items)) delete items[id];
    Object.assign(items, inventory);
    this.inventory.changed('itemInventory');
    await this.inventory.save();
  }
}
