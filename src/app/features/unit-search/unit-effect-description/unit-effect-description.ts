import { Component, computed, input } from '@angular/core';
import { UnitEquipedCondition } from '../unit-equiped-condition/unit-equiped-condition';
import { resistGroups, turnsAndTargets } from '../unit-skill-model';
import { Icon } from '../../../shared/components/icon/icon';

/** The text of an effect; the resistances it gives are written with pictures. */
import type { SkillEntry } from '../../../../core/skill-data';

@Component({
  selector: 'app-unit-effect-description',
  imports: [UnitEquipedCondition, Icon],
  templateUrl: './unit-effect-description.html',
  styleUrl: './unit-effect-description.css',
})
export class UnitEffectDescription {
  readonly entry = input.required<SkillEntry>();

  protected readonly effect = computed(() => this.entry().effect);
  protected readonly groups = computed(() => (this.effect()?.resist ? resistGroups(this.effect()!) : []));
  protected readonly turns = computed(() => (this.effect() ? turnsAndTargets(this.effect()!) : ''));
  /** the text of the game without the ids it writes after the skills (`Pod Charge+1 (916762)`); one has a `<br>` where a line ends */
  protected readonly text = computed(() =>
    String(this.entry().desc ?? '')
      .replaceAll('<br>', '\n')
      .replace(/\s?\(\d{5,}\)/g, ''),
  );
}
