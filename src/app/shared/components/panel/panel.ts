import { Component, input, model } from '@angular/core';
import { Button } from '../button/button';
import { Icon } from '../icon/icon';

/**
 * A box with a heading and a body (the old Bootstrap `panel panel-default`). The heading is the `heading` text, or
 * any element with the `panelHeading` attribute (for a `<h2>`, ...). With a `foldLabel` the body opens and closes.
 */
@Component({
  imports: [Button, Icon],
  selector: 'app-panel',
  templateUrl: './panel.html',
  styleUrl: './panel.css',
  host: { class: 'panel-box', '[class.foldable]': 'foldLabel()' },
})
export class Panel {
  readonly heading = input('');
  /** the name of the button that opens and closes the body: a panel without it is always open */
  readonly foldLabel = input('');
  readonly open = model(true);

  /** the whole heading opens and closes the panel too, but not over a control of its own */
  protected headingClicked(event: Event): void {
    if (this.foldLabel() && !(event.target as Element).closest('button, a, input, label')) this.open.set(!this.open());
  }
}
