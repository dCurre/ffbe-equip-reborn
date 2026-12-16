// Builds `public/ALL/dungeonMonsters.json`: the monsters of every mission of `events.json` and of `storyChapters.json`
// (run `events.mjs` first).
// The best source wins, and each monster says which one it comes from (`source`):
//   1. `datamine` / `datamineJp`: the gist of aEnigmatic about the mission (Global values; Japan when there is no other);
//   2. `table`: the Japan battle tables of Elvlin;
//   3. the battles rebuilt by Elvlin (`event_encounters.json`) give only the names: their stats are those of another
//      monster, so they are looked for by name and HP in the gists, the tables and the wiki boss boxes (`wiki`);
//      `wikiResists` has only the resistances, `unknown` nothing but name, races and the published HP.
// A Global monster (`datamine`) the Japan tables of its mission give other values also has them, in `jp`.
// Missing stats are null: no made up number is written.
import assert from 'node:assert';
import fs from 'node:fs';
import {
  AILMENTS,
  ELEMENTS,
  firstPlaceHp,
  monsterResistances,
  parseGist,
  parseGistWaves,
  passiveEffects,
  parseInfoboxes,
  wikiSections,
} from './parsers.mjs';
import {
  FARPLANE_TRIALS,
  json,
  PERMANENT_TRIALS,
  published,
  slug,
  text,
  trialPage,
  tsv,
  WIKI_HP,
  WIKI_TRIALS,
  ndjson,
} from './sources.mjs';

const RACES = [
  ,
  'beast',
  'bird',
  'aquatic',
  'demon',
  'human',
  'machine',
  'dragon',
  'spirit',
  'bug',
  'stone',
  'plant',
  'undead',
];
const ELEMENT_NAMES = ['fire', 'ice', 'lightning', 'water', 'wind', 'earth', 'light', 'dark', 'noElement'];
const AILMENT_ICONS = ['poison', 'blind', 'sleep', 'silence', 'paralysis', 'confuse', 'disease', 'petrification'];
const STATS = ['atk', 'def', 'mag', 'spr'];
const readPublished = (name) => JSON.parse(fs.readFileSync(published(name), 'utf8'));
// the events and stages this script makes (the stages have negative ids) are made again at every run
const events = readPublished('events').filter((e) => e.match !== 'builderList');
for (const e of events) if (e.dungeons) e.dungeons = e.dungeons.filter((d) => d.id >= 0);

const names = json('aenigmatic/MST_MONSTER_NAME.json');
const battleNames = json('elvlin/battle_names.json');
const parts = new Map(tsv('elvlin/F_MONSTER_PARTS_MST.tsv').map((c) => [c[0], c]));
const encounters = json('elvlin/event_encounters.json').missions;
const encounterFields = (() => {
  const head = text('elvlin/F_MONSTER_PARTS_MST.tsv').split('\n')[0];
  return JSON.parse(head.slice(head.indexOf('{'))).fields;
})();
// the events Elvlin made for Exvius Offline: their battles in `event_encounters.json` are the original ones
const offlineMissions = new Set(
  events.filter((e) => e.offline).flatMap((e) => (e.dungeons ?? []).flatMap((d) => d.missions.map((m) => m.id))),
);
const offlineWaves = (mission) =>
  new Set(encounters[mission].bundle.an6TB4WS.filter((r) => r.gou39JeI === '2').map((r) => r['6v7y3QcJ'])).size;

// the newest client texts: English for most of the monsters of the Japan-only events
const clientNames = new Map(ndjson('pack/F_TEXT_MONSTER_NAME.ndjson').map((r) => [r.key.split('_').pop(), r.v[0]]));
const japanese = (name) => /[぀-ヿ一-龯]/.test(name ?? '');
const english = (id) => [names[id]?.[0], clientNames.get(id)].find((n) => n && !japanese(n));
/** The English name of a monster part; a later part without its own name is "Name (part N)". */
function englishPartName(row) {
  const own = english(row[0]);
  if (own) return own;
  const group = english(row[0].slice(0, -2)) || (battleNames.monsters || battleNames)[`monster${row[0]}`];
  return group && (+row[1] > 1 ? `${group} (part ${row[1]})` : group);
}
// a part with only its Japanese name (column 2) takes the English name of most (3/4) of the other parts of that name
const byJapanese = new Map();
for (const row of parts.values()) {
  const name = englishPartName(row);
  if (!name || !row[2]) continue;
  const counts = byJapanese.get(row[2]) ?? byJapanese.set(row[2], new Map()).get(row[2]);
  counts.set(name, (counts.get(name) ?? 0) + 1);
}
function sameJapaneseName(japaneseName) {
  const counts = [...(byJapanese.get(japaneseName) ?? [])].sort((a, b) => b[1] - a[1]);
  const total = counts.reduce((sum, [, n]) => sum + n, 0);
  return counts.length && counts[0][1] * 4 >= total * 3 ? counts[0][0] : null;
}
/** The English name, else the Japanese one (the owner's choice for the Japan-only events). */
function partName(row) {
  return englishPartName(row) || sameJapaneseName(row[2]) || row[2] || null;
}

// --- traits ---
/** The traits of a monster (the shape of `app-monster-traits`) from the percents of each element, status and break. */
function traits({
  elements = [],
  absorb = [],
  ailments = [],
  breakable = [],
  partialBreak = [],
  immune = [],
  notes = [],
}) {
  const out = {};
  const absorbed = [...new Set([...absorb, ...ELEMENT_NAMES.filter((_, i) => elements[i] > 100)])];
  const pick = (test) =>
    ELEMENT_NAMES.map((name, i) => ({ name, percent: elements[i] })).filter(
      (r) => !absorbed.includes(r.name) && test(r.percent),
    );
  if (absorbed.length) out.absorb = absorbed;
  const resist = pick((p) => p > 0);
  const weak = pick((p) => p < 0);
  if (resist.length) out.resist = resist;
  if (weak.length) out.weak = weak;
  const full = AILMENT_ICONS.filter((_, i) => ailments[i] >= 100).map((name) => ({ icon: `ailment-${name}` }));
  const partial = AILMENT_ICONS.map((name, i) => ({ icons: [`ailment-${name}`], percent: ailments[i] }))
    .filter((s) => s.percent > 0 && s.percent < 100)
    .concat(partialBreak.map(([stat, percent]) => ({ icons: [`ailment-break_${stat}`], percent })));
  if (partial.length) out.statusResist = partial;
  if (breakable.length) out.break = breakable;
  if (full.length || immune.length) out.immune = [...full, ...immune];
  if (notes.length) out.notes = notes;
  return out;
}

