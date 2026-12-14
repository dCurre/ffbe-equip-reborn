// Adds to the site the units that Elvlin made for Exvius Offline: the `F_UNIT_MST` rows marked `provenance`, one entry
// per form (the Brave Shift too). They keep their name and have `server: 'Offline'` (an "Exvius Offline" badge on the site).
// Run it after a release of FFBE Offline: node tools/offline/units.mjs, node tools/offline/items.mjs (their TMR / STMR),
// then node tools/ids/sync.mjs (the save import). The pictures of a new unit are
// unit_ills_<id>.png and unit_icon_<id>.png in public/img/units, from the unit archives (.cpk) of the packs: see
// .claude/skills/ffbe-data-sources/scripts/cpk.cjs.
// The units, skills and LBs are given to the parser of the old site (unitParser.mjs) in the shape of the aEnigmatic
// datamine: the skills the Global datamine has come from it, the others are converted from the Elvlin rows (convert.mjs).
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { published, ROOT } from '../events/sources.mjs';
import { readJoined, writeSources } from '../skills.mjs';
import { download, rows } from '../ids/elvlin.mjs';
import { active, effectsRaw, ids, limitBurst, madeByElvlin, skillRequirements, unit } from './convert.mjs';
import { levelTable } from './lbLevels.mjs';
import { run } from './unitParser.mjs';

await download([
  ...['F_UNIT_MST', 'F_NV_EX_CLASS_UP_MST', 'F_UNIT_SERIES_LV_ACQUIRE_MST', 'F_ABILITY_MST'].map((t) => `mst_decoded/${t}`),
  ...['F_LIMITBURST_MST', 'F_LIMITBURST_LV_MST'].map((t) => `mst_decoded/${t}`),
  ...['F_TEXT_UNITS_NAME', 'F_TEXT_UNIT_SUB_CATEGORY_NAME', 'F_TEXT_ABILITY_NAME'].map((t) => `text_decoded/${t}`),
  ...['F_TEXT_ABILITY_EXPLAIN_SHORT', 'F_TEXT_LIMIT_BURST_NAME', 'F_TEXT_LIMIT_BURST_DES'].map((t) => `text_decoded/${t}`),
]);

// --- the Global datamine (aEnigmatic/ffbe, last changed 2024-09: downloaded once) ---
const DATAMINE = path.join(ROOT, '.cache', 'offline', 'ae-gl');
async function datamine(file) {
  const target = path.join(DATAMINE, file);
  if (!fs.existsSync(target)) {
    const response = await fetch(`https://raw.githubusercontent.com/aEnigmatic/ffbe/HEAD/${file}`);
    assert(response.ok, `cannot download ${file} (${response.status})`);
    fs.mkdirSync(DATAMINE, { recursive: true });
    fs.writeFileSync(target, await response.text());
  }
  return JSON.parse(fs.readFileSync(target, 'utf8'));
}
const known = {};
for (const [file, type, isActive] of [['skills_ability.json', 'ABILITY', true], ['skills_passive.json', 'PASSIVE', false], ['skills_magic.json', 'MAGIC', true]])
  for (const [id, s] of Object.entries(await datamine(file))) known[id] = { ...s, active: isActive, type };
const knownLbs = await datamine('limitbursts.json');
const enhancements = await datamine('enhancements.json');
const latentSkills = await datamine('unit_latent_skills.json');

