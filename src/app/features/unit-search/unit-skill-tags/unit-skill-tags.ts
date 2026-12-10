import { Component, computed, input } from '@angular/core';
import { chainFamilies, damageIcons, innateElements } from '../unit-skill-model';
import { Icon } from '../../../shared/components/icon/icon';

/** What follows the name of a skill: the kinds of damage, the innate elements and the chain family. */
import type { Skill, SkillEntry } from '../../../../core/skill-data';

@Component({
  imports: [Icon],
  selector: 'app-unit-skill-tags',
  templateUrl: './unit-skill-tags.html',
  styleUrl: './unit-skill-tags.css',
})
export class UnitSkillTags {
  /** a skill, or the limit burst with its `effects` apart */
  readonly skill = input.required<Pick<Skill, 'chainFamily' | 'chainTag'> & { effects?: SkillEntry[] }>();
  /** the effects the damage is read from (those of the skill unless given) */
  readonly effects = input<SkillEntry[]>();

  private readonly list = computed(() => this.effects() ?? this.skill().effects!);
  protected readonly icons = computed(() => damageIcons(this.list()));
  protected readonly elements = computed(() => innateElements(this.list()));
  protected readonly families = computed(() => chainFamilies(this.skill()));
}