// the absorbed elements are a passive of unknown content in the tables: learned from the monsters of the Builder list
const curated = new Map(
  readPublished('monstersAll')
    .filter((m) => m.traits?.absorb)
    .map((m) => [`${slug(m.name)}|${m.hp}`, m.traits.absorb]),
);
const absorbByPassive = {};
for (const row of parts.values()) {
  const known = curated.get(`${slug(names[row[0]]?.[0])}|${row[3]}`);
  if (known && +row[20]) absorbByPassive[row[20]] = known;
}

/** A monster of a row of the battle tables (or of a rebuilt battle, written in the same columns). */
function fromRow(row, name, source) {
  const broken = String(row[38]).split(',');
  return {
    name,
    part: String(row[0]),
    ids: [String(row[0]).slice(0, -2)],
    hp: +row[3],
    atk: +row[5],
    def: +row[6],
    mag: +row[7],
    spr: +row[8],
    races: String(row[31])
      .split(',')
      .map((i) => RACES[i])
      .filter(Boolean),
    traits: traits({
      elements: String(row[9]).split(',').map(Number),
      absorb: absorbByPassive[row[20]],
      breakable: STATS.filter((_, i) => broken[i] === '0'),
    }),
    source,
  };
}

// --- datamine gists ---
/** How the datamines call the races the site calls otherwise. */
const RACE_ALIASES = {
  machina: 'machine',
  fairy: 'spirit',
  reaper: 'undead',
  avian: 'bird',
  insect: 'bug',
  rock: 'stone',
  plantoid: 'plant',
};
const gists = json('gists/index.json').flatMap(({ name, file }) => {
  // Global files first, the ones without a server next, Japan last
  const rank = /\.gl\./.test(name) ? 0 : /\.jp\./.test(name) ? 2 : 1;
  return parseGist(text(`gists/${file}`)).map((m) => ({ ...m, rank, english: names[m.id]?.[0] }));
});
const latin = (s) => !/[　-鿿＀-￯]/.test(s);

function fromGist(g) {
  const breakable = STATS.filter((s) => g.debuffs[s.toUpperCase()] < 100);
  const partialBreak = STATS.map((s) => [s, g.debuffs[s.toUpperCase()]]).filter(([, p]) => p > 0 && p < 100);
  const immune = [
    ...['Stop', 'Charm', 'Berserk'].filter((d) => g.debuffs[d] >= 100),
    ...g.immunities.filter((i) => i === 'Death'),
  ].map((d) => ({ icon: `ailment-${d.toLowerCase()}` }));
  // only what the monster can be hit with: being immune to gravity is the rule, the abilities are on the wiki
  const notes = [
    ...(g.immunities.includes('Gravity') ? [] : ['Vulnerable to gravity']),
    ...Object.entries(g.damage)
      .filter(([, p]) => p)
      .map(([kind, p]) => `${kind[0].toUpperCase()}${kind.slice(1)} damage resist ${p}%`),
  ];
  const { buffs, absorb } = passiveEffects(g.passives);
  return {
    name: latin(g.name) ? g.name : g.english,
    part: g.id,
    ids: [g.id.slice(0, -2)],
    hp: g.hp,
    atk: g.atk,
    def: g.def,
    mag: g.mag,
    spr: g.spr,
    races: g.races
      .map((r) => r.toLowerCase())
      .map((r) => RACE_ALIASES[r] ?? r)
      .filter((r) => RACES.includes(r)),
    traits: traits({
      elements: ELEMENTS.map((e) => g.elements[e]),
      absorb,
      ailments: AILMENTS.map((a) => g.ailments[a]),
      breakable,
      partialBreak,
      immune,
      notes,
    }),
    ...(Object.keys(buffs).length && { buffs }),
    source: g.rank === 2 ? 'datamineJp' : 'datamine',
  };
}

const gistByMission = new Map();
const gistByNameHp = new Map();
for (const g of gists) {
  for (const m of g.missions) (gistByMission.get(m) ?? gistByMission.set(m, []).get(m)).push(g);
  const key = `${slug(latin(g.name) ? g.name : g.english)}|${g.hp}`;
  if (!gistByNameHp.has(key) || g.rank < gistByNameHp.get(key).rank) gistByNameHp.set(key, g);
}

// --- the tables by name and HP: only when every row of that name and HP says the same ---
const tableByNameHp = new Map();
for (const row of parts.values()) {
  const name = partName(row);
  if (!name) continue;
  const key = `${slug(name)}|${row[3]}`;
  (tableByNameHp.get(key) ?? tableByNameHp.set(key, []).get(key)).push(row);
}
const sameProfile = (rows) => new Set(rows.map((c) => [c[5], c[6], c[7], c[8], c[9], c[31]].join())).size === 1;

// --- the wiki ---
const encounterPages = Object.values(json('wiki/encounterPages.json'));
const monsterPages = json('wiki/monsterPages.json');
/** The first number of "400,000" or "950 + 570" (base + bonus). */
const number = (s) => {
  const m = String(s ?? '')
    .replace(/,/g, '')
    .match(/^[+-]?\d+/);
  return m ? +m[0] : null;
};
const bossBoxes = new Map();
for (const page of encounterPages)
  for (const box of parseInfoboxes(page, 'Boss Infobox')) {
    const key = `${slug(box.name)}|${number(box.hp)}`;
    // a box with the stats wins over one without
    if (!bossBoxes.has(key) || number(box.def) !== null) bossBoxes.set(key, box);
  }

