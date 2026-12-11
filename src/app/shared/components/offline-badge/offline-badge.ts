import { Component, inject, InjectionToken } from '@angular/core';
import { STRINGS } from '../../../strings/en';

/** false in a page that shows no badges (the Builder provides it): the name stays alone. */
export const OFFLINE_BADGE = new InjectionToken<boolean>('OFFLINE_BADGE', { factory: () => true });

/** The mark of what Elvlin made for Exvius Offline (`server: 'Offline'`): no official version has it, and no wiki page. */
@Component({
  selector: 'app-offline-badge',
  templateUrl: './offline-badge.html',
  styleUrl: './offline-badge.css',
})
export class OfflineBadge {
  protected readonly t = STRINGS.offlineBadge;
  protected readonly shown = inject(OFFLINE_BADGE);
}
