/** Icons of the data are files of `img/items/`; a few (the Esper's evocation) are already a path. */
export const iconSrc = (icon: string | undefined): string =>
  icon?.startsWith('img/') ? icon : `img/items/${icon}`;
