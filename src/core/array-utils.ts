/** True if the two arrays share at least one value. */
export function matches<T>(array1: readonly T[] | null | undefined, array2: readonly T[]): boolean {
  return Array.from(array1 ?? []).some((value) => array2.includes(value));
}

/** True if array1 contains every value of array2. */
export function includeAll<T>(array1: readonly T[], array2: readonly T[] | null | undefined): boolean {
  return Array.from(array2 ?? []).every((value) => array1.includes(value));
}
