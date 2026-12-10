/** The six stats of a unit. */
export type BaseStat = 'hp' | 'mp' | 'atk' | 'def' | 'mag' | 'spr';
export const baseStats: BaseStat[] = ['hp', 'mp', 'atk', 'def', 'mag', 'spr'];
/** Whether the name is one of the six stats of a unit. */
export const isBaseStat = (stat: string): stat is BaseStat => (baseStats as string[]).includes(stat);
export const elementList = ['fire', 'ice', 'lightning', 'water', 'wind', 'earth', 'light', 'dark'];
export const ailmentList = [
  'poison',
  'blind',
  'sleep',
  'silence',
  'paralysis',
  'confuse',
  'disease',
  'petrification',
  'death',
  'charm',
  'stop',
];
export const ailmentListWithoutDeath = [
  'poison',
  'blind',
  'sleep',
  'silence',
  'paralysis',
  'confuse',
  'disease',
  'petrification',
];
export const disablingAilmentList = ['sleep', 'paralysis', 'confuse', 'petrification'];
export const killerList = [
  'aquatic',
  'beast',
  'bird',
  'bug',
  'demon',
  'dragon',
  'human',
  'machine',
  'plant',
  'undead',
  'stone',
  'spirit',
];
export const racialMitigationList = [
  'aquatic',
  'beast',
  'bird',
  'bug',
  'demon',
  'dragon',
  'human',
  'machine',
  'plant',
  'undead',
  'stone',
  'spirit',
];
