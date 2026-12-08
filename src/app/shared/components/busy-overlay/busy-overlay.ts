import { Component, input } from '@angular/core';

/**
 * A layer over the page with a wait cursor, to block the clicks during a long operation: `@if (busy()) { <app-busy-overlay /> }`.
 * With a `message` the page is darkened and a spinner with the message shows in the center, after a short delay (a quick load does not flash).
 */
@Component({
  selector: 'app-busy-overlay',
  templateUrl: './busy-overlay.html',
  styleUrl: './busy-overlay.css',
  host: { '[class.loading]': '!!message()' },
})
export class BusyOverlay {
  readonly message = input('');
}
