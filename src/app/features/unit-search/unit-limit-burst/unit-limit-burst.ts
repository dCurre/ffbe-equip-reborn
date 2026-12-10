import { Component, computed, input, output, signal } from '@angular/core';
import { UnitEffect } from '../unit-effect/unit-effect';
import { UnitSkillTags } from '../unit-skill-tags/unit-skill-tags';
import { UnitStrangeStats } from '../unit-strange-stats/unit-strange-stats';
import { Button } from '../../../shared/components/button/button';
import { Icon } from '../../../shared/components/icon/icon';
import type { LimitBurst, SkillEntry } from '../../../../core/skill-data';
import { STRINGS } from '../../../strings/en';

/** The limit burst of a unit, with the effects of its minimum and maximum level. */
@Component({
  selector: 'app-unit-limit-burst',
  imports: [UnitEffect, UnitSkillTags, UnitStrangeStats, Button, Icon],
  templateUrl: './unit-limit-burst.html',
  styleUrls: ['../unit-skill/unit-skill.css', './unit-limit-burst.css'],
})
export class UnitLimitBurst {
  protected readonly t = STRINGS.unitLimitBurst;
  readonly lb = input.required<LimitBurst>();
  /** only the effects of the maximum level it accepts are shown (both levels in full when it accepts none) */
  readonly only = input<(entry: SkillEntry) => boolean>();
  protected readonly kept = computed(() => {
    const only = this.only();
    return only ? this.lb().maxEffects.filter(only) : [];
  });
  /** one command shows both levels in full */
  protected readonly expanded = signal(false);
  /** it was opened or closed: what it shows changed */
  readonly toggled = output<void>();
  protected readonly filtered = computed(() => !!this.kept().length && !this.expanded());
}
