import { afterRenderEffect, Component, ElementRef, inject, input, output } from '@angular/core';
import { EsperInfo, OwnedEsper } from '../esper-model';
import { Icon } from '../../../shared/components/icon/icon';
import { STRINGS } from '../../../strings/en';
import { esperIcon } from '../../../game/helpers/esper-icon';

/** One tab per Esper, with the picture of the Esper (dimmed when it is not owned), and the tab of the stats of all of them. */
@Component({
  imports: [Icon],
  selector: 'app-esper-tabs',
  templateUrl: './esper-tabs.html',
  styleUrl: './esper-tabs.css',
})
export class EsperTabs {
  protected readonly t = STRINGS.esperTabs;
  readonly espers = input.required<EsperInfo[]>();
  readonly owned = input.required<Record<string, OwnedEsper>>();
  readonly tab = input.required<string>();
  readonly selected = output<string>();

  protected readonly icon = esperIcon;

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    // the tabs do not all fit a narrow screen: the one of the Esper opened from the table is scrolled into view
    afterRenderEffect(() => {
      this.tab();
      const active = host.nativeElement.querySelector('.scroller li.active');
      active?.scrollIntoView?.({ block: 'nearest', inline: 'center' }); // `?.`: jsdom has no scrollIntoView
    });
  }
}
