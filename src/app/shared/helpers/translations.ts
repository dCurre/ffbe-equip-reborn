/**
 * The translation files (`data_<lang>.json`, `units_<lang>.json`) hold only the texts a language changes; the numbers
 * are in the English files. These lay the texts over a copy of what they change (the English data stays as it was:
 * it is kept in memory for the other pages).
 */

/** `data_<lang>.json`: the item names by id, and the special lines by their English text */
export interface ItemTranslations {
  names: Readonly<Record<string, string>>;
  texts: Readonly<Record<string, string>>;
}

/** `units_<lang>.json`: by unit id, its `name` and the names of its forms (`6_form`, ...) */
export type UnitTranslations = Readonly<Record<string, Readonly<Record<string, string>>>>;

export interface TranslatableItem {
  id: string;
  name: string;
  special?: string[];
  wikiEntry?: string;
}

export function translateItems<T extends TranslatableItem>(items: readonly T[], translations: ItemTranslations): T[] {
  const { names, texts } = translations;
  return items.map((item) => {
    const name = names[item.id];
    const special = item.special?.some((line) => line in texts);
    if (name === undefined && !special) return item;
    const copy = { ...item };
    if (name !== undefined) {
      copy.name = name;
      // the wiki is English: its page keeps the English name
      copy.wikiEntry = item.wikiEntry ?? item.name;
    }
    if (special) copy.special = item.special!.map((line) => texts[line] ?? line);
    return copy;
  });
}

export function translateUnits<T extends { name: string }>(
  units: Readonly<Record<string, T>>,
  translations: UnitTranslations,
): Record<string, T> {
  const result: Record<string, T> = { ...units };
  for (const [id, names] of Object.entries(translations)) {
    const unit = units[id] as T & Record<string, { name: string } | undefined>;
    if (!unit) continue;
    const copy: Record<string, unknown> = { ...unit };
    for (const [key, name] of Object.entries(names)) {
      if (key === 'name') {
        copy['name'] = name;
        copy['wikiEntry'] = (unit as { wikiEntry?: string }).wikiEntry ?? unit.name;
      } else {
        const form = unit[key] as { name: string; wikiEntry?: string } | undefined;
        if (form) copy[key] = { ...form, name, wikiEntry: form.wikiEntry ?? form.name };
      }
    }
    result[id] = copy as T;
  }
  return result;
}