const plain = (s) =>
  String(s)
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/<[^>]*>|\{\{[^}]*\}\}|'{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const WIKI_ELEMENTS = ['fire', 'ice', 'lightning', 'water', 'wind', 'earth', 'light', 'dark'];
const WIKI_AILMENTS = ['poison', 'blind', 'sleep', 'silence', 'paralyze', 'confuse', 'disease', 'petrify'];

/** The traits of a wiki infobox, or null when it says nothing about the resistances. */
function wikiTraits(box) {
  if (![...WIKI_ELEMENTS, ...WIKI_AILMENTS, 'other-res'].some((f) => box[f])) return null;
  const sentences = plain(box['other-res'] ?? '').split(/(?<=\.)\s+/);
  const gravity = (s) => /^immune to .*(gravity|death)/i.test(s) && !/break/i.test(s);
  const death = sentences.some((s) => gravity(s) && /death/i.test(s));
  return traits({
    elements: WIKI_ELEMENTS.map((e) => number(box[e]) ?? 0),
    absorb: WIKI_ELEMENTS.filter((e) => /absorb/i.test(box[e] ?? '')),
    ailments: WIKI_AILMENTS.map((a) => (/null|immune/i.test(box[a] ?? '') ? 100 : (number(box[a]) ?? 0))),
    immune: death ? [{ icon: 'ailment-death' }] : [],
    notes: sentences.filter((s) => s && !gravity(s)),
  });
}

/** The buffs (%) of the stats a wiki box writes as base and bonus: "950 + 570". */
function wikiBuffs(box) {
  const buffs = {};
  for (const stat of STATS) {
    const base = number(box[stat]);
    const bonus = number(
      String(box[stat] ?? '')
        .split('+')[1]
        ?.trim(),
    );
    if (base && bonus) buffs[stat] = Math.round((bonus / base) * 100);
  }
  return Object.keys(buffs).length ? { buffs } : {};
}

/** A monster of a rebuilt battle: its name is sure, its stats are looked for elsewhere. */
function fromEncounter(name, row, hp) {
  const key = `${slug(name)}|${hp}`;
  const { races, ids } = fromRow(row, name);
  const unknown = { name, ids, hp, atk: null, def: null, mag: null, spr: null, races, traits: {}, source: 'unknown' };
  if (hp !== null) {
    const gist = gistByNameHp.get(key);
    if (gist) return fromGist(gist);
    const rows = tableByNameHp.get(key);
    if (rows && sameProfile(rows)) return fromRow(rows[0], name, 'table');
    const box = bossBoxes.get(key);
    if (box) {
      const found = wikiTraits(box) ?? {};
      if (number(box.def) !== null && number(box.spr) !== null) {
        const stats = Object.fromEntries(STATS.map((s) => [s, number(box[s])]));
        return { ...unknown, ...stats, ...wikiBuffs(box), traits: found, source: 'wiki' };
      }
      if (wikiTraits(box)) return { ...unknown, traits: found, source: 'wikiResists' };
    }
    // the page of the monster: the box of the place that has these HP
    const place = monsterPages[name] && monsterResistances(monsterPages[name], hp);
    const found = place && wikiTraits(place);
    if (found) return { ...unknown, traits: found, source: 'wikiResists' };
  }
  return unknown;
}

// --- mission -> pools -> battle groups -> monster parts ---
const link = (file, from, to) => {
  const map = new Map();
  for (const c of tsv(`elvlin/${file}.tsv`)) (map.get(c[from]) ?? map.set(c[from], new Set()).get(c[from])).add(c[to]);
  return (key) => [...(map.get(key) ?? [])];
};
const poolsOf = link('F_MISSION_PHASE_MST', 0, 8);
const groupsOf = link('F_BATTLE_LOTTERY_MST', 0, 2);
const partsOf = link('F_BATTLE_GROUP_MST', 0, 1);

const list = [];
const indexes = new Map();
// the portrait of a monster: the id its source gives (`ids`, best first), else one of a monster with the same name
const portraits = new Set(json('asset-dump/icons.json'));
const idsByName = new Map();
const addName = (name, id) => {
  const key = slug(name);
  if (key && portraits.has(id)) (idsByName.get(key) ?? idsByName.set(key, []).get(key)).push(id);
};
for (const [id, v] of Object.entries(names)) addName(v[0], id.length > 7 ? id.slice(0, -2) : id);
for (const row of parts.values()) addName(partName(row), row[0].slice(0, -2));
// the newest bosses have only the portrait of their entry in the in-game monster dictionary
for (const battle of Object.values(encounters))
  for (const enemy of battle.enemies ?? []) addName(enemy.enemy, enemy.dictionary);
// `ids` and `part` only serve here (portraits, battles): they are not written
const indexOf = ({ ids = [], part, ...monster }) => {
  const icon = [...ids, ...(idsByName.get(slug(monster.name)) ?? [])].find((id) => portraits.has(id));
  if (icon) monster.icon = icon;
  const key = JSON.stringify(monster);
  if (!indexes.has(key)) indexes.set(key, list.push(monster) - 1);
  return indexes.get(key);
};

