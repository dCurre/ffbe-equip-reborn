import { Component, input } from '@angular/core';
import { STRINGS } from '../../../strings/en';

/** The values of a skill or an item before its rework, under the current ones; nothing when it was never reworked. */
@Component({
  selector: 'app-legacy',
  templateUrl: './legacy.html',
  styleUrl: './legacy.css',
})
export class LegacyNote {
  protected readonly t = STRINGS.legacy;
  readonly lines = input.required<readonly string[]>();
}
