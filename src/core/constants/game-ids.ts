export const esperNameById = {
  '1': 'Siren',
  '2': 'Ifrit',
  '3': 'Shiva',
  '4': 'Carbuncle',
  '5': 'Diabolos',
  '6': 'Golem',
  '7': 'Ramuh',
  '8': 'Titan',
  '9': 'Tetra Sylphid',
  '10': 'Odin',
  '11': 'Lakshmi',
  '12': 'Leviathan',
  '13': 'Alexander',
  '14': 'Phoenix',
  '15': 'Bahamut',
  '16': 'Fenrir',
  '17': 'Anima',
  '18': 'Asura',
  '19': 'Kokuryu',
};

export const chainFamilySkillName = {
  BS: 'Bolting Strike',
  DR: 'Divine Ruination',
  AMoE: 'Absolute Mirror of Equity',
  Pd: 'Piledriver',
  QH: 'Quick Hit',
  OnS: 'Onion Slice',
  OcS: 'Octaslash',
  AR: 'Aureole Ray',
  GC: 'Graviton Cannon',
  SR: 'Stardust Ray',
  Cs: 'Chainsaw',
  KG: 'Kingsglaive',
  Tnd: 'Tornado',
  Fld: 'Flood',
  Frz: 'Freeze',
  CW: 'Chaos Wave',
  FB: 'Fatal Barrage',
  SoK: 'Sword of King',
  Dsd: 'Disorder',
  FP: 'Firm Punch',
  FE: 'Free Energy',
  MR: 'Meteor Rain',
  AZ: 'Absolute Zero',
  Ryu: 'Ryujin',
  CWA: 'Chaos Wave Awakened',
  AK: 'Avalanche Kick',
  BP: 'Blade Prison',
  TS: 'Torrential Slash',
  ExN: 'Extreme Nova',
};

