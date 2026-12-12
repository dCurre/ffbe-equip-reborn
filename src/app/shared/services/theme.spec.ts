import { readdirSync, readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { seasonOf, Theme, themeName, THEMES } from './theme';

const read = (file: string) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('Theme stylesheets', () => {
  it('define the same tokens in every theme', () => {
    const tokens = (name: string) => [...read(`src/themes/${name}.css`).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
    for (const theme of THEMES) expect(tokens(theme.name)).toEqual(tokens(THEMES[0].name));
  });

  it('are the only ones that write colours', () => {
    const colour =
      /#[\da-f]{3,8}\b|\b(rgba?|hsla?)\(|(?<![-\w])(white|black|red|green|blue|gr[ae]y|brown|orange|yellow)(?![-\w])/i;
    const found = (readdirSync('src', { recursive: true }) as string[])
      .filter((file) => file.endsWith('.css') && !file.startsWith('themes'))
      .flatMap((file) =>
        [...read(`src/${file}`).matchAll(/[-\w]+\s*:([^;{}]+)[;}]/g)]
          .map((m) => m[1].replace(/(url|var)\([^)]*\)/g, ''))
          .filter((value) => colour.test(value))
          .map((value) => `${file}: ${value.trim()}`),
      );
    expect(found).toEqual([]);
  });
});

describe('Theme', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 5, 15)); // out of every season
  });
  afterEach(() => vi.useRealTimers());

  it('is dark by default and applies the choice to <html>, saving it', () => {
    const theme = TestBed.inject(Theme);
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    theme.current.set('light');
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light');
  });

  it('keeps a saved theme and takes the default one for an unknown name', () => {
    expect(themeName('light')).toBe('light');
    expect(themeName('removed-theme')).toBe('dark');
    expect(themeName(null)).toBe('dark');
  });

  it('shows a forced theme without changing the saved choice', () => {
    const theme = TestBed.inject(Theme);
    theme.forced.set('light');
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('theme')).toBe('dark');
    theme.forced.set(null);
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  describe('in the Christmas season', () => {
    beforeEach(() => vi.setSystemTime(new Date(2026, 11, 20)));

    it('is the default of the first visit only: the later choice of the user stays', () => {
      const first = TestBed.inject(Theme);
      expect(first.current()).toBe('christmas');
      expect(first.available.map((t) => t.name)).toContain('christmas');
      first.current.set('light');
      TestBed.tick();
      TestBed.resetTestingModule();
      expect(TestBed.inject(Theme).current()).toBe('light');
    });

    it('overrides a theme saved before the season, once', () => {
      localStorage.setItem('theme', 'dark');
      expect(TestBed.inject(Theme).current()).toBe('christmas');
    });
  });

  it('does not offer Christmas out of its season and drops it if it was saved', () => {
    localStorage.setItem('theme', 'christmas');
    const theme = TestBed.inject(Theme);
    expect(theme.current()).toBe('dark');
    expect(theme.available.map((t) => t.name)).not.toContain('christmas');
  });

  it('offers in October the Halloween theme only, as the default of the first visit', () => {
    vi.setSystemTime(new Date(2026, 9, 31));
    localStorage.setItem('christmasOffered', '2025');
    const theme = TestBed.inject(Theme);
    expect(theme.current()).toBe('halloween');
    expect(theme.bannerFolder()).toBe('halloween');
    expect(theme.available.map((t) => t.name)).toEqual(['light', 'dark', 'halloween']);
  });

  it('gives back the theme chosen before the season when it ends', () => {
    localStorage.setItem('theme', 'light');
    const visit = (month: number, day: number) => {
      TestBed.resetTestingModule();
      vi.setSystemTime(new Date(2026, month - 1, day));
      const theme = TestBed.inject(Theme).current();
      TestBed.tick();
      return theme;
    };
    expect(visit(10, 20)).toBe('halloween');
    expect(visit(10, 25)).toBe('halloween');
    expect(visit(11, 10)).toBe('light');
  });

  it('has its seasons from 15 October to 2 November and from 1 December to 6 January', () => {
    const at = (year: number, month: number, day: number) => seasonOf(new Date(year, month - 1, day));
    expect(at(2026, 10, 14)).toBeNull();
    expect(at(2026, 10, 15)).toEqual({ name: 'halloween', year: 2026 });
    expect(at(2026, 11, 2)).toEqual({ name: 'halloween', year: 2026 });
    expect(at(2026, 11, 3)).toBeNull();
    expect(at(2026, 11, 30)).toBeNull();
    expect(at(2026, 12, 1)).toEqual({ name: 'christmas', year: 2026 });
    expect(at(2027, 1, 6)).toEqual({ name: 'christmas', year: 2026 });
    expect(at(2027, 1, 7)).toBeNull();
  });
});
