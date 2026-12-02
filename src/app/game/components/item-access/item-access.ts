import { booleanAttribute, Component, computed, input } from '@angular/core';
import { elementList } from '../../../../core/constants/base-lists';
import { weaponList } from '../../../../core/constants/item-types';
import { restrictionList } from '../../../../core/constants/unit-restrictions';
import { WikiLink } from '../../../shared/components/wiki-link/wiki-link';
import { Item } from '../../helpers/item';
import { ItemUnits } from '../../models/item-context.model';
import { Icon } from '../../../shared/components/icon/icon';
import { STRINGS } from '../../../strings/en';

/** Is one access allowed by the "access to remove" of the filters (a prefix or a suffix of a forbidden one)? */
export function isAccessAllowed(forbidden: readonly string[], access: string): boolean {
  return !forbidden.some((accessToSplit) =>
    accessToSplit.split('/').some((word) => access.startsWith(word) || access.endsWith(word)),
  );
}

/** The names of the data (`debuffer`, `female`, `males`) as the old site showed them. */
const readable = (text: string): string =>
  text
    .replace('debuffer', STRINGS.itemAccess.breakers)
    .replace('female', STRINGS.itemAccess.female)
    .replace('males', STRINGS.itemAccess.male);

/** Where an item comes from (accesses, the unit it belongs to) and who can equip it. */
@Component({
  selector: 'app-item-access',
  imports: [WikiLink, Icon],
  host: { class: 'td access' },
  templateUrl: './item-access.html',
  styleUrl: './item-access.css',
})
export class ItemAccess {
  protected readonly t = STRINGS.itemAccess;
  readonly item = input.required<Item>();
  readonly units = input<ItemUnits>({});
  /** do not name the unit a TMR / STMR belongs to (the page is already about that unit) */
  readonly hideUnit = input(false, { transform: booleanAttribute });
  /** show only the sex and role that can equip the item (not where it comes from, nor unit-exclusive abilities) */
  readonly exclusiveOnly = input(false, { transform: booleanAttribute });
  /** the access that the filters of the page remove: the matching accesses are crossed out */
  readonly accessToRemove = input<readonly string[]>([]);

  protected readonly accesses = computed(() =>
    (this.item().access ?? []).map((access) => ({
      label: readable(access),
      blocked: this.accessToRemove().length > 0 && !isAccessAllowed(this.accessToRemove(), access),
    })),
  );
  protected readonly tmrUnit = computed(() => (this.hideUnit() ? undefined : this.unit('tmrUnit')));
  protected readonly stmrUnit = computed(() => (this.hideUnit() ? undefined : this.unit('stmrUnit')));
  /** the sex and the roles that can equip the item (the names of the `restriction-` icons) */
  protected readonly restrictions = computed<string[]>(() => {
    const { exclusiveSex, exclusiveRoles = [] } = this.item() as { exclusiveSex?: string; exclusiveRoles?: string[] };
    return restrictionList.filter((value) => value === exclusiveSex || exclusiveRoles.includes(value));
  });
  protected readonly conditions = computed(() =>
    ((this.item()['equipedConditions'] as string[] | undefined) ?? []).map((name) => ({
      name,
      kind: elementList.includes(name) ? 'element' : 'equipment',
    })),
  );
  protected readonly conditionSeparator = computed(() =>
    this.conditions().every((condition) => weaponList.includes(condition.name))
      ? STRINGS.itemAccess.or
      : STRINGS.itemAccess.and,
  );

  protected raceTitle(race: string): string {
    return race.charAt(0).toUpperCase() + race.slice(1);
  }

  private unit(key: 'tmrUnit' | 'stmrUnit'): { id: string; unit?: ItemUnits[string] } | undefined {
    const id = this.item()[key];
    return id ? { id, unit: this.units()[id] } : undefined;
  }
}
