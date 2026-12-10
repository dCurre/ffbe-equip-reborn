/** Reading values a user can change (a link, the browser storage): a value of another kind is left out. */

export const texts = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** The texts of a list, or the fallback when the value is not a list. */
export const textsOr = (value: unknown, fallback: string[]): string[] =>
  Array.isArray(value) ? texts(value) : fallback;

export const text = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

export const finite = (value: unknown): number | undefined => (Number.isFinite(value) ? (value as number) : undefined);

export const bool = (value: unknown): boolean | undefined => (typeof value === 'boolean' ? value : undefined);

/** The fields of an object; anything else (a list, a text, null) has none. */
export const fields = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
