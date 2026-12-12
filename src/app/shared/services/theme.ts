import { DOCUMENT } from '@angular/common';
import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { STRINGS } from '../../strings/en';

/** The themes of the site: each has its variables in `src/themes/<name>.css`, and switching is only a switch of those. */
export const THEMES = [
  { name: 'light', label: STRINGS.siteHeader.light },
  { name: 'dark', label: STRINGS.siteHeader.dark },
  { name: 'halloween', label: STRINGS.siteHeader.halloween },
  { name: 'christmas', label: STRINGS.siteHeader.christmas },
] as const;

export type ThemeName = (typeof THEMES)[number]['name'];

/** The theme with this name; the default one for a name that is missing or of no theme. */
export const themeName = (value: string | null): ThemeName =>
  THEMES.find((theme) => theme.name === value)?.name ?? 'dark';

const STORAGE_KEY = 'theme'; // same key as the old site, so the saved choice carries over
const SEASONAL_KEY = 'seasonalTheme'; // apart, so the everyday theme comes back when the season ends

/** The themes offered only in a period of the year: first and last day as month * 100 + day. */
const SEASONS: { name: ThemeName; start: number; end: number }[] = [
  { name: 'halloween', start: 1015, end: 1102 },
  { name: 'christmas', start: 1201, end: 106 },
];

const isSeasonal = (name: ThemeName) => SEASONS.some((season) => season.name === name);

/** The seasonal theme of a date, with the year its season starts; null out of every season. */
export const seasonOf = (date: Date): { name: ThemeName; year: number } | null => {
  const day = (date.getMonth() + 1) * 100 + date.getDate();
  const season = SEASONS.find(({ start, end }) =>
    start <= end ? day >= start && day <= end : day >= start || day <= end,
  );
  return season ? { name: season.name, year: date.getFullYear() - (day < season.start ? 1 : 0) } : null;
};

/**
 * The theme in use: dark by default, saved in localStorage, applied as the `data-theme` attribute of `<html>`.
 * A seasonal theme is only offered in its season, and is the default once per season (the first visit); after that the user's choice stays.
 * When the season ends the theme chosen before it comes back.
 */
@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly season = seasonOf(new Date());
  readonly current = signal<ThemeName>(this.load());
  /** The themes the user can pick now: a seasonal one only in its season. */
  readonly available = THEMES.filter((theme) => !isSeasonal(theme.name) || theme.name === this.season?.name);
  /** A page that is always shown in one theme (without changing the saved choice). */
  readonly forced = signal<ThemeName | null>(null);

  /** The theme on screen. */
  readonly shown = computed(() => this.forced() ?? this.current());

  /** The folder of `img/` with the header pictures: a seasonal theme has its own. */
  readonly bannerFolder = computed(() => (isSeasonal(this.shown()) ? this.shown() : 'banner'));

  constructor() {
    effect(() => {
      const theme = this.current();
      this.document.documentElement.dataset['theme'] = this.shown();
      try {
        if (isSeasonal(theme)) {
          localStorage.setItem(SEASONAL_KEY, theme);
        } else {
          localStorage.setItem(STORAGE_KEY, theme);
          localStorage.removeItem(SEASONAL_KEY);
        }
      } catch {
        // private window or blocked storage: the choice just lasts for this visit
      }
    });
  }

  private load(): ThemeName {
    try {
      if (this.season) {
        const key = `${this.season.name}Offered`; // the season (year it starts) in which it was already the default
        if (localStorage.getItem(key) !== String(this.season.year)) {
          localStorage.setItem(key, String(this.season.year));
          return this.season.name;
        }
        if (localStorage.getItem(SEASONAL_KEY) === this.season.name) return this.season.name;
      }
      const saved = themeName(localStorage.getItem(STORAGE_KEY));
      return isSeasonal(saved) ? themeName(null) : saved;
    } catch {
      return themeName(null);
    }
  }
}
