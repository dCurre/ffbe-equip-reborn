import { computed, signal, type Signal } from '@angular/core';
import { isNV, roleList } from '../../../core/constants/unit-restrictions';
import { Choice } from '../../shared/components/choice-group/choice-group';
import { iconInfo } from '../../shared/components/icon/icon-map';
import type { RarityPair } from '../../shared/components/rarity-filter/rarity-filter';
import { isOwned, OwnedUnit } from '../../shared/services/inventory';
import { exCounts, GameUnit, initialOf } from './unit-model';
import { STRINGS } from '../../strings/en';

/** The max rarity as the filter has it: a unit that reaches NV+ is under it, not under NV. */
const maxOf = (unit: GameUnit): string => (unit.nvPlus ? 'NV+' : String(unit.max_rarity));

const ONLY_OWNED_KEY = 'unitsOnlyOwned';

/** The letters to choose from: the ones some of the names start with. */
export function letterChoicesOf(names: readonly string[]): Choice[] {
  return [...new Set(names.map(initialOf))]
    .sort((a, b) => a.localeCompare(b))
    .map((value) => ({ value, label: value, tooltip: STRINGS.units.namesStartingWith(value) }));
}

function savedOnlyOwned(): boolean {
  try {
    return localStorage.getItem(ONLY_OWNED_KEY) === 'true';
  } catch {
    return false;
  }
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
    tooltip: STRINGS.units.exLevelValue(value),
  }));

  /** a shared collection: what is chosen on it is not the user's choice, so it is not saved */
  private shared = false;

  /** The base and max of the released units, for the rarity filter (two rows, like the Unit Search). */
  readonly rarityPairs: Signal<RarityPair[]>;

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
    this.rarityPairs = computed(() => released().map((unit) => [String(unit.min_rarity), maxOf(unit)] as const));
  }

  /** What is chosen now: it changes when any filter does. */
  state(): unknown[] {
    return [...this.checkboxes, ...this.selections].map((filter) => filter());
  }

  /** The "Owned" filter the page opens with: on for a shared collection, else as the user left it. */
  restore(shared: boolean): void {
    this.shared = shared;
    this.onlyOwned.set(shared || savedOnlyOwned());
  }

  clear(): void {
    this.checkboxes.forEach((box) => box.set(false));
    this.selections.forEach((selection) => selection.set([]));
    this.saveOnlyOwned();
  }

  toggleOnlyOwned(checked: boolean): void {
    this.onlyOwned.set(checked);
    if (!checked) this.onlySevenStar.set(false);
    this.saveOnlyOwned();
  }

  private saveOnlyOwned(): void {
    if (this.shared) return;
    try {
      localStorage.setItem(ONLY_OWNED_KEY, String(this.onlyOwned()));
    } catch {
      // private window or blocked storage: the choice just lasts for this visit
    }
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
    const maxes = this.selectedMax();
    if (maxes.length && !maxes.includes(maxOf(unit))) return false;
    const roles = this.selectedRoles();
    if (roles.length && !roles.some((role) => unit.roles?.includes(role))) return false;
    // an EX level only exists on an NV copy you own: it passes if one of the NV copies is at it
    const levels = this.selectedEx();
    if (levels.length && !(mine?.nv && levels.some((level) => exCounts(mine)[Number(level)] > 0))) return false;
    return !this.onlyTmrMoogles() || !!mine?.tmrMoogles?.length;
  }
}
