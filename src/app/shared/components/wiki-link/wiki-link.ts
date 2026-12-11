import { Component, input } from '@angular/core';
import { wikiUrl } from '../../helpers/wiki';
import { Icon } from '../icon/icon';
import { OfflineBadge } from '../offline-badge/offline-badge';
import { STRINGS } from '../../../strings/en';

/** A name followed by the link to its wiki page (the old `toLink`):  */
@Component({
  selector: 'app-wiki-link',
  imports: [Icon, OfflineBadge],
  templateUrl: './wiki-link.html',
  styleUrl: './wiki-link.css',
})
export class WikiLink {
  protected readonly t = STRINGS.wikiLink;
  readonly name = input.required<string>();
  /** The wiki page when it is not the name. */
  readonly page = input<string>();
  /** The section of the page. */
  readonly anchor = input<string>();
  /** 'Offline': made by Elvlin for Exvius Offline, it has no page (a badge instead) */
  readonly server = input<string>();

  protected url(): string {
    return wikiUrl(this.page() ?? this.name(), this.anchor());
  }
}
