import { Component, computed, inject, input, output, resource } from '@angular/core';
import { Button } from '../../../shared/components/button/button';
import { Icon } from '../../../shared/components/icon/icon';
import { TabBar, TabItem } from '../../../shared/components/tab-bar/tab-bar';
import { WikiLink } from '../../../shared/components/wiki-link/wiki-link';
import { StaticData } from '../../../shared/services/static-data';
import { STRINGS } from '../../../strings/en';
import { Dungeon, DungeonMonsters, GameEvent, MissionChallenges, dungeonGroups, stageLabel } from '../events-model';
import { MissionMonsters } from '../mission-monsters/mission-monsters';

/**
 * An event opened under its row: a tab for each dungeon (with its EXT one), a tab for each stage of the dungeon, the monsters of the stage.
 * `stage` says what is open; Esc closes.
 */
@Component({
  selector: 'app-event-detail',
  imports: [Button, Icon, MissionMonsters, TabBar, WikiLink],
  host: { '(document:keydown)': 'onKey($event)' },
  templateUrl: './event-detail.html',
  styleUrl: './event-detail.css',
})
export class EventDetail {
  protected readonly t = STRINGS.events;
  private readonly staticData = inject(StaticData);
  readonly event = input.required<GameEvent>();
  /** the id of the stage shown; the first one when null or not of this event */
  readonly stage = input<number | null>(null);
  /** the stages the user completed: their tabs have a check */
  readonly cleared = input<ReadonlySet<number>>(new Set());
  /** the positions of the bonus objectives the user completed, by stage */
  readonly challenges = input<Readonly<Record<string, readonly number[]>>>({});
  /** the best score of the user, by stage */
  readonly scores = input<Readonly<Record<string, number>>>({});
  readonly stageSelected = output<number>();
  readonly closed = output<void>();

  protected readonly monsters = resource({
    loader: () => this.staticData.get<DungeonMonsters>('dungeonMonsters'),
  });
  private readonly allObjectives = resource({
    loader: () => this.staticData.get<MissionChallenges>('missionChallenges'),
  });
  private readonly groups = computed(() =>
    dungeonGroups((this.event().dungeons ?? []).filter((d) => d.missions.length)),
  );
  private readonly hasStage = (d: Dungeon): boolean => d.missions.some((m) => m.id === this.stage());
  /** the dungeons of the tab open: a dungeon and its EXT one */
  protected readonly group = computed(() => this.groups().find((g) => g.some(this.hasStage)) ?? this.groups()[0]);
  /** the dungeon of the stage shown, for its date and wiki page */
  protected readonly dungeon = computed(() => this.group()?.find(this.hasStage) ?? this.group()?.[0]);
  protected readonly mission = computed(
    () => this.dungeon()?.missions.find((m) => m.id === this.stage()) ?? this.dungeon()?.missions[0],
  );
  /** the bonus objectives of the stage shown, the completed ones marked */
  protected readonly objectives = computed(() => {
    const stage = this.mission()?.id;
    if (stage === undefined || !this.allObjectives.hasValue()) return [];
    const { texts, missions } = this.allObjectives.value();
    const done = this.challenges()[stage] ?? [];
    return (missions[stage] ?? []).map((text, position) => ({ text: texts[text], done: done.includes(position) }));
  });
  /** the tabs are keyed by the first stage of the dungeon: choosing one opens that stage */
  protected readonly dungeonTabs = computed<TabItem<string>[]>(() =>
    this.groups().map(([d, ...ext]) => ({
      key: String(d.missions[0].id),
      title: d.name ?? `${this.t.dungeon} ${d.id}`,
      done: this.done([d, ...ext].every((g) => g.missions.every(({ id }) => this.cleared().has(id)))),
    })),
  );
  /** each stage with how many monsters it has, once they are downloaded */
  protected readonly stageTabs = computed<TabItem<string>[]>(() => {
    const data = this.monsters.hasValue() ? this.monsters.value() : undefined;
    const group = this.group() ?? [];
    return group
      .flatMap((d) => d.missions)
      .map(({ id, name }) => ({
        key: String(id),
        title: name ? stageLabel(name, group[0].name, this.event().name) : `${this.t.mission} ${id}`,
        count: data?.missions[id]?.length ?? (data ? 0 : undefined),
        done: this.done(this.cleared().has(id)),
      }));
  });

  private done(completed: boolean): string | undefined {
    return completed ? this.t.completed : undefined;
  }

  protected open(stage: string): void {
    this.stageSelected.emit(Number(stage));
  }

  protected onKey(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    // Esc of a field, a menu or a dialog belongs to it
    if (event.key !== 'Escape' || event.defaultPrevented || target.closest?.('input, textarea, dialog')) return;
    this.closed.emit();
  }
}
