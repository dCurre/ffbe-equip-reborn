import { Component, ElementRef, inject, input, signal } from '@angular/core';
import { Button } from '../../shared/components/button/button';
import { Alert } from '../../shared/components/alert/alert';
import { Modal } from '../../shared/components/modal/modal';
import { Icon } from '../../shared/components/icon/icon';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';
import { GoogleDrive } from '../../shared/services/google-drive';
import { Inventory } from '../../shared/services/inventory';
import { Language, LANGUAGES, ServerContext } from '../../shared/services/server-context';
import { Theme, themeName, THEMES } from '../../shared/services/theme';
import { STRINGS } from '../../strings/en';
import { KO_FI_URL } from '../site-footer/site-footer';

export type BannerName =
  'Sakura' | 'Lasswell' | 'Jake' | 'Rain' | 'Nichol' | 'Lid' | 'Fina' | 'MogChocobo' | 'Charlotte' | 'Sol';

/** Vertical position of each flag in the `img/icons/languages.png` sprite (16px tall flags). */
const FLAG_POSITION: Record<Language, number> = { en: -596, zh: -1156, ko: -820, fr: -660, de: -564, es: -612 };

const MENU = [
  { path: '/', label: STRINGS.siteHeader.home },
  { path: '/builder', label: STRINGS.siteHeader.unitBuilder },
  { path: '/encyclopedia', label: STRINGS.siteHeader.encyclopedia },
  { path: '/unitSearch', label: STRINGS.siteHeader.unitSearch },
  { path: '/events', label: STRINGS.siteHeader.events },
  { path: '/inventory', label: STRINGS.siteHeader.myInventory },
  { path: '/units', label: STRINGS.siteHeader.myUnits },
  { path: '/espers', label: STRINGS.siteHeader.myEspers },
  { path: '/data-import', label: STRINGS.siteHeader.dataImport },
  { path: '/contribute', label: STRINGS.siteHeader.contribute },
];

/** Page title, menu, login status, theme, language buttons: the old `layout.js` header. */
@Component({
  selector: 'app-site-header',
  imports: [Alert, RouterLink, RouterLinkActive, Button, Icon, Modal],
  templateUrl: './site-header.html',
  styleUrl: './site-header.css',
  host: { '(document:pointerdown)': 'outsideMenu($event)', '(document:keydown.escape)': 'escapeMenu()' },
})
export class SiteHeader {
  protected readonly t = STRINGS.siteHeader;
  readonly title = input.required<string>();
  readonly banner = input.required<BannerName>();

  protected readonly koFiUrl = KO_FI_URL;
  protected readonly menu = MENU;
  /** the page alone marks its link: the tab or the row opened in it adds parameters to the address */
  protected readonly activeOptions: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
  protected readonly themes = THEMES;
  protected readonly languages = LANGUAGES;
  protected readonly serverContext = inject(ServerContext);
  protected readonly theme = inject(Theme);
  private readonly drive = inject(GoogleDrive);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly inventory = inject(Inventory);

  protected readonly loggedIn = this.drive.loggedIn;
  protected readonly menuOpen = signal(false);
  protected readonly loginError = signal('');
  protected readonly loginOpen = signal(false);

  protected flagPosition(language: Language): string {
    return `0 ${FLAG_POSITION[language]}px`;
  }

  protected chooseTheme(event: Event): void {
    this.theme.current.set(themeName((event.target as HTMLSelectElement).value));
  }

  protected outsideMenu(event: Event): void {
    if (!this.element.querySelector('.mobile')?.contains(event.target as Node)) this.menuOpen.set(false);
  }

  /** The focus goes back to the menu button: the link that had it is gone. */
  protected escapeMenu(): void {
    if (!this.menuOpen()) return;
    this.menuOpen.set(false);
    this.element.querySelector<HTMLElement>('.mobile button')?.focus();
  }

  protected openLoginDialog(): void {
    this.loginError.set('');
    this.loginOpen.set(true);
  }

  /** Runs inside the click, so the browser allows the Google login popup; the page reloads to load the user data. */
  protected login(): void {
    this.drive.login().then(
      () => window.location.reload(),
      (error: Error) => this.loginError.set(error.message),
    );
  }

  protected logout(): void {
    this.drive.logout();
    window.location.reload();
  }
}
