import { inject, Injectable } from '@angular/core';
import {
  ItemTranslations,
  TranslatableItem,
  translateItems,
  translateUnits,
  UnitTranslations,
} from '../helpers/translations';
import { STRINGS } from '../../strings/en';
import { ServerContext } from './server-context';
import { Toast } from './toast';

/** The merged Global and Japan data. */
const DATA_FOLDER = 'ALL';

/** A download is announced only when it is slow (the old site showed "Downloading ..." after 300 ms). */
const SLOW_AFTER_MS = 300;

/** The game data JSON files (`ALL/data.json`, `ALL/units.json`, ...), loaded with `fetch` and kept in memory per URL. */
@Injectable({ providedIn: 'root' })
export class StaticData {
  private readonly serverContext = inject(ServerContext);
  private readonly toast = inject(Toast);
  private readonly cache = new Map<string, Promise<unknown>>();

  /**
   * `localized` data (`data`, `units`, `unitsWithPassives`, `unitsWithSkill`) gets the texts of the language of the page from
   * `data_<lang>.json` or `units_<lang>.json`, which hold only the translations (see `translations.ts`).
   */
  get<T>(name: string, localized = false): Promise<T> {
    const language = this.serverContext.language();
    if (!localized || language === 'en') return this.file<T>(`${DATA_FOLDER}/${name}.json`);
    // the English data with the texts of the language over it: the unit files share one translation file
    const key = `${DATA_FOLDER}/${name} ${language}`;
    let result = this.cache.get(key) as Promise<T> | undefined;
    if (!result) {
      const translations = `${DATA_FOLDER}/${name === 'data' ? 'data' : 'units'}_${language}.json`;
      result = Promise.all([this.get<unknown>(name), this.file<unknown>(translations)]).then(([data, texts]) =>
        name === 'data'
          ? (translateItems(data as TranslatableItem[], texts as ItemTranslations) as T)
          : (translateUnits(data as Record<string, { name: string }>, texts as UnitTranslations) as T),
      );
      this.cache.set(key, result);
      result.catch(() => this.cache.delete(key));
    }
    return result;
  }

  private file<T>(url: string): Promise<T> {
    let result = this.cache.get(url) as Promise<T> | undefined;
    if (!result) {
      result = this.download<T>(url);
      this.cache.set(url, result);
    }
    return result;
  }

  private async download<T>(url: string): Promise<T> {
    const timer = setTimeout(() => this.toast.show(`${STRINGS.app.downloading} ${url}`, 'warn'), SLOW_AFTER_MS);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(STRINGS.staticData.cannotDownload(url, response.status));
      return (await response.json()) as T;
    } catch (error) {
      this.cache.delete(url); // a failed download must be retried, not remembered
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}
