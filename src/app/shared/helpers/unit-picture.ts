import type { Rarity } from '../../../core/constants/unit-restrictions';

/** The ids Japan gave to another unit (`ownUnit` in tools/jpUnitNames.json): their `jp-` entry has its own pictures. */
const OWN_PICTURE = /^jp-40101(42|43|45|46)/;

/** The id of the pictures of a unit: a Japan version (`jp-<id>`) has the ones of the unit it is a version of. */
export const pictureId = (id: string): string => (OWN_PICTURE.test(id) ? id : id.replace(/^jp-/, ''));

// shortcut: the rarity pictures the site does not have, listed by hand (the spec finds the new ones) until they are added
const MISSING = new Set([
  '100026706', '100026707', '100026806', '100026905', '100027006', '100027007', '318000206', '318000207',
]);
// the 7* picture id of these units is the one of a Japan unit: their own 7* pictures are saved as `<id>-7`
const INSTEAD = new Map([
  ['401008507', '401008505-7'], // Kaito (Yoshikiri [JP])
  ['401008607', '401008605-7'], // Godrea (Starlight Elena [JP])
  ['401008707', '401008705-7'], // Emperor Foo (Ibara [JP])
]);

/**
 * The picture id of a unit at a rarity. An NV unit that was not born NV (its id does not end with 7) has the `17` one.
 * A missing picture gives the one of the unit id.
 */
export function rarityPictureId(id: string, rarity: Rarity | number): string {
  const own = pictureId(id);
  const wanted = rarity !== 'NV' ? `${own.slice(0, -1)}${rarity}` : own.endsWith('7') ? own : `${own.slice(0, -2)}17`;
  return (wanted !== own && INSTEAD.get(wanted)) || (MISSING.has(wanted) ? own : wanted);
}