/** The monster with, in `jp`, the values Japan gives it where they differ (`rows`: the table rows of its mission). */
function withJapan(monster, rows) {
  const fields = ['hp', ...STATS];
  const differences = rows
    .filter((row) => slug(partName(row)) === slug(monster.name))
    .map((row) => {
      // column 20, the passive, is left out: the absorbs learned from it are a guess (100033 contradicts the datamine)
      const japan = fromRow(row.with(20, '0'), monster.name, 'table');
      const { resist, weak, break: breakable, ...others } = monster.traits;
      const absorbed = japan.traits.absorb ?? others.absorb ?? [];
      // the tables only know the elements and the breaks: the rest is what the Global datamine says
      const found = { ...others, ...japan.traits };
      if (absorbed.length) found.absorb = absorbed;
      for (const key of ['resist', 'weak']) {
        const kept = found[key]?.filter((r) => !absorbed.includes(r.name));
        if (kept?.length) found[key] = kept;
        else delete found[key];
      }
      if (!japan.traits.break) delete found.break;
      const jp = Object.fromEntries(fields.filter((f) => japan[f] !== monster[f]).map((f) => [f, japan[f]]));
      const same = (t) => JSON.stringify([t.absorb, t.resist, t.weak, [...(t.break ?? [])].sort()]);
      if (same(found) !== same(monster.traits)) jp.traits = found;
      return jp;
    })
    // the closest row first: a mission may have more monsters of the same name
    .sort((a, b) => Object.keys(a).length - Object.keys(b).length);
  return differences.length && Object.keys(differences[0]).length ? { ...monster, jp: differences[0] } : monster;
}

function monstersOf(mission) {
  if (offlineMissions.has(+mission))
    return encounters[mission].bundle.bV34YIJQ.map((r) =>
      fromRow(
        encounterFields.map((f) => r[f] ?? ''),
        r.G4L0YIB2,
        'offline',
      ),
    );
  const gist = gistByMission.get(mission);
  if (gist) {
    const best = Math.min(...gist.map((g) => g.rank));
    const found = gist.filter((g) => g.rank === best).map(fromGist);
    // a Japan file with names nobody translated: the tables are better
    if (found.every((m) => m.name)) {
      if (best === 2 || corrected(mission)) return found;
      const ids = poolsOf(String(mission)).flatMap(groupsOf).flatMap(partsOf);
      const rows = ids.map((id) => parts.get(id)).filter(Boolean);
      return found.map((m) => withJapan(m, rows));
    }
  }
  const found = [];
  const seen = new Set();
  for (const id of poolsOf(String(mission)).flatMap(groupsOf).flatMap(partsOf)) {
    const row = parts.get(id);
    const name = row && partName(row);
    if (!name) continue;
    found.push(fromRow(row, name, 'table'));
    seen.add(slug(name));
  }
  const battle = encounters[mission];
  for (const enemy of battle?.enemies ?? []) {
    if (seen.has(slug(enemy.enemy))) continue;
    const id = enemy.local_roster_native_references?.part_id;
    // a rebuilt battle says which entry of the in-game monster dictionary the monster is: its portrait is that one
    const portrait = (m) => ({ ...m, ids: [enemy.dictionary, ...(m.ids ?? [])] });
    if (parts.has(id)) {
      found.push(portrait(fromRow(parts.get(id), enemy.enemy, 'table')));
      continue;
    }
    const rebuilt = (battle.bundle?.bV34YIJQ ?? []).find(
      (r) => r.xqartN26 === id || (!id && r.G4L0YIB2 === enemy.enemy),
    );
    if (!rebuilt) continue;
    const row = encounterFields.map((f) => rebuilt[f] ?? '');
    // the rebuilt row is sometimes a placeholder (300 for 300,000,000): else its HP, as the published one is of one tier
    const published = enemy.published_stats?.hp;
    const hp = published
      ? +rebuilt.fh31sk7B < published / 1000
        ? published
        : +rebuilt.fh31sk7B
      : (WIKI_HP[mission]?.[enemy.enemy] ?? null);
    found.push(portrait(fromEncounter(enemy.enemy, row, hp)));
  }
  return found;
}

// --- the battles of a stage (the game fights them one after the other) ---
/** How many battles each mission has in the Global version; a Japan-only one: Elvlin's count, else its tables. */
const globalMissions = json('aenigmatic/missions.json');
const battleCount = (mission) =>
  globalMissions[mission]?.wave_count ??
  counterparts.missions[mission]?.waves ??
  (offlineMissions.has(+mission) ? offlineWaves(mission) : tableBattles(mission).length);
/** Global datamine files first: the ones that list their battles. */
const gistBattles = Object.assign(
  {},
  ...json('gists/index.json')
    .filter(({ name }) => !/\.jp\./.test(name))
    .map(({ file }) => parseGistWaves(text(`gists/${file}`))),
);
const phases = new Map();
for (const c of tsv('elvlin/F_MISSION_PHASE_MST.tsv'))
  // type 2 is a battle, the others are scripts of the story
  if (c[2] === '2') (phases.get(c[0]) ?? phases.set(c[0], []).get(c[0])).push(c);
/** The monster ids of each battle of the Japan tables. */
function tableBattles(mission) {
  const rows = phases.get(String(mission)) ?? [];
  const numbers = [...new Set(rows.map((c) => +c[1]))].sort((a, b) => a - b);
  return numbers.map((n) => rows.filter((c) => +c[1] === n).flatMap((c) => groupsOf(c[8]).flatMap(partsOf)));
}
/**
 * The monsters (indexes) of each battle: from a Global datamine, else from the Japan tables when they have as many
 * battles as the Global version. `placed` says the index of each monster id of the mission.
 */
function stageBattles(mission, placed, tableMission) {
  const table = tableBattles(tableMission);
  const source = gistBattles[mission] ?? (table.length === battleCount(mission) ? table : []);
  return source.map((ids) => [...new Set(placed.filter(([part]) => ids.includes(part)).map(([, i]) => i))]);
}

// --- stages with no monster of their own: Elvlin matches them to a mission of the Japan tables by name ---
const counterparts = json('elvlin/event_battles.json');
/** The matched mission and its monsters, when it has as many battles as the Global one and every monster is known. */
function fromCounterpart(mission) {
  const match = counterparts.missions[mission];
  // that every item world has the floors of the first one is only an assumption: left out
  if (!match || match.basis?.startsWith('shared_item_world_floor')) return null;
  const table = tableBattles(match.source);
  if (!table.length || table.length !== battleCount(mission) || table.some((ids) => !ids.length)) return null;
  const found = [...new Set(table.flat())].map((id) => {
    const row = parts.get(id);
    const name = row && (partName(row) || counterparts.local_monster_names[id]);
    return name ? fromRow(row, name, 'table') : null;
  });
  return found.every(Boolean) ? { source: match.source, found } : null;
}

