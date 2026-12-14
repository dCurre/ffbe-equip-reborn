// Adds to the site the equipment, materia and vision cards that Elvlin made for Exvius Offline: the rows of the tables
// marked `provenance`, and the TMR / STMR of its own units. They keep their name and have
// `server: 'Offline'`: the site shows an "Exvius Offline" badge (the filter that leaves out the Japan items leaves them out too).
// Run it after a release of FFBE Offline: node tools/offline/items.mjs, then node tools/ids/sync.mjs (the save import).
// The Elvlin rows are put in the shape of the aEnigmatic datamine (convert.mjs) and given to the parser of the old site (parser.mjs).
import { writeSources } from '../skills.mjs';
import assert from 'node:assert';
import fs from 'node:fs';
import { published } from '../events/sources.mjs';
import { download, rows } from '../ids/elvlin.mjs';
import { effectsRaw, equipment, ids, itemSkills, madeByElvlin, n, visionCard } from './convert.mjs';
import { setup, treatItem, treatVisionCard } from './parser.mjs';

await download([
  ...['F_EQUIP_ITEM_MST', 'F_MATERIA_MST', 'F_VISION_CARD_MST', 'F_VISION_CARD_LV_ACQUIRE_MST'].map((t) => `mst_decoded/${t}`),
  ...['F_VISION_CARD_ABILITY_ACT_COND_MST', 'F_ABILITY_MST', 'F_UNIT_MST'].map((t) => `mst_decoded/${t}`),
  ...['F_TEXT_ITEM_EQUIP_NAME', 'F_TEXT_MATERIA_NAME', 'F_TEXT_VISION_CARD_NAME', 'F_TEXT_ABILITY_NAME'].map((t) => `text_decoded/${t}`),
  ...['F_TEXT_ABILITY_EXPLAIN_SHORT', 'F_TEXT_MATERIA_EXPLAIN_SHORT'].map((t) => `text_decoded/${t}`),
]);

// --- the tables ---
const english = (table, prefix) => new Map(rows(table, 'key').map((row) => [row.key.replace(prefix, ''), row.v[0]]));
const abilities = new Map(rows('F_ABILITY_MST', 'Ga5V42LZ').map((r) => [r.Ga5V42LZ, r]));
const abilityNames = english('F_TEXT_ABILITY_NAME', 'MST_ABILITY_NAME_');
const abilityTexts = english('F_TEXT_ABILITY_EXPLAIN_SHORT', 'MST_ABILITY_SHORTDESCRIPTION_');
const units = rows('F_UNIT_MST', '3HriTp6B');
const tables = {
  equipment: { rows: rows('F_EQUIP_ITEM_MST', 'J1YX9kmM'), id: 'J1YX9kmM', names: english('F_TEXT_ITEM_EQUIP_NAME', 'MST_EQUIP_ITEM_NAME_') },
  materia: { rows: rows('F_MATERIA_MST', 'H5jBL0Vf'), id: 'H5jBL0Vf', names: english('F_TEXT_MATERIA_NAME', 'MST_MATERIA_NAME_') },
};
const materiaTexts = english('F_TEXT_MATERIA_EXPLAIN_SHORT', 'MST_MATERIA_SHORTDESCRIPTION_');
const cards = rows('F_VISION_CARD_MST', '5giCMUd2');
const cardNames = english('F_TEXT_VISION_CARD_NAME', 'MST_VISION_CARD_NAME_');
const cardLevels = rows('F_VISION_CARD_LV_ACQUIRE_MST', '5giCMUd2');
const cardConditions = rows('F_VISION_CARD_ABILITY_ACT_COND_MST', '5giCMUd2');

/** The skills of the items, as the parser wants them. */
function skill(id) {
  const r = abilities.get(String(id));
  assert(r, `ability ${id} not found`);
  // shortcut: only passives without requirements; the 1941 requirements of the datamine are in 6p90IFnC, t5Q4wZ7v and juA0Z4m7
  assert(r.KosY4a18 === '1', `ability ${id}: only passives are handled`);
  assert(!r['6p90IFnC'] && !r.t5Q4wZ7v && !r.juA0Z4m7, `ability ${id}: passives with requirements are not handled`);
  // z1q8AIXD 0: the skill does not stack (240 of 240 in the datamine)
  return { name: abilityNames.get(String(id)), unique: r.z1q8AIXD === '0', effects: [], effects_raw: effectsRaw(r), requirements: null };
}
const skillsOf = (ids) => setup({}, Object.fromEntries(ids.map((id) => [id, skill(id)])), {}, {});