// --- the Elvlin tables ---
const english = (table, prefix, min) => new Map(rows(table, 'key', min).map((row) => [row.key.replace(prefix, ''), row.v[0]]));
const unitRows = rows('F_UNIT_MST', '3HriTp6B');
const t = {
  categoryNames: english('F_TEXT_UNIT_SUB_CATEGORY_NAME', 'MST_UNIT_SUB_CATEGORY_NAME_', 50),
  unitNames: english('F_TEXT_UNITS_NAME', 'MST_UNIT_NAME_'),
  ex: rows('F_NV_EX_CLASS_UP_MST', 'JPW8Vs40'),
  acquire: rows('F_UNIT_SERIES_LV_ACQUIRE_MST', 'woghJa61'),
};
const abilities = new Map(rows('F_ABILITY_MST', 'Ga5V42LZ').map((r) => [r.Ga5V42LZ, r]));
const abilityNames = english('F_TEXT_ABILITY_NAME', 'MST_ABILITY_NAME_');
const abilityTexts = english('F_TEXT_ABILITY_EXPLAIN_SHORT', 'MST_ABILITY_SHORTDESCRIPTION_');
const lbRows = new Map(rows('F_LIMITBURST_MST', 'PR2HIc71').map((r) => [r.PR2HIc71, r]));
const lbLevels = rows('F_LIMITBURST_LV_MST', 'PR2HIc71');
const lbNames = english('F_TEXT_LIMIT_BURST_NAME', 'MST_LIMITBURST_NAME_');
const lbTexts = english('F_TEXT_LIMIT_BURST_DES', 'MST_LIMITBURST_DESCRIPTION_');

// the datamine has the Japanese names of some skills Global never released
const JAPANESE = /[\u3040-\u30ff\u4e00-\u9faf\uff00-\uffef]/;
for (const [id, s] of Object.entries(known)) if (JAPANESE.test(s.name ?? '') && abilityNames.has(id)) s.name = abilityNames.get(id);