// --- the order of the battles Elvlin kept from the game files for some rebuilt stages (names only) ---
function rosterBattles(mission, found) {
  const battle = encounters[mission];
  if (!battle?.preserved_formation_source && !offlineMissions.has(+mission)) return [];
  const { an6TB4WS: phaseRows, Bi6hVv34: pools, wbet57nF: groups } = battle.bundle;
  const waves = Map.groupBy(
    phaseRows.filter((r) => r.gou39JeI === '2'),
    (r) => +r['6v7y3QcJ'],
  );
  const names = [...waves.keys()]
    .sort((a, b) => a - b)
    .map((n) => {
      const lotteries = waves.get(n).map((r) => r['2fY1IomW']);
      const ids = pools.filter((p) => lotteries.includes(p['2fY1IomW'])).map((p) => p.xqartN26);
      return groups.filter((g) => ids.includes(g.xqartN26)).map((g) => slug(g.G4L0YIB2));
    });
  const known = (name) => found.some((i) => slug(list[i].name) === name);
  if (names.length !== battleCount(mission) || !names.every((wave) => wave.every(known))) return [];
  return names.map((wave) => found.filter((i) => wave.includes(slug(list[i].name))));
}

// the wiki is more precise than the Japan tables for the bosses of the first trials: HP and resistances from their page
const farplanePages = json('wiki/farplanePages.json');
function withBossPage(mission, monster) {
  if (!FARPLANE_TRIALS.some((t) => t.mission === mission && t.boss === monster.name)) return monster;
  const page = farplanePages[monster.name];
  const hp = firstPlaceHp(page);
  const box = monsterResistances(page, hp);
  assert(hp && box, `wiki page of ${monster.name}`);
  // the page does not say which stats can be broken: the tables do
  const traits = { ...wikiTraits(box), break: monster.traits.break };
  return { ...monster, hp, traits, source: 'tableWiki' };
}

// the first trials the tables get wrong: the bosses of their wiki page (the tables say which stats can be broken)
const releasePages = json('wiki/releasePages.json');
function withWikiTrial(mission, found) {
  const title = WIKI_TRIALS[mission];
  if (!title) return found;
  const bosses = parseInfoboxes(releasePages[title].text, 'Boss Infobox').map(wikiBoss).filter(Boolean);
  assert(bosses.length && found.every((m) => m.source === 'table'), `wiki trial ${title}`);
  return bosses.map((boss) => {
    // "Antenolla A (Flower)" is the "Antenolla" of the tables
    const name = slug(boss.name.replace(/( [A-D])? \(.*\)$/, ''));
    const row = found.find((m) => slug(m.name) === name) ?? found[0];
    return { ...boss, ids: idsByName.get(name), traits: { ...boss.traits, break: row.traits.break } };
  });
}

const missions = {};
const battles = {};
const story = readPublished('storyChapters');
const wanted = new Set(
  [...events, ...story].flatMap((e) => (e.dungeons ?? []).flatMap((d) => d.missions.map((m) => m.id))),
);
// a mission with a stat correction (`9Ahc8Vqn` of F_MISSION_MST other than 1) scales its table rows by a server table
// no source has (rows like 3 HP and 5000 DEF): their stats are not the battle's, only name, races and resists stay
const correction = new Map(ndjson('pack/F_MISSION_MST.ndjson').map((r) => [+r.qo3PECw6, r['9Ahc8Vqn']]));
const corrected = (mission) => (correction.get(+mission) ?? '1') !== '1';
const withoutStats = (m) =>
  m.source === 'table' ? { ...m, hp: null, atk: null, def: null, mag: null, spr: null, source: 'unknown' } : m;
for (const mission of wanted) {
  let bosses = withWikiTrial(mission, monstersOf(mission));
  const counterpart = bosses.length ? null : fromCounterpart(mission);
  if (counterpart) bosses = counterpart.found;
  if (corrected(counterpart?.source ?? mission)) bosses = bosses.map(withoutStats);
  const placed = bosses.map((m) => [m.part, indexOf(withBossPage(mission, m))]);
  const found = [...new Set(placed.map(([, i]) => i))];
  if (!found.length) continue;
  missions[mission] = found;
  battles[mission] = stageBattles(mission, placed, counterpart?.source ?? mission);
}

// --- explorations and events without stages: the wiki page of an event may give all the stats of its bosses ---
const eventPages = json('wiki/eventPages.json');
const exploration = (e) => /explor/i.test(`${e.kind ?? ''} ${e.name}`);
const hasMonsters = (e) => (e.dungeons ?? []).some((d) => d.missions.some((m) => missions[m.id]));
const DIFFICULTY = ['bgn', 'easy', 'int', 'adv', 'pro', 'hard', 'elt', 'lgd'];
const rank = (name) => Math.max(...DIFFICULTY.map((d, i) => (new RegExp(`\\b${d}\\b`, 'i').test(name) ? i : -1)));

/** A boss of a wiki page with every stat, or null. */
function wikiBoss(box) {
  const stats = ['hp', ...STATS].map((s) => [s, number(box[s])]);
  if (stats.some(([, v]) => v === null)) return null;
  const race = plain(box.race ?? '')
    .toLowerCase()
    .replace(/s$/, '');
  const races = [RACE_ALIASES[race] ?? race].filter((r) => RACES.includes(r));
  const traits = wikiTraits(box) ?? {};
  return { name: plain(box.name), ...Object.fromEntries(stats), ...wikiBuffs(box), races, traits, source: 'wiki' };
}

