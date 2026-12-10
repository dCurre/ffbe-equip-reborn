import { Component, computed, forwardRef, inject, input, output, signal } from '@angular/core';
import { UnitContext } from '../unit-context';
import { UnitEffect } from '../unit-effect/unit-effect';
import { UnitEquipedCondition } from '../unit-equiped-condition/unit-equiped-condition';
import { UnitSkillTags } from '../unit-skill-tags/unit-skill-tags';
import { UnitStrangeStats } from '../unit-strange-stats/unit-strange-stats';
import { ifUsedAfter, unlockLines } from '../unit-skill-model';
import { Button } from '../../../shared/components/button/button';
import { Icon } from '../../../shared/components/icon/icon';
import { RarityStars } from '../../../shared/components/rarity-stars/rarity-stars';
import type { Skill, SkillEntry, SkillId } from '../../../../core/skill-data';
import { STRINGS } from '../../../strings/en';

/** A skill of a unit: its name and costs, what unlocks it, and its effects (which can show other skills). */
@Component({
  selector: 'app-unit-skill',
  imports: [UnitEquipedCondition, UnitSkillTags, UnitStrangeStats, forwardRef(() => UnitEffect), Button, Icon, RarityStars],
  templateUrl: './unit-skill.html',
  styleUrl: './unit-skill.css',
})
export class UnitSkill {
  protected readonly t = STRINGS.unitSkill;
  private readonly context = inject(UnitContext);
  readonly skill = input.required<Skill>();
  /** the skills of the unit list what unlocks them; the ones shown inside another skill do not */
  readonly topLevel = input(true);
  /** the skills already shown above this one: a skill that uses itself is only named */
  readonly already = input<SkillId[]>([]);

  /** the lower upgrades of this skill left out of the list */
  readonly lowerUpgrades = input<readonly Skill[]>([]);

  /** only the effects it accepts are shown, with how many are left out (all of them when it accepts none) */
  readonly only = input<(entry: SkillEntry) => boolean>();

  /** one command shows what is left out: the other effects and the lower upgrades */
  protected readonly expanded = signal(false);
  /** it was opened or closed: what it shows changed */
  readonly toggled = output<void>();
  private readonly kept = computed(() => {
    const only = this.only();
    return only ? this.shown().effects.filter(only) : [];
  });
  protected readonly hidden = computed(() =>
    this.kept().length ? this.shown().effects.length - this.kept().length : 0,
  );
  protected readonly effects = computed(() => (this.expanded() || !this.hidden() ? this.shown().effects : this.kept()));
  protected readonly more = computed(() =>
    [this.t.otherEffects(this.hidden()), this.t.lowerUpgrades(this.lowerUpgrades().length)].filter(Boolean).join(' · '),
  );
  protected readonly repeated = computed(() => this.already().includes(this.skill().id));
  /** a skill that is available after some turns shows the skill it casts then */
  protected readonly cooldown = computed(() => {
    const first = this.skill().effects[0]?.effect;
    return first?.cooldownSkill ? first : null;
  });
  protected readonly shown = computed(() => this.cooldown()?.cooldownSkill ?? this.skill());
  protected readonly unlocks = computed(() => {
    const unit = this.context.unit();
    const unlockedBy = this.shown().unlockedBy;
    return unit && this.topLevel() && unlockedBy ? unlockLines(this.shown().id, unlockedBy, unit) : [];
  });
  protected readonly lastTurn = computed(() => {
    const unit = this.context.unit();
    const skills = this.shown().ifUsedLastTurn;
    return unit && this.topLevel() && skills ? ifUsedAfter(skills, unit) : '';
  });
}
