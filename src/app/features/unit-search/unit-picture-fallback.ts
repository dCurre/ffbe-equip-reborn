// shortcut: one placeholder for the few units with no picture, until theirs are added
const PLACEHOLDER = 'img/units/unit_ills_999999999.png';

/** On the `error` of a picture of a unit: the placeholder takes its place. */
export function showPlaceholder(event: Event): void {
  const image = event.target as HTMLImageElement;
  if (!image.src.endsWith(PLACEHOLDER)) image.src = PLACEHOLDER;
}