/** Adds the bosses of the page of an event to the mission they are described for. */
function addWikiBosses(event) {
  const page = releasePages[event.page || event.name]?.text ?? eventPages[event.page || event.name] ?? '';
  const sections = wikiSections(page);
  const eventMissions = (event.dungeons ?? []).flatMap((d) => d.missions);
  // the missions whose battle lists the boss: their section is named like them
  const battles = sections.flatMap(({ titles, text: part }) => {
    const mission = eventMissions.find((m) => slug(m.name) === slug(plain(titles.at(-1) ?? '')));
    const bosses = parseInfoboxes(part, 'Battle Infobox').flatMap((b) => plain(b.boss ?? '').split(/,| {2,}/));
    return mission ? [{ mission, bosses: slug(bosses.join()) }] : [];
  });
  for (const { titles, text: part } of sections)
    for (const box of parseInfoboxes(part, 'Boss Infobox')) {
      const boss = wikiBoss(box);
      if (!boss) continue;
      // the difficulty of the heading ("Boss Info (ELT)"), else the hardest battle with the boss
      const wanted = titles.map(rank).findLast((r) => r >= 0);
      const found = battles.filter((b) => b.bosses.includes(slug(boss.name))).map((b) => b.mission);
      const mission =
        found.find((m) => rank(m.name) === wanted) ?? found.sort((a, b) => rank(b.name) - rank(a.name))[0];
      if (!mission) continue;
      const index = indexOf(boss);
      if (!missions[mission.id]?.includes(index)) (missions[mission.id] ??= []).push(index);
    }
}
const hasStages = (e) => (e.dungeons ?? []).some((d) => d.missions.length);
let wikiId = 0;
/** The data have no stage for the event: the battles of its page become stages, the ones with a boss and its stats. */
function stagesFromWiki(event) {
  const page = releasePages[event.page || event.name]?.text ?? eventPages[event.page || event.name] ?? '';
  // temporary ids (fractions) while the bosses are placed: only the stages kept get a number
  const stages = wikiSections(page)
    .filter(({ text: part }) => parseInfoboxes(part, 'Battle Infobox').length)
    .map(({ titles }, i) => {
      const title = plain(titles.at(-1) ?? '');
      return { id: -(i + 0.5), title, name: !title || title === 'Battle Info' ? event.name : title };
    });
  event.dungeons = [{ id: 0, name: event.name, missions: stages.map((m) => ({ id: m.id, name: m.title })) }];
  addWikiBosses(event);
  const found = stages.filter((m) => missions[m.id]);
  const kept = found.map((m) => {
    const id = --wikiId;
    missions[id] = missions[m.id];
    delete missions[m.id];
    return { id, name: m.name };
  });
  event.dungeons = kept.length ? [{ id: --wikiId, name: event.name, missions: kept }] : [];
}
for (const event of events)
  if (!hasStages(event)) stagesFromWiki(event);
  else if (exploration(event) && !hasMonsters(event)) addWikiBosses(event);
// left out of the site: the events without a stage, and the explorations with nothing to show
const kept = events.filter((e) => hasStages(e) && (!exploration(e) || hasMonsters(e)));
// --- the permanent trials: the bosses of the Builder list that are in no event ---
/** A boss as the list writes it; the stats the list says it does not know are null (its numbers are placeholders). */
function fromList({ name, hp, races, traits: found = {}, locations, category, mp, ...entry }) {
  const unknown = (found.notes ?? []).find((n) => /stats not available/i.test(n)) ?? '';
  const stats = Object.fromEntries(STATS.map((s) => [s, new RegExp(s, 'i').test(unknown) ? null : (entry[s] ?? null)]));
  const buffs = Object.fromEntries(STATS.filter((s) => entry[`${s}%`]).map((s) => [s, entry[`${s}%`]]));
  const notes = (found.notes ?? []).filter((n) => n !== unknown);
  const { notes: _, ...rest } = found;
  return {
    name: bossName(name),
    hp,
    ...stats,
    races,
    traits: { ...rest, ...(notes.length && { notes }) },
    ...(Object.keys(buffs).length && { buffs }),
    source: 'builderList',
  };
}
/** "Bahamut 2★" and "Bennu (Madam's Manor)" are the monsters "Bahamut" and "Bennu". */
function bossName(name) {
  return name.replace(/ \d★$| \([^)]*\)$/g, '');
}
const trialPages = json('wiki/trialPages.json');
/**
 * A boss the data do not have: what its wiki page says (HP, resistances, the stats it gives), else what the list says.
 */
function unpublished(boss) {
  const listed = fromList(boss);
  const any = boss.locations
    .flatMap((l) => parseInfoboxes(trialPages[trialPage(l)] ?? '', 'Boss Infobox'))
    .find((b) => slug(plain(b.name)) === slug(listed.name));
  const traits = any && wikiTraits(any);
  if (!traits) return listed;
  const stats = Object.fromEntries(STATS.map((s) => [s, number(any[s])]));
  return {
    name: listed.name,
    hp: number(any.hp),
    ...stats,
    ...wikiBuffs(any),
    races: listed.races,
    traits: { ...traits, ...(listed.traits.break && { break: listed.traits.break }) },
    source: STATS.every((s) => stats[s] !== null) ? 'wiki' : 'wikiResists',
  };
}
/** The name of the trial of a place: "Pit of Chains/New Trial of the Vengeful" is the second part. */
const trialName = (place) =>
  decodeURIComponent(place)
    .split(/\/| - (?=Trial)/)
    .at(-1);

