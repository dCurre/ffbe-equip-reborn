import { Component, inject, input, output } from '@angular/core';
import { Alert } from '../alert/alert';
import { Button } from '../button/button';
import { Icon } from '../icon/icon';
import { LoadStatus } from '../load-status/load-status';
import { copyToClipboard } from '../../helpers/clipboard';
import { Toast } from '../../services/toast';
import { STRINGS } from '../../../strings/en';

/**
 * The bar across the top of a search page: the search box (projected, once the data is ready), the flags (the rest of
 * the content), the copy of the link and the filters on (a projected `app-active-filters`, on a line of its own).
 */
@Component({
  selector: 'app-search-bar',
  imports: [Alert, Button, Icon, LoadStatus],
  templateUrl: './search-bar.html',
  styleUrl: './search-bar.css',
})
export class SearchBar {
  protected readonly t = STRINGS.searchBar;
  private readonly toast = inject(Toast);
  readonly ready = input.required<boolean>();
  readonly failed = input(false);
  /** what could not be downloaded */
  readonly failedText = input.required<string>();
  /** the link is worth copying only once something is searched */
  readonly searched = input(false);
  /** the download failed and the user asks again */
  readonly retry = output();

  /** the filters are in the URL: the address of the page is the link */
  protected copyLink(): void {
    void copyToClipboard(window.location.href).then((ok) => ok && this.toast.show(this.t.copied));
  }
}
