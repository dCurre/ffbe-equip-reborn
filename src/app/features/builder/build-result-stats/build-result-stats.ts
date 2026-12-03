import { Component, computed, input } from '@angular/core';
import { killerList } from '../../../../core/constants/base-lists';
import { IconTile } from '../../../shared/components/icon-tile/icon-tile';
import type { ExtraStat, ResultStats, StatTotal, Variation } from '../shared/result-stats';
import { STRINGS } from '../../../strings/en';

/* eslint-disable @typescript-eslint/no-explicit-any -- the build data of the core is open */

/** The totals, resists, killers and damage of the best build found. */
@Component({
  selector: 'app-build-result-stats',
  imports: [IconTile],
  templateUrl: './build-result-stats.html',
  styleUrl: './build-result-stats.css',
})
export class BuildResultStats {
  protected readonly t = STRINGS.buildResultStats;
  readonly result = input.required<ResultStats>();
  readonly goal = input.required<string>();

  protected displayValue(value: any): string {
    if (!value) return '';
    const goal = this.goal();
    const text = (n: number): string => (n < 100 ? String(Math.floor(n * 10) / 10) : Math.floor(n).toLocaleString());
    return value.min === value.max
      ? text(value[goal])
      : `${Math.floor(value.min).toLocaleString()} - ${Math.floor(value.avg).toLocaleString()} - ${Math.floor(value.max).toLocaleString()}`;
  }

  protected readonly variances = ['min', 'avg', 'max'] as const;

  /** the base stats in two groups of three: HP ATK MAG, then MP DEF SPR */
  protected readonly totals = computed<StatTotal[]>(() =>
    ['hp', 'atk', 'mag', 'mp', 'def', 'spr'].flatMap((stat) => this.result().totals.find((t) => t.stat === stat) ?? []),
  );

  /** every value that is not a base stat, in order: defense, per turn, attack (the extras show only when the build has them) */
  protected readonly extras = computed<ExtraStat[]>(() => {
    const result = this.result();
    const row = (key: string, label: string, title: string, value: number, involved = false): ExtraStat => ({
      key,
      label,
      title,
      value: value.toLocaleString(),
      suffix: '',
      over: false,
      cap: 0,
      involved,
    });
    const pick = (keys: string[]): ExtraStat[] => result.extras.filter((extra) => keys.includes(extra.key));
    const defenseKeys = ['evadePhysical', 'evadeMagical'];
    const turnKeys = ['mpRefresh', 'lbPerTurn', 'lbFillRate'];
    return [
      row('pEhp', this.t.pEhp, this.t.physicalEhpHpX, result.physicalEhp, result.ehpGoal === 'physical'),
      row('mEhp', this.t.mEhp, this.t.magicalEhpHpX, result.magicalEhp, result.ehpGoal === 'magical'),
      ...pick(defenseKeys),
      row('damageTaken', this.t.damageTaken, this.t.damageTakenFrom, result.damageTaken),
      ...pick(turnKeys),
      ...result.extras.filter((extra) => ![...defenseKeys, ...turnKeys].includes(extra.key)),
    ];
  });

  /** The killers of the build, one tile for each race that has some: the physical ones, then the magical ones. */
  protected readonly killerRows = computed(() =>
    (['physical', 'magical'] as const).map((kind) => ({
      kind,
      tiles: killerList.flatMap((name) => {
        const killer = this.result().killers.find((entry) => entry.name === name);
        const normal = killer?.[kind] ?? 0;
        const limit = killer?.[kind === 'physical' ? 'limitPhysical' : 'limitMagical'] ?? 0;
        return normal + limit ? [{ name, normal, limit, value: normal + limit }] : [];
      }),
    })),
  );

  /** the value of the variance the goal asks for (min, avg or max) */
  protected chosen(value: Variation): string {
    return this.whole(value[this.goal() as keyof Variation]);
  }

  protected whole(n: number): string {
    return Math.floor(n).toLocaleString();
  }
}
