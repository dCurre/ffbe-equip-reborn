import { booleanAttribute, Component, computed, input, model } from '@angular/core';
import { Choice, ChoiceGroup } from '../choice-group/choice-group';

/** NV is above the stars. */
const rank = (rarity: string): number => (rarity === 'NV+' ? 9 : rarity === 'NV' ? 8 : parseInt(rarity, 10));

/** The name of a rarity: `3★`, `NV`. */
export const rarityName = (rarity: string): string => (rarity.startsWith('NV') ? rarity : `${rarity}★`);

/** Some rarities in order (stars, NV, NV+), each once. */
const inOrder = (values: string[]): string[] => [...new Set(values)].sort((a, b) => rank(a) - rank(b));

/** The base and the max of a unit (`"1"` … `"7"`, `"NV"`); `"NV+"` is the max of the units that reach it, instead of `"NV"`. */
export type RarityPair = readonly [base: string, max: string];

const toChoice = (value: string, disabled: boolean): Choice => ({ value, rarity: value, tooltip: rarityName(value), disabled });

/**
 * The filter of the rarity of units: a row for the base and a row for the max. A max that no unit has with any base chosen
 * (and a base with any max chosen) is shown disabled, and a choice takes off the ones of the other row that it leaves
 * without units.
 */
@Component({
  imports: [ChoiceGroup],
  selector: 'app-rarity-filter',
  host: { '[class.heading]': 'heading()' },
  templateUrl: './rarity-filter.html',
  styleUrl: './rarity-filter.css',
})
export class RarityFilter {
  /** the base and max of every unit to filter (repeats are fine): the choices come from them */
  readonly pairs = input.required<readonly RarityPair[]>();
  readonly baseLabel = input.required<string>();
  readonly maxLabel = input.required<string>();
  /** the labels like the headings of a filter panel (a grid of label and buttons), not a line of text with its buttons */
  readonly heading = input(false, { transform: booleanAttribute });
  readonly base = model<readonly string[]>([]);
  readonly max = model<readonly string[]>([]);

  private readonly existing = computed(() => new Set(this.pairs().map(([base, max]) => `${base} ${max}`)));

  protected readonly baseChoices = computed(() => {
    const max = this.max();
    return inOrder(this.pairs().map(([base]) => base)).map((value) =>
      toChoice(value, max.length > 0 && !max.some((m) => this.possible(value, m))),
    );
  });
  protected readonly maxChoices = computed(() => {
    const base = this.base();
    return inOrder(this.pairs().map(([, max]) => max)).map((value) =>
      toChoice(value, base.length > 0 && !base.some((b) => this.possible(b, value))),
    );
  });

  // a choice takes off the ones of the other row that it leaves without units (nothing chosen takes nothing off)
  protected setBase(values: readonly string[]): void {
    this.base.set(values);
    if (values.length) this.max.set(this.max().filter((m) => values.some((b) => this.possible(b, m))));
  }

  protected setMax(values: readonly string[]): void {
    this.max.set(values);
    if (values.length) this.base.set(this.base().filter((b) => values.some((m) => this.possible(b, m))));
  }

  private possible(base: string, max: string): boolean {
    return this.existing().has(`${base} ${max}`);
  }
}
