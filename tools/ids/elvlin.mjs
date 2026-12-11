// The tables of the newest release of FFBE Offline (Elvlin/exvius-offline), read from its packs into `.cache/ids`.
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../events/sources.mjs';

export const CACHE = path.join(ROOT, '.cache', 'ids');
const zipget = path.join(ROOT, '.claude', 'skills', 'ffbe-data-sources', 'scripts', 'zipget.cjs');
const LATEST = 'https://raw.githubusercontent.com/Elvlin/exvius-offline/HEAD/data/latest.json';

/** Downloads the newest copy of each table (`mst_decoded/F_…` or `text_decoded/F_…`): a later pack replaces an earlier one. Gives the list of packs. */
export async function download(tables) {
  fs.mkdirSync(CACHE, { recursive: true });
  const response = await fetch(LATEST);
  assert(response.ok, `cannot download ${LATEST} (${response.status})`);
  const latest = await response.json();
  fs.writeFileSync(path.join(CACHE, 'latest.json'), JSON.stringify(latest)); // the list of packs `zipget` reads
  const pack = (args) => execFileSync('node', [zipget, ...args], { cwd: CACHE, encoding: 'utf8', maxBuffer: 1e8 });
  const wanted = new Map(tables.map((table) => [`static/${table}.ndjson`, `${path.basename(table)}.ndjson`]));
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
  return latest;
}

/** The rows of a downloaded table; `column` is one every row has and `min` the least rows, to be sure it is the table expected. */
export function rows(name, column, min = 100) {
  const lines = fs
    .readFileSync(path.join(CACHE, `${name}.ndjson`), 'utf8')
    .split(/\r?\n/)
    .filter(Boolean);
  const list = lines.map((line) => JSON.parse(line));
  assert(list.length > min && list.every((row) => row[column]), `${name}: not the table expected (column ${column})`);
  return list;
}
