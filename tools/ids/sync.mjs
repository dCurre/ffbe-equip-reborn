// Writes `public/ALL/gameIds.json`: the ids of FFBE Offline that the import of a save accepts, each with the id the site
// knows it by. Only what is sure passes: the same id with the same name (and stats) on the site, or a match confirmed by
// hand in `confirmed.json`. Run it after a release of FFBE Offline: node tools/ids/sync.mjs [save.json]
// It writes nothing unless every table was read.
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { published, ROOT } from '../events/sources.mjs';

const CACHE = path.join(ROOT, '.cache', 'ids');
const CONFIRMED = path.join(ROOT, 'tools', 'ids', 'confirmed.json');
const OUT = published('gameIds');
const zipget = path.join(ROOT, '.claude', 'skills', 'ffbe-data-sources', 'scripts', 'zipget.cjs');
const LATEST = 'https://raw.githubusercontent.com/Elvlin/exvius-offline/HEAD/data/latest.json';
const STATS = ['hp', 'mp', 'atk', 'def', 'mag', 'spr'];
/** The columns of the tables have coded names. A unit or a card has "min,max,…" per stat, an equipment one value. */
const GROWING = ['em5hx4FX', 'L0MX7edB', 'o7Ynu1XP', '6tyb58Kc', 'Y9H6TWnv', 'sa8Ewx3H'];
const FIXED = ['fh31sk7B', 'PC97pWQj', '9NBV1XCS', 'Pn5w9dfh', '84FJM3PD', 'T8xMDAZ4'];
const TABLES = {
  units: { entry: 'F_UNIT_MST', id: '3HriTp6B', names: 'F_TEXT_UNITS_NAME', prefix: 'MST_UNIT_NAME_' },
  equipment: {
    entry: 'F_EQUIP_ITEM_MST',
    id: 'J1YX9kmM',
    names: 'F_TEXT_ITEM_EQUIP_NAME',
    prefix: 'MST_EQUIP_ITEM_NAME_',
  },
  materia: { entry: 'F_MATERIA_MST', id: 'H5jBL0Vf', names: 'F_TEXT_MATERIA_NAME', prefix: 'MST_MATERIA_NAME_' },
  cards: {
    entry: 'F_VISION_CARD_MST',
    id: '5giCMUd2',
    names: 'F_TEXT_VISION_CARD_NAME',
    prefix: 'MST_VISION_CARD_NAME_',
  },
};

// --- the newest copy of each table: a later pack of the release replaces an earlier one ---
fs.mkdirSync(CACHE, { recursive: true });
const response = await fetch(LATEST);
assert(response.ok, `cannot download ${LATEST} (${response.status})`);
const latest = await response.json();
fs.writeFileSync(path.join(CACHE, 'latest.json'), JSON.stringify(latest)); // the list of packs `zipget` reads
const pack = (args) => execFileSync('node', [zipget, ...args], { cwd: CACHE, encoding: 'utf8', maxBuffer: 1e8 });
const wanted = new Map(
  Object.values(TABLES).flatMap(({ entry, names }) => [
    [`static/mst_decoded/${entry}.ndjson`, `${entry}.ndjson`],
    [`static/text_decoded/${names}.ndjson`, `${names}.ndjson`],
  ]),
);
for (const { id, url } of [...latest.packs].reverse()) {
  if (!wanted.size) break;
  const listing = path.join(CACHE, `list-${path.basename(url)}.txt`);
  if (!fs.existsSync(listing)) fs.writeFileSync(listing, pack([id, 'x', 'x', 'list']));
  const found = fs
    .readFileSync(listing, 'utf8')
    .split('\n')
    .map((line) => line.slice(0, line.lastIndexOf(' ')))
    .filter((entry) => wanted.has(entry));
  if (!found.length) continue;
  fs.writeFileSync(
    path.join(CACHE, 'wanted.json'),
    JSON.stringify(found.map((e) => ({ entry: e, out: wanted.get(e) }))),
  );
  pack([id, '@wanted.json', 'x']);
  found.forEach((entry) => wanted.delete(entry));
}
assert.strictEqual(wanted.size, 0, `tables not found in the release: ${[...wanted.keys()].join(', ')}`);

