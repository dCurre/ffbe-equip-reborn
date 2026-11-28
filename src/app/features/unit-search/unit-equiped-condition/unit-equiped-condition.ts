import { Component, computed, inject, input } from '@angular/core';
import { UnitContext } from '../unit-context';
import { conditionParts } from '../unit-skill-model';
import { Icon } from '../../../shared/components/icon/icon';
import { STRINGS } from '../../../strings/en';

/** ` if equiped with ...`: a skill that needs a type of equipment, an element or an item. */
@Component({
  imports: [Icon],
  selector: 'app-unit-equiped-condition',
  templateUrl: './unit-equiped-condition.html',
  styleUrl: './unit-equiped-condition.css',
})
export class UnitEquipedCondition {
  protected readonly t = STRINGS.unitEquipedCondition;
  private readonly context = inject(UnitContext);
  readonly conditions = input.required<(string | string[])[]>();
  protected readonly parts = computed(() => conditionParts(this.conditions(), this.context.itemsById()));
}
