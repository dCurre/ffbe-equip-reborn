import { afterNextRender, Component, ElementRef, inject, Injector, input, output, viewChild } from '@angular/core';
import { Button } from '../button/button';
import { Icon } from '../icon/icon';
import { STRINGS } from '../../../strings/en';

/**
 * The list of the results (an element with the `list` attribute) and the detail of the one picked (the rest of the
 * content) beside it; where there is room for one of the two only, the list, or the detail with a button back to it.
 * The width of the list follows `--columns`, the values it shows beside the names; `class="compact"` for a short
 * detail, which keeps its place beside the list on narrower screens.
 */
@Component({
  selector: 'app-split-view',
  imports: [Button, Icon],
  templateUrl: './split-view.html',
  styleUrl: './split-view.css',
})
export class SplitView {
  protected readonly t = STRINGS.splitView;
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** one was picked: where there is room for one of the two only, the detail takes the place of the list */
  readonly opened = input(false);
  /** back to the list (the page lets go of the one picked) */
  readonly back = output();
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('listBox');
  /** where the list was left */
  private listScroll = 0;

  /** To call when one is picked: where the detail takes the place of the list, it is shown from its top. */
  picking(): void {
    const scroll = window.scrollY;
    afterNextRender(
      () => {
        if (this.list().nativeElement.offsetParent !== null) return;
        this.listScroll = scroll;
        this.host.nativeElement.scrollIntoView();
      },
      { injector: this.injector },
    );
  }

  protected goBack(): void {
    this.back.emit();
    afterNextRender(() => window.scrollTo(0, this.listScroll), { injector: this.injector });
  }
}