/** "[name]: text" for the skills the parser leaves out: an effect Elvlin made for Exvius Offline has no effect row. */
const customTexts = (ids) =>
  ids.filter((id) => !effectsRaw(abilities.get(String(id))).length).map((id) => `[${abilityNames.get(String(id))}]:${abilityTexts.get(String(id)).replace(/^Lv\. \d+: /, '')}`);

// --- the items Elvlin made: marked rows, and the TMR (`9mu4boy7`) and STMR (`C74EmZ1I`) of its units ---
const site = new Map(Object.entries(JSON.parse(fs.readFileSync(published('units'), 'utf8'))));
const access = new Map();
for (const unit of units.filter(madeByElvlin)) {
  const id = unit['3HriTp6B'];
  // shortcut: only NV units (id ending in 07, 17…): another rarity needs the TMR-<rarity>* of its own
  assert(/\d7$/.test(id), `unit ${id}: only NV units are handled`);
  const [tmr, stmr] = [unit['9mu4boy7'], unit.C74EmZ1I].map((reward) => reward.split(':')[1]);
  // the first form, not its Brave Shift
  if (tmr && !access.has(tmr)) access.set(tmr, { access: 'TMR-7*', unit: id, key: 'tmrUnit' });
  if (stmr && !access.has(stmr)) access.set(stmr, { access: 'STMR', unit: id, key: 'stmrUnit' });
}

function item(kind, r) {
  const { id, names } = tables[kind];
  const itemId = r[id];
  const name = names.get(itemId);
  const input = kind === 'materia' ? { compendium_id: n(r.QLfe23bu), skills: itemSkills(r) } : equipment(r);
  if (kind === 'materia') input.unique = /not stackable|one copy per unit/i.test(materiaTexts.get(itemId) ?? '');
  Object.assign(input, { name, strings: { name: [name] } });
  const result = { items: [] };
  treatItem({ [itemId]: input }, itemId, result, skillsOf(input.skills));
  assert.strictEqual(result.items.length, 1, `${name}: one entry expected`);
  const [out] = result.items;
  const special = customTexts(input.skills);
  if (special.length) out.special = [...(out.special ?? []), ...special];
  const source = access.get(itemId);
  out.access = [source?.access ?? 'unknown'];
  if (source && site.has(source.unit)) out[source.key] = source.unit;
  return { ...out, name, server: 'Offline' };
}

function card(r) {
  const id = r['5giCMUd2'];
  const levels = cardLevels.filter((l) => l['5giCMUd2'] === id);
  const input = { ...visionCard(r, levels, cardConditions.filter((c) => c['5giCMUd2'] === id)), name: cardNames.get(id) };
  const skillIds = Object.values(input.skills).flat();
  const out = treatVisionCard(input, id, skillsOf(skillIds));
  // the skills Elvlin made come in the levels that give them
  for (const level of levels)
    for (const text of customTexts(ids(level['1Zsh27mS']))) {
      const from = n(level['7wV3QZ80']) - 1;
      out.levels.slice(from).forEach((stats) => (stats.special = [...(stats.special ?? []), text]));
    }
  return { id, name: input.name, type: 'visionCard', access: ['unknown'], sortId: out.sortId, levels: out.levels, server: 'Offline' };
}

// self-check: a Global item with a non-stacking passive comes out as the site has it
const siteData = JSON.parse(fs.readFileSync(published('data'), 'utf8'));
const die = item('equipment', tables.equipment.rows.find((r) => r.J1YX9kmM === '409006700'));
for (const key of ['type', 'rarity', 'sortId', 'evade', 'notStackableSkills'])
  assert.deepStrictEqual(die[key], siteData.find((i) => i.id === '409006700')[key], `Twenty-sided Die: ${key}`);

const items = [
  ...['equipment', 'materia'].flatMap((kind) =>
    tables[kind].rows.filter((r) => r.provenance || access.has(r[tables[kind].id])).map((r) => item(kind, r)),
  ),
];
const visionCards = cards.filter((r) => r.provenance).map(card);
assert(items.some((i) => i.id === '1500990407') && visionCards.some((c) => c.id === '873199001'), 'the first Exvius Offline items are missing');

// --- merged into the site files: an item already there is replaced ---
function merge(file, added) {
  const all = JSON.parse(fs.readFileSync(published(file), 'utf8'));
  const ids = new Set(added.map((i) => i.id));
  const merged = [...all.filter((i) => !ids.has(i.id)), ...added];
  fs.writeFileSync(published(file), JSON.stringify(merged));
  writeSources({ [file]: merged }); // the source of the built file
}
merge('data', items);
merge('visionCards', visionCards);
for (const i of [...items, ...visionCards]) console.log(i.id, i.name);
