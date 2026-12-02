import { Component, HostListener, signal } from '@angular/core';
import { STRINGS } from '../../../strings/en';

/** A round button at the bottom right, shown once the page is scrolled down, that goes back to the top. */
@Component({
  selector: 'app-scroll-top',
  templateUrl: './scroll-top.html',
  styleUrl: './scroll-top.css',
})
export class ScrollTop {
  protected readonly t = STRINGS.scrollTop;
  protected readonly visible = signal(false);
  /** over the round button of a page on a phone: the switch between filters and results, or the Esper training board */
  protected readonly raised = signal(false);
  /** on a phone the button is hidden while going down: it would cover the buttons of the cards */
  protected readonly goingDown = signal(false);
  private lastY = 0;

  @HostListener('window:scroll')
  protected onScroll(): void {
    this.visible.set(window.scrollY > 100);
    this.goingDown.set(window.scrollY > this.lastY);
    this.lastY = window.scrollY;
    this.raised.set(!!document.querySelector('app-results-bar, app-esper-grid'));
  }

  protected scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}
