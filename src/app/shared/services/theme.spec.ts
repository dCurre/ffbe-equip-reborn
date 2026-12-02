import { readdirSync, readFileSync } from 'node:fs';
import { TestBed } from '@angular/core/testing';
import { Theme, themeName, THEMES } from './theme';

const read = (file: string) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

describe('Theme stylesheets', () => {
  it('define the same tokens in every theme', () => {
    const tokens = (name: string) => [...read(`src/themes/${name}.css`).matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]);
    for (const theme of THEMES) expect(tokens(theme.name)).toEqual(tokens(THEMES[0].name));
  });

  it('are the only ones that write colours', () => {
    const colour = /#[\da-f]{3,8}\b|\b(rgba?|hsla?)\(|(?<![-\w])(white|black|red|green|blue|gr[ae]y|brown|orange|yellow)(?![-\w])/i;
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
  beforeEach(() => localStorage.clear());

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
});
