import { afterNextRender, Component, inject, Injector, input, model } from '@angular/core';
import { Button } from '../button/button';
import { STRINGS } from '../../../strings/en';

/** On a phone only the filters or the results are shown: a bar at the bottom switches and says how many there are. */
@Component({
  selector: 'app-results-bar',
  imports: [Button],
  templateUrl: './results-bar.html',
  styleUrl: './results-bar.css',
})
export class ResultsBar {
  protected readonly t = STRINGS.resultsBar;
  readonly showingResults = model(false);
  /** left out while nothing is searched */
  readonly count = input<number>();
  /** how many filters are on */
  readonly filters = input(0);
  private readonly injector = inject(Injector);
  /** where the filters were left */
  private filtersScroll = 0;

  protected toggle(): void {
    const back = this.showingResults();
    if (!back) this.filtersScroll = window.scrollY;
    this.showingResults.set(!back);
    // after the other view is drawn: the page may be too short before
    afterNextRender(() => window.scrollTo(0, back ? this.filtersScroll : 0), { injector: this.injector });
  }
}
