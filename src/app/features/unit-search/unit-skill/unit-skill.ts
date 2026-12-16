import { Component, computed, forwardRef, inject, input, linkedSignal, output, signal } from '@angular/core';
import { UnitContext } from '../unit-context';
import { UnitEffect } from '../unit-effect/unit-effect';
import { UnitEquipedCondition } from '../unit-equiped-condition/unit-equiped-condition';
import { UnitSkillTags } from '../unit-skill-tags/unit-skill-tags';
import { UnitStrangeStats } from '../unit-strange-stats/unit-strange-stats';
import { ifUsedAfter, unlockLines } from '../unit-skill-model';
import { levelChoices, type UpgradeLevel } from '../latest-upgrades';
import { Button } from '../../../shared/components/button/button';
import { type Choice, ChoiceGroup } from '../../../shared/components/choice-group/choice-group';
import { Icon } from '../../../shared/components/icon/icon';
import { RarityStars } from '../../../shared/components/rarity-stars/rarity-stars';
import { Legacy } from '../../../shared/services/legacy';
import type { Skill, SkillEntry, SkillId } from '../../../../core/skill-data';
import { STRINGS } from '../../../strings/en';

/** A skill of a unit: its name and costs, what unlocks it, and its effects (which can show other skills). */
@Component({
  selector: 'app-unit-skill',
  imports: [
    UnitEquipedCondition,
    UnitSkillTags,
    UnitStrangeStats,
    forwardRef(() => UnitEffect),
    Button,
    ChoiceGroup,
    Icon,
    RarityStars,
  ],
  templateUrl: './unit-skill.html',
  styleUrl: './unit-skill.css',
})
export class UnitSkill {
  protected readonly t = STRINGS.unitSkill;
  private readonly context = inject(UnitContext);
  private readonly legacy = inject(Legacy);
  readonly skill = input.required<Skill>();
  /** the skills of the unit list what unlocks them; the ones shown inside another skill do not */
  readonly topLevel = input(true);
  /** the skills already shown above this one: a skill that uses itself is only named */
  readonly already = input<SkillId[]>([]);

  /** the skill and its upgrades, from the base up (with the effects a search keeps of each): one is shown, picked by buttons */
  readonly levels = input<readonly UpgradeLevel<Skill>[]>([]);

  /** only the effects it accepts are shown, with how many are left out (all of them when it accepts none) */
  readonly only = input<(entry: SkillEntry) => boolean>();

  protected readonly levelButtons = computed(() =>
    levelChoices(this.levels(), this.t.base, this.t.noMatchAtLevel, this.t.notOwnedLevel),
  );
  /** the level shown: the highest one the search keeps, again when the search changes */
  protected readonly picked = linkedSignal(() => this.levelButtons().start);
  private readonly level = computed(() => this.levels()[this.picked()] ?? { skill: this.skill(), only: this.only() });
  protected readonly active = computed(() => this.level().skill);
  /** an upgraded skill is named by its base: the buttons say the level */
  protected readonly title = computed(() => (this.levels().length > 1 ? this.levels()[0].skill : this.active()).name);

  /** the rarity it is learned at: a unit born NV has no stars, the stages of the data below NV (the `7`) are NV for it */
  protected readonly rarity = computed(() =>
    this.context.unit()?.min_rarity === 'NV' ? 'NV' : '' + this.active().rarity,
  );

  /** one command shows the other effects */
  protected readonly expanded = signal(false);
  /** it was opened or closed, or another level picked: what it shows changed */
  readonly toggled = output<void>();
  private readonly kept = computed(() => {
    const only = this.level().only;
    return only ? this.shown().effects.filter(only) : [];
  });
  protected readonly hidden = computed(() =>
    this.kept().length ? this.shown().effects.length - this.kept().length : 0,
  );
  protected readonly effects = computed(() => (this.expanded() || !this.hidden() ? this.shown().effects : this.kept()));
  protected readonly more = computed(() => this.t.otherEffects(this.hidden()));
  protected readonly repeated = computed(() => this.already().includes(this.active().id));
  /** a skill that is available after some turns shows the skill it casts then */
  protected readonly cooldown = computed(() => {
    const first = this.active().effects[0]?.effect;
    return first?.cooldownSkill ? first : null;
  });
  protected readonly shown = computed(() => this.cooldown()?.cooldownSkill ?? this.active());

  /** the values before the rework are shown: they are of the base skill, the upgrades were never reworked */
  protected readonly old = signal(false);
  private readonly oldValues = computed(() =>
    this.legacy.old(this.levels().length > 1 ? this.levels()[0].skill.id : this.shown().id),
  );
  /** the skill as the name line and the old values show it */
  protected readonly view = computed<Skill>(() => {
    const skill = this.shown();
    const old = this.old() ? this.oldValues() : undefined;
    if (!old) return skill;
    const { effects, mpCost, chainFamily } = old;
    return { ...skill, effects: effects as SkillEntry[], mpCost, chainFamily, chainTag: undefined };
  });
  /** the levels of an upgraded skill, after its values before the rework when it has them */
  protected readonly choices = computed<readonly Choice[]>(() => {
    const levels = this.levels().length > 1 ? this.levelButtons().choices : [];
    if (!this.oldValues()) return levels;
    const old = { value: 'old', label: STRINGS.legacy.label, tooltip: STRINGS.legacy.hint };
    return [old, ...(levels.length ? levels : [{ value: '0', label: STRINGS.legacy.current }])];
  });
  protected readonly selected = computed(() => [this.old() ? 'old' : '' + this.picked()]);

  protected pick(value: readonly string[]): void {
    this.old.set(value[0] === 'old');
    if (!this.old()) this.picked.set(Number(value[0]));
    this.toggled.emit();
  }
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
