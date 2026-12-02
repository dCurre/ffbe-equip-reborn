import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PageColumn } from '../../layout/page-column/page-column';
import { PageContent } from '../../layout/page-content/page-content';
import { Panel } from '../../shared/components/panel/panel';
import { ServerContext } from '../../shared/services/server-context';
import { STRINGS } from '../../strings/en';

/** The privacy policy: what the site stores in the browser and on its service, and what the Google login gives access to. */
@Component({
  selector: 'app-privacy',
  imports: [RouterLink, PageColumn, PageContent, Panel],
  templateUrl: './privacy.html',
  styleUrl: './privacy.css',
})
export class Privacy {
  protected readonly t = STRINGS.privacy;
  protected readonly serverContext = inject(ServerContext);

  constructor() {
    // the router keeps the scroll position: from the footer of a long page the policy would open halfway down
    window.scrollTo(0, 0);
  }
}
