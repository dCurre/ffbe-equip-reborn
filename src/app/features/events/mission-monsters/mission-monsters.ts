import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MonsterTraits } from '../../../game/components/monster-traits/monster-traits';
import { Button } from '../../../shared/components/button/button';
import { ChoiceGroup } from '../../../shared/components/choice-group/choice-group';
import { Icon } from '../../../shared/components/icon/icon';
import { ServerContext } from '../../../shared/services/server-context';
import { STRINGS } from '../../../strings/en';
import { DungeonMonsters, monsterRef } from '../events-model';

const NUMBER = new Intl.NumberFormat('en');
const format = (value: number | null): string => (value === null ? '?' : NUMBER.format(value));

/** The monsters of a mission: stats, races and what they take. */
@Component({
  selector: 'app-mission-monsters',
  imports: [Button, ChoiceGroup, Icon, MonsterTraits, RouterLink],
  templateUrl: './mission-monsters.html',
  styleUrl: './mission-monsters.css',
})
export class MissionMonsters {
  protected readonly t = STRINGS.events;
  private readonly serverContext = inject(ServerContext);
  protected readonly stats = ['atk', 'def', 'mag', 'spr'] as const;
  /** the columns after the first one: HP, the stats, races and resistances */
  protected readonly emptyColumns = [1, 2, 3, 4, 5, 6, 7];
  readonly data = input.required<DungeonMonsters>();
  readonly mission = input.required<number>();
  /** the lists of the stage are the boss and the groups one of which is drawn by a battle (the Colosseum) */
  readonly alternatives = input(false);

  protected readonly servers = [
    { value: 'gl', label: 'GL', tooltip: STRINGS.events.globalValues },
    { value: 'jp', label: 'JP', tooltip: STRINGS.events.japanValues },
  ];
  /** the monsters (indexes) shown with their Japan values */
  private readonly japan = signal<ReadonlySet<number>>(new Set());

  /** the lists of monsters of the stage, each with its heading */
  protected readonly battles = computed(() =>
    this.sections(this.mission()).map(([title, list], section) => {
      const key = `${this.mission()}:${section}`;
      return { key, title, monsters: this.rows(list, key) };
    }),
  );
  /** how many battles the stage has when their monsters are not known, else 0 */
  protected readonly unsplit = computed(() => {
    const known = this.data().battles?.[this.mission()];
    return typeof known === 'number' ? known : 0;
  });

  /**
   * The battles of the stage in order when the monsters of each one are known, the groups the wiki tells apart, else
   * the whole stage as one list without a heading.
   */
  private sections(stage: number): [string, readonly number[]][] {
    const { missions, battles } = this.data();
    const known = battles?.[stage];
    const { battle, of } = this.t;
    if (this.alternatives() && Array.isArray(known)) {
      // the boss, then the groups a battle draws from
      const groups = known.length - 1;
      return known.map((list, i) => [
        i === 0 ? this.t.boss : groups > 1 ? `${this.t.group} ${i}` : this.t.monsters,
        list,
      ]);
    }
    if (Array.isArray(known)) {
      return known.map((list, i) => [known.length > 1 ? `${battle} ${i + 1} ${of} ${known.length}` : '', list]);
    }
    if (typeof known === 'object') {
      const { count, last, earlier, other } = known;
      const range = count > 2 ? `${this.t.battles} 1–${count - 1}` : `${battle} 1`;
      return [
        [`${range} ${of} ${count}, ${this.t.fromThese}`, earlier],
        [`${battle} ${count} ${of} ${count}`, last],
        ...(other ? [[this.t.battleNotKnown, other] as [string, number[]]] : []),
      ];
    }
    return [['', missions[stage] ?? []]];
  }

  protected setServer(index: number, server: string): void {
    this.japan.update((set) => {
      const next = new Set(set);
      if (server === 'jp') next.add(index);
      else next.delete(index);
      return next;
    });
  }

  /** the strongest first: the boss is at the top (unknown HP at the end) */
  private rows(list: readonly number[], battle: string) {
    const data = this.data();
    const { monsters } = data;
    return [...list]
      .sort((a, b) => (monsters[b].hp ?? -1) - (monsters[a].hp ?? -1))
      .map((index, position) => {
        const japan = !!monsters[index].jp && this.japan().has(index);
        const monster = japan ? { ...monsters[index], ...monsters[index].jp } : monsters[index];
        // what goes to the Builder: a monster with its stats, or at least with its resistances
        const usable = monster.def !== null || Object.keys(monster.traits).length > 0;
        return {
          ...monster,
          index,
          server: japan ? ['jp'] : ['gl'],
          // another stage draws new rows: reused ones would keep the old portrait and rebuild every list of icons
          key: `${battle}:${position}`,
          health: format(monster.hp),
          // in the link itself: it works in a new tab too
          builderParams: usable
            ? { ...this.serverContext.linkParams(), enemy: monsterRef(data, this.mission(), index, japan) }
            : null,
          statsMissing: [monster.atk, monster.def, monster.mag, monster.spr].includes(null),
          values: this.stats.map((stat) => {
            const base = monster[stat];
            const buff = monster.buffs?.[stat];
            // the stat in battle, written when a passive raises it
            const total = buff && base !== null ? format(Math.floor((base * (100 + buff)) / 100)) : '';
            return { stat, base: format(base), buff, total };
          }),
        };
      });
  }
}
