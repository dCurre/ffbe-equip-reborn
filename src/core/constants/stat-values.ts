export const percentValues: Record<string, `${string}%`> = {
  hp: 'hp%',
  mp: 'mp%',
  atk: 'atk%',
  def: 'def%',
  mag: 'mag%',
  spr: 'spr%',
};
export const goalValuesCaract: Record<string, { statsToMaximize: string[]; type: string; multicast?: boolean }> = {
  physicalDamage: { statsToMaximize: ['atk'], type: 'physical' },
  magicalDamage: { statsToMaximize: ['mag'], type: 'magical' },
  hybridDamage: { statsToMaximize: ['atk', 'mag'], type: 'physical' },
  jumpDamage: { statsToMaximize: ['atk'], type: 'physical' },
  magDamageWithPhysicalMechanism: { statsToMaximize: ['mag'], type: 'physical' },
  sprDamageWithPhysicalMechanism: { statsToMaximize: ['spr'], type: 'physical' },
  defDamageWithPhysicalMechanism: { statsToMaximize: ['def'], type: 'physical' },
  atkDamageWithMagicalMechanism: { statsToMaximize: ['atk'], type: 'magical' },
  sprDamageWithMagicalMechanism: { statsToMaximize: ['spr'], type: 'magical' },
  atkDamageWithFixedMechanism: { statsToMaximize: ['atk'], type: 'none' },
  physicalDamageMultiCast: { statsToMaximize: ['atk'], type: 'physical', multicast: true },
  magDamageWithPhysicalMechanismMultiCast: { statsToMaximize: ['mag'], type: 'physical', multicast: true },
  sprDamageWithPhysicalMechanismMultiCast: { statsToMaximize: ['spr'], type: 'physical', multicast: true },
  defDamageWithPhysicalMechanismMultiCast: { statsToMaximize: ['def'], type: 'physical', multicast: true },
  atkDamageWithMagicalMechanismMultiCast: { statsToMaximize: ['atk'], type: 'magical', multicast: true },
  fixedDamageWithPhysicalMechanism: { statsToMaximize: [], type: 'physical' },
  'summonerSkillMAG/SPRMechanism': { statsToMaximize: ['mag', 'spr'], type: 'none' },
  summonerSkillMAGMechanism: { statsToMaximize: ['mag'], type: 'none' },
  summonerSkillSPRMechanism: { statsToMaximize: ['spr'], type: 'none' },
  mpMagPhysicalDamage: { statsToMaximize: ['mp', 'mag'], type: 'physical' },
  mpMagMagicalDamage: { statsToMaximize: ['mp', 'mag'], type: 'magical' },
  mpSprPhysicalDamage: { statsToMaximize: ['mp', 'spr'], type: 'physical' },
  mpSprMagicalDamage: { statsToMaximize: ['mp', 'spr'], type: 'magical' },
};

/** The stat pots a unit can take in the game, the same for every unit (the door raises them by `MAX_POTS`). */
export const UNIT_POTS: Record<string, number> = { hp: 900, mp: 150, atk: 65, def: 65, mag: 65, spr: 65 };