const rows = (name, column) => {
  const lines = fs
    .readFileSync(path.join(CACHE, `${name}.ndjson`), 'utf8')
    .split('\n')
    .filter(Boolean);
  const list = lines.map((line) => JSON.parse(line));
  assert(list.length > 100 && list.every((row) => row[column]), `${name}: not the table expected (column ${column})`);
  return list;
};
const game = Object.fromEntries(
  Object.entries(TABLES).map(([kind, { entry, id, names, prefix }]) => {
    const english = new Map(rows(names, 'key').map((row) => [row.key.replace(prefix, ''), row.v[0]]));
    return [kind, rows(entry, id).map((row) => ({ id: row[id], names: [english.get(row[id]), row.G4L0YIB2], row }))];
  }),
);

// --- the data of the site ---
const read = (name) => JSON.parse(fs.readFileSync(published(name), 'utf8'));
const units = read('units');
const data = read('data');
const cards = Object.values(read('visionCards'));

const norm = (name) =>
  String(name ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\[jp\]|\(\d{9}\)| bs\b/g, '') // the game gives a Brave Shift the name of its unit
    .replace(/[^\p{L}\p{N}+%]/gu, '');
/** Whether one of the site entries has one of the names of the game. */
const named = (mine, names) => {
  const theirs = new Set(names.map(norm).filter(Boolean));
  return mine.some((entry) => [entry.name, entry.jpname].some((name) => theirs.has(norm(name))));
};
const stats = (row, columns) => columns.map((column) => Number(row[column].split(',')[1] ?? row[column]));
const sameStats = (mine, values) => !!mine && STATS.every((stat, i) => (mine[stat] || 0) === values[i]);

// --- what is sure without anybody saying it ---
const sure = { units: [], items: [] };
const pending = { units: [], items: [] };
const doubt = (kind, { id, names }, mine) =>
  pending[kind].push({ id, game: names[0] ?? names[1], site: mine.map((entry) => entry.name).join(' / ') || null });

const versions = {};
for (const unit of Object.values(units)) if (unit.variantOf) (versions[unit.variantOf] ??= []).push(unit);
const series = {};
for (const form of game.units) if (!form.id.startsWith('9')) (series[form.row.woghJa61] ??= []).push(form);
for (const [id, forms] of Object.entries(series)) {
  const mine = units[id] ? [units[id], ...(versions[id] ?? [])] : [];
  const verified =
    named(
      mine,
      forms.flatMap((form) => form.names),
    ) && forms.some((form) => mine.some((unit) => sameStats(unit.stats?.maxStats, stats(form.row, GROWING))));
  for (const form of forms) {
    // the site can have another unit under the id of one form: that id would import the wrong one
    const taken = form.id !== id && units[form.id] && !named([units[form.id]], form.names);
    if (verified && !taken) sure.units.push(form.id);
    else doubt('units', form, taken ? [units[form.id]] : mine);
  }
}

const byId = (list) => list.reduce((map, entry) => map.set(entry.id, [...(map.get(entry.id) ?? []), entry]), new Map());
const checks = [
  [
    'equipment',
    byId(data.filter((item) => item.type !== 'materia')),
    (e, form) => sameStats(e, stats(form.row, FIXED)),
  ],
  ['materia', byId(data.filter((item) => item.type === 'materia')), () => true],
  ['cards', byId(cards), (card, form) => sameStats(card.levels.at(-1), stats(form.row, GROWING))],
];
for (const [kind, site, matches] of checks) {
  for (const form of game[kind]) {
    const mine = site.get(form.id) ?? [];
    if (named(mine, form.names) && mine.some((entry) => matches(entry, form))) sure.items.push(form.id);
    else doubt('items', form, mine);
  }
}