const trials = readPublished('monstersAll').filter((m) => m.category === 'Espers' || m.category === 'Others');
assert.deepStrictEqual(
  trials.map((m) => m.name).filter((name) => !(name in PERMANENT_TRIALS)),
  [],
  'bosses of the list without a line in PERMANENT_TRIALS',
);
/** The stage of a boss: the monsters of its mission from the data, with the boss of the list where they lack it. */
function trialStage(boss, name, bossOnly = false) {
  const mission = PERMANENT_TRIALS[boss.name] ?? --wikiId;
  const isBoss = (m) => slug(m.name) === slug(bossName(boss.name));
  const found = (mission > 0 ? monstersOf(mission) : []).filter((m) =>
    isBoss(m) ? m.def !== null && m.spr !== null : !bossOnly,
  );
  if (!found.some(isBoss)) found.unshift(unpublished(boss));
  missions[mission] = [...new Set([...(missions[mission] ?? []), ...found.map(indexOf)])];
  return { id: mission, name };
}
const permanent = (name, sections, page = '') =>
  kept.push({ name, page, kind: 'Permanent trial', dungeons: sections, match: 'builderList' });
const dungeon = (name, stages, page) => ({
  id: Math.floor(Math.abs(stages[0].id) / 100),
  name,
  ...(page && { page }),
  missions: stages,
});

