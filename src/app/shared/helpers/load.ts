import { WritableSignal } from '@angular/core';

/** Starts the download of a page: `failed` is on while the last try failed, and off again at each new try. */
export function runLoad(failed: WritableSignal<boolean>, start: () => Promise<void>): void {
  failed.set(false);
  start().catch((error) => {
    console.error(error);
    failed.set(true);
  });
}
