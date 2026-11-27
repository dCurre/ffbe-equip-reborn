import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ServerContext } from '../../services/server-context';
import { Icon, IconName } from '../icon/icon';

/** A link with an icon above the collections, to a page of the site. The text hides on a phone. */
@Component({
  selector: 'app-action-link',
  imports: [Icon, RouterLink],
  templateUrl: './action-link.html',
  styleUrl: './action-link.css',
})
export class ActionLink {
  readonly icon = input.required<IconName>();
  readonly label = input.required<string>();
  /** A page of the site, such as `/data-import`: the server stays chosen. */
  readonly route = input.required<string>();
  protected readonly serverContext = inject(ServerContext);
}
