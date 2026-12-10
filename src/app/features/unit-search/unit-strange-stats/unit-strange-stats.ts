import { Component, computed, input } from '@angular/core';
import { strangeStats } from '../unit-skill-model';
import { Icon } from '../../../shared/components/icon/icon';
import type { SkillEntry } from '../../../../core/skill-data';
import { STRINGS } from '../../../strings/en';

/** A warning when a damage skill uses a stat that is not the usual one. */
@Component({
  imports: [Icon],
  selector: 'app-unit-strange-stats',
  templateUrl: './unit-strange-stats.html',
  styleUrl: './unit-strange-stats.css',
})
export class UnitStrangeStats {
  protected readonly t = STRINGS.unitStrangeStats;
  readonly effects = input.required<SkillEntry[]>();
  protected readonly strange = computed(() => strangeStats(this.effects()));
}
