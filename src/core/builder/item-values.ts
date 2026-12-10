import type { BuildItem, Slot } from './build-types.js';
/** A value an item gives for a path: a number or a range, such as `lbPerTurn`. */
type Range = { min: number; max: number };
type PathValue = number | Range;

/** The value of the field or dotted path (`evade.physical`, `killers|human.physical`), kept on the item under the path; a range gives its mean. */
export function getValue(item: BuildItem, valuePath: string, defaultValue = 0): number {
  const values = item as Partial<Record<string, PathValue>>;
  var value = values[valuePath];

  if (value === undefined) {
    if (valuePath.indexOf('.') > -1) {
      value = getValueFromPath(item, valuePath);
    } else {
      value = defaultValue;
    }
    values[valuePath] = value;
  }

  if (value && (value as Range).min && (value as Range).max) {
    value = ((value as Range).min + (value as Range).max) / 2;
  }

  return value as number;
}

export function getValueFromPath(item: BuildItem, valuePath: string): PathValue {
  var pathTokens = valuePath.split('.');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the path goes through any field of the game data
  var currentItem: any = item;
  for (var index = 0, len = pathTokens.length; index < len; index++) {
    if (currentItem[pathTokens[index]]) {
      currentItem = currentItem[pathTokens[index]];
    } else if (pathTokens[index].indexOf('|') > -1) {
      var tmpToken = pathTokens[index].split('|');
      var property = tmpToken[0];
      var name = tmpToken[1];
      if (currentItem[property]) {
        for (var listIndex = currentItem[property].length; listIndex--;) {
          if (currentItem[property][listIndex].name == name) {
            currentItem = currentItem[property][listIndex];
            break;
          }
        }
      } else {
        return 0;
      }
    } else {
      return 0;
    }
  }
  return currentItem;
}

export function isStackable(item: BuildItem) {
  return !(item.special && item.special.includes('notStackable'));
}

/**
 * The build without its "Any <type>" slots: they hold no item, so their type counts for nothing (weapon variance, dual wield,
 * conditions). `slots`: how many slots to look at from the first; the stats and the damage read the type of the hands only.
 */
export function withoutPlaceholders(build: Slot[], slots = build.length): Slot[] {
  for (let i = slots; i--; ) {
    if (build[i]?.placeHolder) return build.map((item) => (item?.placeHolder ? null : item));
  }
  return build;
}

export function isTwoHanded(item: BuildItem) {
  return item && item.special && item.special.includes('twoHanded');
}

export function hasDualWieldOrPartialDualWield(item: BuildItem) {
  return hasDualWield(item) || item.partialDualWield;
}

export function hasDualWield(item: BuildItem) {
  return item.special && item.special.includes('dualWield');
}
