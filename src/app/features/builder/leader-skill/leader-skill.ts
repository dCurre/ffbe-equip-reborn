import { Component, computed, input, output, signal } from '@angular/core';
import type { LeaderSkill } from '../../../../core/builder/leader-skill';
import { Icon } from '../../../shared/components/icon/icon';
import { Panel } from '../../../shared/components/panel/panel';
import { STRINGS } from '../../../strings/en';

/** A unit of the team and what the leader skill gives it. */
export interface LeaderMember {
  name: string;
  /** the picture of the unit ('' for none) */
  icon: string;
  /** the boost (%) to its stats; empty when it has none */
  boost: Record<string, number>;
}

const STAT_ORDER = ['atk', 'def', 'mag', 'spr', 'hp', 'mp'];

/** "A, B and C" */
const joined = (items: string[]): string =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${STRINGS.leaderSkill.and} ${items.at(-1)}`;

/** The boost as text, the stats with the same value together: "ATK and MAG +1250%, DEF and SPR +200%". */
export function boostText(boost: object): string {
  const byValue = new Map<number, string[]>();
  for (const stat of STAT_ORDER) {
    const value = (boost as Record<string, number | undefined>)[stat];
    if (value) byValue.set(value, [...(byValue.get(value) ?? []), stat.toUpperCase()]);
  }
  return [...byValue].map(([value, stats]) => `${joined(stats)} +${value}%`).join(', ');
}

/** The card of the leader skill of the team: what it does, and which units of the team get its bonus. */
@Component({
  imports: [Panel, Icon],
  selector: 'app-leader-skill',
  templateUrl: './leader-skill.html',
  styleUrl: './leader-skill.css',
})
export class LeaderSkillCard {
  protected readonly t = STRINGS.leaderSkill;
  protected readonly boostText = boostText;
  /** starts closed: the heading already has the leader */
  protected readonly open = signal(false);
  readonly leaderName = input.required<string>();
  /** the tab of the leader, and the units it can be chosen among (any unit can be, with a leader skill or not) */
  readonly leader = input(0);
  readonly team = input<{ index: number; name: string }[]>([]);
  readonly setLeader = output<number>();
  /** undefined: the leader has no leader skill */
  readonly skill = input<LeaderSkill>();
  /** a Clash of Wills battle: the morale values */
  readonly morale = input(false);
  readonly members = input.required<LeaderMember[]>();

  /** Each unit shows its own value only when the skill gives different ones to different units. */
  protected readonly perUnitValue = computed(() => (this.skill()?.effects.length ?? 0) > 1);

  /** What each effect gives and to whom, for the kind of battle. */
  protected readonly effects = computed(() =>
    (this.skill()?.effects ?? []).map((effect) => {
      const used = this.morale() && effect.morale ? effect.morale : effect;
      const any = used.categories.join(` ${this.t.or} `);
      const all = effect.requires && `${effect.requires} ${this.t.and} ${used.categories.length > 1 ? `(${any})` : any}`;
      return { boost: boostText(used), categories: all || any };
    }),
  );
}
