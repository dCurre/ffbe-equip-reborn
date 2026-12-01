import { computed, signal, type Signal } from '@angular/core';
import { isNV, roleList } from '../../../core/constants/unit-restrictions';
import { Choice } from '../../shared/components/choice-group/choice-group';
import { iconInfo } from '../../shared/components/icon/icon-map';
import { isOwned, OwnedUnit } from '../../shared/services/inventory';
import { exCounts, GameUnit, initialOf } from './unit-model';

/** The value of the NV+ choice of the rarity filter (it is no group: see `passes`). */
const NV_PLUS = 'NV+';

/** Some rarities in order (stars, NV, NV+), each once. */
function inOrder(values: string[]): string[] {
  const rank = (value: string): number => (value === NV_PLUS ? 9 : value === 'NV' ? 8 : Number(value));
  return [...new Set(values)].sort((a, b) => rank(a) - rank(b));
}

/** The letters to choose from: the ones some of the names start with. */
export function letterChoicesOf(names: readonly string[]): Choice[] {
  return [...new Set(names.map(initialOf))]
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: value, tooltip: `Names starting with ${value}` }));
}

/** The filters of the Units page: what is chosen, and which units pass it (the search is not one). */
export class UnitFilters {
  readonly onlyOwned = signal(false);
  readonly onlyFavourites = signal(false);
  readonly onlySevenStar = signal(false);
  readonly onlyTimeLimited = signal(false);
  readonly onlyTmrMoogles = signal(false);
  readonly selectedBase = signal<readonly string[]>([]);
  readonly selectedMax = signal<readonly string[]>([]);
  /** the roles to show; none selected shows every unit, one with any of them is shown otherwise */
  readonly selectedRoles = signal<readonly string[]>([]);
  /** the EX levels to show ('0' to '3'); none selected shows every unit */
  readonly selectedEx = signal<readonly string[]>([]);
  /** the first letters to show on the tabs that sort by name; none selected shows every letter */
  readonly selectedLetters = signal<readonly string[]>([]);

  /** only the icon (`restriction-<role>`), with its tooltip */
  readonly roleChoices: Choice[] = roleList.map((value) => ({
    value,
    tooltip: iconInfo(`restriction-${value}`)?.title,
  }));
  readonly exChoices: Choice[] = ['0', '1', '2', '3'].map((value) => ({
    value,
    exLevel: Number(value),
    tooltip: `EX level ${value}`,
  }));

  /** The base and the max rarities to choose from (two filters, like the Unit Search): the ones of the released units. */
  readonly baseRarities: Signal<string[]>;
  readonly maxRarities: Signal<string[]>;

  private readonly checkboxes = [
    this.onlyOwned,
    this.onlyFavourites,
    this.onlySevenStar,
    this.onlyTimeLimited,
    this.onlyTmrMoogles,
  ];
  private readonly selections = [
    this.selectedBase,
    this.selectedMax,
    this.selectedRoles,
    this.selectedEx,
    this.selectedLetters,
  ];

  /** How many filters are on; every choice of a selection counts for one. */
  readonly active = computed(
    () =>
      this.checkboxes.filter((box) => box()).length +
      this.selections.reduce((sum, selection) => sum + selection().length, 0),
  );

  constructor(released: Signal<readonly GameUnit[]>) {
    this.baseRarities = computed(() => inOrder(released().map((unit) => String(unit.min_rarity))));
    this.maxRarities = computed(() =>
      inOrder([
        ...released().map((unit) => String(unit.max_rarity)),
        ...(released().some((unit) => unit.nvPlus) ? [NV_PLUS] : []),
      ]),
    );
  }

  /** What is chosen now: it changes when any filter does. */
  state(): unknown[] {
    return [...this.checkboxes, ...this.selections].map((filter) => filter());
  }

  clear(): void {
    this.checkboxes.forEach((box) => box.set(false));
    this.selections.forEach((selection) => selection.set([]));
  }

  toggleOnlyOwned(checked: boolean): void {
    this.onlyOwned.set(checked);
    if (!checked) this.onlySevenStar.set(false);
  }

  /** One letter at a time: choosing another replaces the one before, choosing the same one shows every letter again. */
  pickLetter(letters: readonly string[]): void {
    const added = letters.find((letter) => !this.selectedLetters().includes(letter));
    this.selectedLetters.set(added ? [added] : []);
  }

  passesLetter(name: string): boolean {
    const letters = this.selectedLetters();
    return !letters.length || letters.includes(initialOf(name));
  }

  /**
   * Every filter but the letters. "Owned" is what the card's `owned` class says: a unit with only TMR to farm is not
   * owned.
   */
  passes(unit: GameUnit, mine: OwnedUnit | undefined): boolean {
    if (this.onlyOwned() && !isOwned(mine)) return false;
    if (this.onlyOwned() && this.onlySevenStar() && !(!isNV(unit) && mine?.sevenStar)) return false;
    if (this.onlyFavourites() && !mine?.favourite) return false;
    if (this.onlyTimeLimited() && unit.summon_type !== 'event') return false;
    const bases = this.selectedBase();
    if (bases.length && !bases.includes(String(unit.min_rarity))) return false;
    // "NV+" is not a max of its own (the NV+ units have NV as max): it picks them
    const maxes = this.selectedMax();
    if (maxes.length && !maxes.includes(String(unit.max_rarity)) && !(maxes.includes(NV_PLUS) && unit.nvPlus))
      return false;
    const roles = this.selectedRoles();
    if (roles.length && !roles.some((role) => unit.roles?.includes(role))) return false;
    // an EX level only exists on an NV copy you own: it passes if one of the NV copies is at it
    const levels = this.selectedEx();
    if (levels.length && !(mine?.nv && levels.some((level) => exCounts(mine)[Number(level)] > 0))) return false;
    return !this.onlyTmrMoogles() || !!mine?.tmrMoogles?.length;
  }
}