// --- the matches confirmed by hand: "game id": "site id"; a change of the game on that id asks for a new confirmation ---
const confirmed = JSON.parse(fs.readFileSync(CONFIRMED, 'utf8'));
const forms = {
  units: new Map(game.units.map((form) => [form.id, { ...form, columns: GROWING }])),
  items: new Map(
    [
      ['equipment', FIXED],
      ['materia', []],
      ['cards', GROWING],
    ].flatMap(([kind, columns]) => game[kind].map((form) => [form.id, { ...form, columns }])),
  ),
};
const siteItems = new Set([...data, ...cards].map((item) => item.id));
const result = {};
const expired = [];
for (const kind of ['units', 'items']) {
  const same = new Set(sure[kind]);
  const other = {};
  for (const [id, value] of Object.entries(confirmed[kind])) {
    const [target, seen] = [value].flat();
    const form = forms[kind].get(id);
    const now = form && `${form.names[0] ?? form.names[1]} ${stats(form.row, form.columns).join('/')}`;
    same.delete(id);
    if (!form || (seen && seen !== now)) {
      expired.push(`${id} -> ${target}: was "${seen}", is "${now ?? 'gone'}"`);
      continue;
    }
    assert(kind === 'units' || siteItems.has(target), `confirmed.json: the site has no item ${target}`);
    confirmed[kind][id] = [target, now];
    if (target === id) same.add(id);
    else other[id] = target;
  }
  result[kind] = { same: [...same].sort(), other };
  const settled = new Set([...same, ...Object.keys(other)]);
  pending[kind] = pending[kind].filter((entry) => !settled.has(entry.id));
}

// two facts that tell the tables are read as expected
assert(result.units.same.includes('100000102'), 'Rain is not verified: check the columns of the tables');
assert(!result.items.same.includes('301002400'), 'the Global Deathstroke passes as the Japan one of the site');

// --- what a save gains and loses with the new file ---
const savePath = process.argv[2];
if (savePath) {
  const save = JSON.parse(fs.readFileSync(savePath, 'utf8'));
  const before = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
  const accepts = (table, id) => !!table && (id in table.other || table.same.includes(id));
  const inSave = {
    units: save.roster.map((unit) => unit.master_id).filter((id) => !id.startsWith('9')),
    items: [
      ...(save.inventory?.equipment ?? []).filter((i) => i.count > 0).map((i) => i.item_id),
      ...(save.inventory?.items ?? []).filter((i) => i.item_type === 22 && i.count > 0).map((i) => i.item_id),
      ...(save.vision_cards ?? []).map((card) => card.vc_id),
      ...Object.values(save.exvius_equipment_growth?.items ?? {}).map((i) => i.item_id),
    ].map(String),
  };
  for (const kind of ['units', 'items']) {
    const ids = [...new Set(inSave[kind])];
    const label = (id) => `${id} ${forms[kind].get(id)?.names[0] ?? '(not in the game tables)'}`;
    const refused = ids.filter((id) => !accepts(result[kind], id));
    console.log(`save, ${kind}: ${ids.length - refused.length} of ${ids.length} accepted`);
    for (const id of refused) console.log(`  refused ${label(id)}`);
    if (!before) continue;
    for (const id of ids.filter((i) => accepts(before[kind], i) && !accepts(result[kind], i)))
      console.log(`  LOST ${label(id)}`);
    for (const id of ids.filter((i) => !accepts(before[kind], i) && accepts(result[kind], i)))
      console.log(`  gained ${label(id)}`);
  }
}

fs.writeFileSync(CONFIRMED, `${JSON.stringify(confirmed, null, 2)}\n`);
fs.writeFileSync(OUT, JSON.stringify({ version: latest.version, ...result }));
fs.writeFileSync(path.join(CACHE, 'pending.json'), JSON.stringify(pending, null, 1));
console.log(`FFBE Offline ${latest.version}`);
for (const kind of ['units', 'items']) {
  const { same, other } = result[kind];
  console.log(
    `${kind}: ${same.length} verified, ${Object.keys(other).length} translated, ${pending[kind].length} refused`,
  );
}
for (const line of expired) console.log(`to confirm again: ${line}`);
console.log(`refused ids: ${path.relative(ROOT, path.join(CACHE, 'pending.json'))}`);