// icon id -> picture: the one most datamine skills with that icon id have
const votes = new Map();
for (const [id, s] of Object.entries(known)) {
  const r = abilities.get(id);
  if (!r || !s.icon) continue;
  const count = votes.get(r['0HUPxDf1']) ?? new Map();
  count.set(s.icon, (count.get(s.icon) ?? 0) + 1);
  votes.set(r['0HUPxDf1'], count);
}
const icon = (r) => known[r['0HUPxDf1']]?.icon ?? [...(votes.get(r['0HUPxDf1']) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0];

/** A skill the datamine does not have. Elvlin has one text per skill: on the first effect, not repeated on the others. */
function convertSkill(id) {
  const r = abilities.get(id);
  if (!r) return undefined;
  const raw = effectsRaw(r);
  const base = {
    name: abilityNames.get(id),
    icon: icon(r),
    unique: r.z1q8AIXD === '0',
    effects: raw.map((_, i) => [i ? '' : (abilityTexts.get(id) ?? '')]),
    requirements: skillRequirements(r),
  };
  if (r.KosY4a18 === '1') return { ...base, effects_raw: raw, active: false, type: 'PASSIVE' };
  // shortcut: the LB and EP costs of an active are not in the row, only MP; read them when a unit has such an active
  return { ...base, ...active(r), active: true, type: 'ABILITY' };
}
const converted = new Map();
// the parser asks for skills by id, also the ones a skill names (e.g. the abilities a passive unlocks)
const skills = new Proxy(known, {
  get(target, id) {
    if (typeof id !== 'string' || id in target) return target[id];
    if (!converted.has(id)) converted.set(id, convertSkill(id));
    return converted.get(id);
  },
});
function convertLb(id) {
  const r = lbRows.get(id);
  if (!r) return undefined;
  const lb = { name: lbNames.get(id), ...limitBurst(r, lbLevels.filter((l) => l.PR2HIc71 === id)) };
  const text = (level) => level[1].map(() => [lbTexts.get(id) ?? '']);
  return { ...lb, min_level: text(lb.levels[0]), max_level: text(lb.levels.at(-1)) };
}
const lbs = new Proxy(knownLbs, { get: (target, id) => (typeof id !== 'string' || id in target ? target[id] : convertLb(id)) });

/** The four unit files of the site for these forms (no leader skill: the site adds it apart). */
function parse(formIds) {
  const units = Object.fromEntries(formIds.map((id) => [id, unit(unitRows.find((r) => r['3HriTp6B'] === id), t)]));
  for (const id of formIds) {
    // shortcut: spells come only from the datamine; convert the F_MAGIC_MST rows when a unit learns a new one
    for (const s of units[id].skills.filter((s) => s.type === 'MAGIC')) assert(known[s.id], `unit ${id}: spell ${s.id} not in the datamine`);
  }
  // a parsed copy: the parser changes the datamine objects it reads
  const out = run(units, skills, lbs, structuredClone(enhancements), structuredClone(latentSkills));
  // the effect texts of the datamine name some skills in Japanese: "Gain <name> (514535)"
  const english = JSON.stringify(out).replace(new RegExp(`${JAPANESE.source}[^()"]*? \\((\\d+)\\)`, 'g'), (text, id) =>
    abilityNames.has(id) ? `${abilityNames.get(id)} (${id})` : text,
  );
  return JSON.parse(english);
}

// self-check: a Global unit Elvlin has too (Phantom Thief Xon) comes out as the site has it
const SITE_FILES = ['units', 'unitsWithPassives', 'unitsWithSkill', 'unitSearch'];
// the units with their skills come from the sources: the published file leaves the Japanese names out
const site = Object.fromEntries(
  SITE_FILES.map((file) => [file, file === 'unitsWithSkill' ? readJoined().units : JSON.parse(fs.readFileSync(published(file), 'utf8'))]),
);
const form = (data, id) => (Array.isArray(data) ? data.find((u) => u.id === id) : data[id]);
const check = parse(['401016307', '401016317']);
for (const file of SITE_FILES)
  for (const id of ['401016307', '401016317']) {
    const { leaderSkill, ...expected } = form(site[file], id);
    assert.deepStrictEqual(form(check[file], id), expected, `Phantom Thief Xon: ${file} ${id}`);
  }

// --- the units Elvlin made ---
const offline = unitRows.filter(madeByElvlin);
for (const r of offline) {
  // shortcut: no leader skill (the site adds them with their own tool); read `Uv6Rj1b0` when a unit has one
  assert.strictEqual(r.Uv6Rj1b0, '0', `unit ${r['3HriTp6B']}: leader skills are not handled`);
  for (const kind of ['ills', 'icon'])
    assert(fs.existsSync(path.join(ROOT, 'public', 'img', 'units', `unit_${kind}_${r['3HriTp6B']}.png`)), `unit ${r['3HriTp6B']}: unit_${kind} picture missing`);
}
const out = parse(offline.map((r) => r['3HriTp6B']));
assert(!JAPANESE.test(JSON.stringify(out)), 'Japanese text left in the units');
for (const s of converted.values()) assert(s?.name, 'a skill the units need is in no table');
const forms = Object.values(out.units);
assert(forms.some((u) => u.id === '820990407'), 'Christmas Thief Xon is missing');
for (const file of ['units', 'unitsWithPassives', 'unitsWithSkill'])
  for (const u of Object.values(out[file])) u.server = 'Offline';

// --- merged into the site files: a unit already there is replaced ---
for (const file of SITE_FILES) {
  const data = site[file];
  if (Array.isArray(data)) {
    const added = new Set(out[file].map((u) => u.id));
    site[file] = [...data.filter((u) => !added.has(u.id)), ...out[file]];
  } else Object.assign(data, out[file]);
  fs.writeFileSync(published(file), JSON.stringify(site[file]));
  if (file === 'unitsWithSkill') writeSources({ units: site[file] }); // the source of the generated file
}
const released = JSON.parse(fs.readFileSync(published('releasedUnits'), 'utf8'));
for (const u of Object.values(out.units)) released[u.id] = { type: 'unknown', name: u.name };
fs.writeFileSync(published('releasedUnits'), JSON.stringify(released));
// the levels of their LBs: the ones of the Global datamine are there already
const limitBursts = JSON.parse(fs.readFileSync(published('limitBursts'), 'utf8'));
JSON.stringify(out, (_, value) => {
  if (value?.minEffects && (!limitBursts[value.id] || !knownLbs[value.id])) limitBursts[value.id] = levelTable(lbs[value.id], skills);
  return value;
});
fs.writeFileSync(published('limitBursts'), JSON.stringify(limitBursts));
for (const u of Object.values(out.units)) console.log(u.id, u.name);
console.log('converted skills', [...converted.keys()].join(', '));