export const importBoardConversion = [
  [0, 0],
  [-1, -1],
  [0, -1],
  [-1, 0],
  [1, 0],
  [0, 1],
  [1, 1],
  [-2, -2],
  [-1, -2],
  [0, -2],
  [-2, -1],
  [1, -1],
  [-2, 0],
  [2, 0],
  [-1, 1],
  [2, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [-3, -3],
  [-2, -3],
  [-1, -3],
  [0, -3],
  [-3, -2],
  [1, -2],
  [-3, -1],
  [2, -1],
  [-3, 0],
  [3, 0],
  [-2, 1],
  [3, 1],
  [-1, 2],
  [3, 2],
  [0, 3],
  [1, 3],
  [2, 3],
  [3, 3],
  [-4, -3],
  [1, -3],
  [-4, -2],
  [2, -2],
  [-4, -1],
  [3, -1],
  [-4, 0],
  [4, 0],
  [-3, 1],
  [4, 1],
  [-2, 2],
  [4, 2],
  [-1, 3],
  [4, 3],
  [-4, -4],
  [-3, -4],
  [-2, -4],
  [-1, -4],
  [0, -4],
  [0, 4],
  [1, 4],
  [2, 4],
  [3, 4],
  [4, 4],
];

/**
 * The nodes of the outer ring of the board (the Galvanite nodes), in the order a link of an Esper writes them after the bits
 * of `importBoardConversion` (an old link, shorter, has none of them).
 */
export const importBoardOuter = [
  [-1, 4],
  [-3, 2],
  [-4, 1],
  [-5, -1],
  [-5, -2],
  [-5, -4],
  [1, -4],
  [3, -2],
  [4, -1],
  [5, 1],
  [5, 2],
  [5, 4],
];

/**
 * The same nodes in the order of a save of the game: the bit of a node is its number in the game data minus one
 * (`summons_boards.json` of the datamine: node 20063 is the bit 62 of Ifrit), so the four Stat Break nodes come first.
 */
export const gameBoardOuter = [
  [-5, -4],
  [1, -4],
  [-1, 4],
  [5, 4],
  [-5, -2],
  [3, -2],
  [-5, -1],
  [4, -1],
  [-4, 1],
  [5, 1],
  [-3, 2],
  [5, 2],
];

/** FFBE Offline: the first 7 digits of the ids it added for copies of units the data has under their original id. */
const offlineIdPrefixes: Record<string, string> = {
  // the story units
  '8000001': '1000001',
  '8000002': '1000002',
  '8000003': '1000003',
  '8000004': '1000004',
  '8000005': '1000005',
  '8000006': '1000006',
  '8000007': '1000007',
  '8000100': '1000100', // Raegen
  '8000158': '1000158', // Awakened Rain
  // units of the Japan version
  '8100006': '3520002', // Careena
  '8100007': '3520001', // Val
  '8100009': '2080030', // Natural Charisma Laguna
  '8100010': '2080029', // SeeD Elite Squall
  '8100011': '2080031', // Inherited Sorceress Power Rinoa
  '8200055': '3120005', // Duran
  '8200066': '3120006', // Angela
};

/** The added ids whose last digits are not the ones of the original: NV and NV+ copy (a Brave Shift is never a copy). */
const offlineIds: Record<string, string> = {
  '891000000': '100045207', // Rain -Revenge of the Lost Nation-
  '891000001': '100045227',
  '891000002': '100045307', // Lasswell -Revenge of the Lost Nation-
  '891000003': '100045327',
  '891000004': '100045407', // Fina -Revenge of the Lost Nation-
  '891000005': '100045427',
  '891000006': '100045507', // Ashal
  '891000007': '100045527',
  '891000008': '100045607', // KOG -Revenge of the Lost Nation-
  '891000010': '100045627',
  '891000016': '203004607', // Light of Hope Onion Knight
  '891000018': '203004627',
  '891000024': '206003607', // Esper's Hidden Power Terra
  '891000025': '206003627',
  '891000034': '207003607', // Star Traveller Tifa
  '891000035': '207003627',
  '891000048': '213002007', // Defier of Fate Lightning
  '891000049': '213002027',
  '891000056': '317000207', // Traveler from the Blue Planet Claude
  '891000058': '317000227',
  '891000060': '317000307', // Girl with Healing Powers Rena
  '891000062': '317000327',
  '891000064': '317000407', // Innocent Inventor Precis
  '891000066': '317000427',
  '892000000': '206003707', // Traitor to the Empire Celes
  '892000002': '206003727',
  '892000004': '206004007', // Nameless Shadow
  '892000006': '206004027',
  '892000008': '207003407', // Cloud Journeying for Truth
  '892000009': '207003427',
  '892000024': '213002207', // Brave Dragoon Fang
  '892000026': '213002227',
  '892000030': '215003907', // Chosen King's Guide Lunafreya
  '892000032': '215003927',
  '892000040': '207003707', // Noble Descendant Red XIII
  '892000042': '207003727',
  '892000044': '100043407', // Neilikka -Esper of Destruction-
};

/** The original id of a unit id FFBE Offline added; any other id as it is. */
export const originalUnitId = (id: string): string => {
  const prefix = offlineIdPrefixes[id.slice(0, 7)];
  return offlineIds[id] ?? (prefix ? prefix + id.slice(7) : id);
};

export const categories = {
  '10000001': 'Fire',
  '10000002': 'Ice',
  '10000003': 'Lightning',
  '10000004': 'Water',
  '10000005': 'Wind',
  '10000006': 'Earth',
  '10000007': 'Light',
  '10000008': 'Dark',
  '20000001': 'Attacker',
  '20000002': 'Mage',
  '20000003': 'Physical Tank',
  '20000004': 'Magic Tank',
  '20000005': 'Healer',
  '20000006': 'Support',
  '20000007': 'Breaker',
  '30010001': 'FFI',
  '30010002': 'FFII',
  '30010003': 'FFIII',
  '30010004': 'FFIV',
  '30010005': 'FFV',
  '30010006': 'FFVI',
  '30010007': 'FFVII',
  '30010008': 'FFVIII',
  '30010009': 'FFIX',
  '30010010': 'FFX',
  '30010011': 'FFXI',
  '30010012': 'FFXII',
  '30010013': 'FFXIII',
  '30010014': 'FFXIV',
  '30010015': 'FFXV',
  '30011001': 'FFBE',
  '30011002': 'FFT',
  '30011003': 'FF TYPE-0',
  '30011012': 'Emblem of Roto',
  '30020001': 'Another World',
  '40000001': 'FFBE S1',
  '40000002': 'FFBE S2',
  '40000003': 'FFBE S3',
  '40000004': 'FFBE S4',
  '40000011': 'Bestowed Power',
  '40000012': 'Anniversary (JP)',
  '40000013': 'Dark Lineage',
  '40000014': 'Evocation',
  '40000015': 'Rewards',
  '40000016': 'Mana Series',
  '40000018': 'Blessing of the Crystals',
  '40000019': 'The Rebellion',
  '90000001': 'Clash of Wills',
};
// Ids of the adventurer materia (only the best one available is kept by the optimizer)
export const adventurerIds = ['1500000013', '1500000015', '1500000016', '1500000017', '1500000018'];
