import { DOCUMENT } from '@angular/common';
import { effect, inject, Injectable, signal } from '@angular/core';
import { STRINGS } from '../../strings/en';

/** The themes of the site: each has its variables in `src/themes/<name>.css`, and switching is only a switch of those. */
export const THEMES = [
  { name: 'light', label: STRINGS.siteHeader.light },
  { name: 'dark', label: STRINGS.siteHeader.dark },
] as const;

export type ThemeName = (typeof THEMES)[number]['name'];

/** The theme with this name; the default one for a name that is missing or of no theme. */
export const themeName = (value: string | null): ThemeName =>
  THEMES.find((theme) => theme.name === value)?.name ?? 'dark';

const STORAGE_KEY = 'theme'; // same key as the old site, so the saved choice carries over

/** The theme in use: dark by default, saved in localStorage, applied as the `data-theme` attribute of `<html>`. */
@Injectable({ providedIn: 'root' })
export class Theme {
  private readonly document = inject(DOCUMENT);
  readonly current = signal<ThemeName>(this.load());
  /** A page that is always shown in one theme (without changing the saved choice). */
  readonly forced = signal<ThemeName | null>(null);

  constructor() {
    effect(() => {
      const theme = this.current();
      this.document.documentElement.dataset['theme'] = this.forced() ?? theme;
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch {
        // private window or blocked storage: the choice just lasts for this visit
      }
    });
  }

  private load(): ThemeName {
    try {
      return themeName(localStorage.getItem(STORAGE_KEY));
    } catch {
      return themeName(null);
    }
  }
}
