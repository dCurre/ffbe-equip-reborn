import { signal } from '@angular/core';

/** The filter panels opened or closed by hand, by their key; the others stay as their default says. */
export class Folds {
  private readonly folds = signal<Record<string, boolean>>({});

  isOpen(key: string, byDefault: boolean): boolean {
    return this.folds()[key] ?? byDefault;
  }

  setOpen(key: string, open: boolean): void {
    this.folds.update((folds) => ({ ...folds, [key]: open }));
  }
}
