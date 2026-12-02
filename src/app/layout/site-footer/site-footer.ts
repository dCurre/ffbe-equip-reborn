import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Button } from '../../shared/components/button/button';
import { Icon } from '../../shared/components/icon/icon';
import { ServerContext } from '../../shared/services/server-context';
import { STRINGS } from '../../strings/en';

/** The page where the site is supported (Ko-fi). */
export const KO_FI_URL = 'https://ko-fi.com/dcapps';

@Component({
  selector: 'app-site-footer',
  imports: [RouterLink, Button, Icon],
  templateUrl: './site-footer.html',
  styleUrl: './site-footer.css',
})
export class SiteFooter {
  protected readonly t = STRINGS.footer;
  protected readonly koFiUrl = KO_FI_URL;
  protected readonly serverContext = inject(ServerContext);
}
