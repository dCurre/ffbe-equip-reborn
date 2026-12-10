/** A deep copy through JSON, typed as the original: undefined fields are dropped and NaN becomes null, as the old site's copies did. */
export function jsonCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}