const espers = Map.groupBy(
  trials.filter((m) => m.category === 'Espers'),
  (m) => bossName(m.name),
);
permanent(
  'Esper Trials',
  [...espers].map(([esper, bosses]) => {
    const stages = bosses
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }))
      .map((m) => trialStage(m, `${m.name} - ${trialName(m.locations[0].dungeon)}`));
    return dungeon(esper, stages, trialPage(bosses.at(-1).locations[0]));
  }),
);
const others = trials.filter((m) => m.category === 'Others');
const place = (test, title, bossOnly) => {
  const bosses = others.filter((m) => test.test(m.name));
  const stages = new Map();
  for (const m of bosses) {
    const stage = trialStage(m, m.locations[0].dungeon, bossOnly);
    stages.set(stage.id, stage);
  }
  const page = trialPage(bosses[0].locations[0]);
  permanent(title, [dungeon(title, [...stages.values()])], stages.size > 1 ? '' : page);
};
// one datamine file for the six realms: only the boss of each one is sure
place(/Asura:/, 'Asura Realm', true);
place(/Madam's Manor/, "Madam's Manor");
place(/Wooden Soldier/, 'Abominable Wooden Soldier');
fs.writeFileSync(published('events'), JSON.stringify(kept));

console.log({
  leftOut: events.length - kept.length,
  stagesFromWiki: kept.filter((e) => e.dungeons.some((d) => d.id < 0)).map((e) => e.name),
});
assert(
  missions[7050105]?.some((i) => list[i].name === 'Golbez' && list[i].def === 25),
  'Golbez, from the wiki',
);

const frostor = Object.values(missions)
  .flat()
  .map((i) => list[i])
  .find((m) => m.name === 'Frostor' && m.hp === 129000);
assert(frostor?.source === 'wikiResists' && frostor.def === null, 'Frostor: wiki resistances, no stats');
const brachiosaur = list[missions[2000103][0]];
assert(brachiosaur.hp === 240520 && brachiosaur.traits.immune.length, 'Brachiosaur: the wiki HP and immunities');
assert(
  frostor.traits.weak.some((r) => r.name === 'fire' && r.percent === -50),
  'Frostor is weak to fire',
);
const welter = list.find((m) => m.name === 'Warden Welter' && m.hp === 30000000);
assert(welter.buffs.def === 50 && welter.traits.absorb.includes('light'), 'Warden Welter: buffs and absorbs');
assert(frostor.icon === '10000004', 'Frostor portrait');
assert(
  list.some((m) => m.name === 'Dark Golem' && m.hp === 120000000 && m.jp?.hp === 300000000),
  'Global and Japan',
);
assert(
  missions[99410105].some((i) => list[i].hp === 300000000),
  'the published HP of a rebuilt battle',
);
assert(
  list.every((m) => m.name && (m.hp === null || Number.isFinite(m.hp)) && m.source),
  'incomplete monster',
);
// --- what the wiki says of a stage whose battles are not split: the bosses of the last one, the monsters of the others ---
const encounterTexts = json('wiki/encounterPages.json');
const pageText = (title) => releasePages[title]?.text ?? eventPages[title] ?? encounterTexts[title] ?? '';
const pagesOfStage = new Map(
  kept.flatMap((e) =>
    e.dungeons.flatMap((d) =>
      d.missions.map((m) => [
        String(m.id),
        { name: m.name, titles: [encounters[m.id]?.source_page, d.page, e.page || e.name].filter(Boolean) },
      ]),
    ),
  ),
);
/** The monsters (indexes) a field of a battle box names, or null when one of them is not a monster of the stage. */
function named(field, found) {
  const names = String(field ?? '')
    .split(/<br[^>]*>|,/i)
    .map((s) => slug(plain(s).replace(/\s*(\(\d+\)|x ?\d+)$/i, '')))
    .filter(Boolean);
  const matches = names.map((name) => found.filter((i) => slug(list[i].name) === name));
  return names.length && matches.every((m) => m.length) ? [...new Set(matches.flat())] : null;
}
/**
 * `{ count, last, earlier, other }` from the `Battle Infobox` of the stage, when it names both lists and all their
 * monsters are known; `other` are the monsters of the stage it does not name (rare ones, summons).
 */
function wikiBattles(mission, found) {
  const { name, titles = [] } = pagesOfStage.get(mission) ?? {};
  const count = battleCount(mission);
  const wanted = [name, globalMissions[mission]?.name].filter(Boolean).map(slug);
  for (const title of new Set(titles)) {
    const results = wikiSections(pageText(title))
      .filter(({ titles: t }) => {
        const heading = slug(plain(t.at(-1) ?? ''));
        return wanted.includes(heading) || wanted.includes(slug(title) + heading);
      })
      .flatMap(({ text: part }) => parseInfoboxes(part, 'Battle Infobox'))
      .filter((box) => +box.battle === count)
      .map((box) => {
        const last = named(box.boss, found);
        const earlier = named(box.monster, found);
        if (!last || !earlier) return null;
        const other = found.filter((i) => !last.includes(i) && !earlier.includes(i));
        return { count, last, earlier, ...(other.length && { other }) };
      })
      .filter(Boolean);
    // two boxes of the same name that disagree say nothing
    if (new Set(results.map((r) => JSON.stringify(r))).size === 1) return results[0];
  }
  return null;
}

// a stage of many battles: their monsters when every one of them is placed, else what the wiki says, else their number
const stageList = {};
const wikiCheck = { compared: 0, sameLastBattle: 0 };
for (const [mission, found] of Object.entries(missions)) {
  const sure = (split) =>
    split.length > 1 && split.every((b) => b.length) && found.every((i) => split.some((b) => b.includes(i)));
  const split = [battles[mission] ?? [], rosterBattles(mission, found)].find(sure);
  const wiki = battleCount(mission) > 1 ? wikiBattles(mission, found) : null;
  if (split && wiki) {
    const sorted = (ids) => ids.toSorted((a, b) => a - b).join();
    wikiCheck.compared++;
    if (sorted(wiki.last) === sorted(split.at(-1))) wikiCheck.sameLastBattle++;
  }
  if (split) stageList[mission] = split;
  else if (battleCount(mission) > 1) stageList[mission] = wiki ?? battleCount(mission);
}
const named3 = (ids) => ids.map((i) => list[i].name).sort();
assert.deepStrictEqual(
  stageList[7030111].map(named3),
  [['Archer', 'Knight'], ['Knight'], ['Archer', 'Knight']],
  'the battles of "Battle in the Vaults - BGN"',
);
assert.deepStrictEqual(stageList[7080102].map(named3), [['Dragon Worm'], ['Axe Beak']], 'a preserved order');
assert(
  missions[2110401]?.some((i) => list[i].name === 'Steel Bat'),
  'a stage matched to the Japan tables',
);
const dragonlord = stageList[7140106];
assert.deepStrictEqual(
  [named3(dragonlord.last), named3(dragonlord.other)],
  [['Dragonlord'], ['Liquid Metal Slime']],
  'the battles of a stage from the wiki',
);
assert(
  missions[91530101]?.some((i) => list[i].name === 'Bahamut'),
  'a Japan-only stage (season 5) and its English name',
);
const storyStages = story.flatMap((a) => a.dungeons.flatMap((d) => d.missions));
const storyFound = storyStages.filter((m) => missions[m.id]).length;
console.log(`story stages with monsters: ${storyFound} of ${storyStages.length}`);
assert(storyFound > storyStages.length * 0.9, 'the monsters of the story');
// --- the Colosseum (`colosseum.json` first): the rounds are stages 10101-30505, with the monsters the wiki lists ---
// Elvlin's rebuilt rounds say how each monster is made: a row of the Japan tables (`table`), or a local copy of another
// monster whose stats are not the game's (Advanced): only the name, the races and the HP the wiki publishes are kept.
// `battles` of a round: the groups a battle draws from, the boss (a fight of its own) is the first list.
{
  const colosseum = json('elvlin/colosseum_encounters.json');
  const wikiHp = new Map(
    Object.values(colosseum.reconstructed_rounds).flatMap(({ enemies }) =>
      enemies.map((e) => [e.local_id, e.wiki_stats?.[0]?.hp ?? null]),
    ),
  );
  const unknown = { atk: null, def: null, mag: null, spr: null, traits: {}, source: 'unknown' };
  for (const { dungeons } of readPublished('colosseum'))
    for (const { missions: rounds } of dungeons)
      for (const { id, monsters, boss } of rounds) {
        const { normal, boss: bosses } = colosseum.rounds[id];
        const rows = new Map();
        for (const { bundle } of [...normal, ...bosses])
          for (const object of bundle.bV34YIJQ ?? []) {
            const row = encounterFields.map((field) => object[field] ?? '');
            const name = colosseum.local_monster_names[row[0]] ?? partName(row);
            if (name) rows.set(slug(name), row);
          }
        const listed = (full) => {
          const name = full.replace(/ x \d+$/, '');
          const row = rows.get(slug(name));
          if (!row) return indexOf({ name, hp: null, races: [], ...unknown });
          const real = parts.get(String(row[0]));
          if (real) return indexOf(fromRow(real, name, 'table'));
          const { races, ids } = fromRow(row, name);
          return indexOf({ name, ids, hp: wikiHp.get(String(row[0])) ?? null, races, ...unknown });
        };
        const found = [...new Set(monsters.map(listed))];
        const last = [...new Set(boss.map(listed))];
        missions[id] = [...found, ...last];
        // the groups of Beginner and Intermediate come from the Japan tables; the Advanced ones are made up locally
        let groups = [found];
        if (id < 30000) {
          const byName = new Map(monsters.map((name, i) => [slug(name.replace(/ x \d+$/, '')), listed(name)]));
          const drawn = normal.map(({ bundle }) => [
            ...new Set(
              (bundle.bV34YIJQ ?? [])
                .map((object) => {
                  const row = encounterFields.map((field) => object[field] ?? '');
                  return byName.get(slug(colosseum.local_monster_names[row[0]] ?? partName(row)));
                })
                .filter((i) => i !== undefined),
            ),
          ]);
          // the same group may be listed twice
          const distinct = new Map(drawn.filter((g) => g.length).map((g) => [g.toSorted((a, b) => a - b).join(), g]));
          if (distinct.size > 1) groups = [...distinct.values()];
        }
        stageList[id] = [last, ...groups];
      }
}
fs.writeFileSync(published('dungeonMonsters'), JSON.stringify({ monsters: list, missions, battles: stageList }));
const values = Object.values(stageList);
console.log({
  stagesWithBattles: values.filter(Array.isArray).length,
  lastBattleFromWiki: values.filter((v) => v.last).length,
  onlyTheCount: values.filter((v) => typeof v === 'number').length,
  wikiCheck,
});
const count = list.reduce((all, m) => ({ ...all, [m.source]: (all[m.source] ?? 0) + 1 }), {});
console.log({ missions: Object.keys(missions).length, of: wanted.size, monsters: list.length, ...count });
