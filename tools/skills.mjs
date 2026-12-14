// The skills are written once, in data/skills.json; data/units.json holds the units with references to them, and so
// do the other sources that carry skills (`FILES`). `joinSkills` / `joinFile` rebuild the files of public/ALL from
// them, `splitSkills` does the reverse.
//
// data/skills.json: id -> { name, jpname?, <what the skill is>, variants?: { <key>: <the fields that differ> } }
// reference: { id, v?: variant key, rarity?, level?, exLevel?, unlockedBy?, lc?: levelCondition by effect index,
//              name?: only when this unit names the skill differently }
// in the other sources the reference is { $skill: id, v?, h?, name?, lc?... }: their effects carry the animation
// (`frames`, `repartition`), kept once as `hits` of the skill (h: true), or as they are here when they differ

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SKILLS_FILE = path.join(ROOT, 'data', 'skills.json');
export const UNITS_FILE = path.join(ROOT, 'data', 'units.json');
/** The other sources with skills, by the name of the file they give in public/ALL. */
export const FILES = {
    data: path.join(ROOT, 'data', 'items.json'),
    visionCards: path.join(ROOT, 'data', 'visionCards.json'),
    esperBoards: path.join(ROOT, 'data', 'esperBoards.json'),
};

export const JAPANESE = /[぀-ヿ一-鿿]/;
const LISTS = ['actives', 'passives', 'magics'];
const PER_UNIT = ['rarity', 'level', 'exLevel', 'unlockedBy'];

/** The same text for the same value, whatever the order of its keys. */
const stable = (value) =>
    JSON.stringify(value, (key, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));

const isJp = (unit) => unit.server === 'JP';

/** The key with the most uses, among the Global ones when there are any. */
function mostUsed(uses) {
    const all = [...uses];
    const global = all.filter(([, u]) => u.global);
    return (global.length ? global : all).sort((a, b) => b[1].global - a[1].global || b[1].all - a[1].all)[0][0];
}

function count(map, key, jp) {
    const uses = map.get(key) ?? map.set(key, { global: 0, jp: 0, all: 0 }).get(key);
    uses.all++;
    uses[jp ? 'jp' : 'global']++;
}

/** Splits one skill of a unit into what the skill is (`body`) and what is the unit's (`own`). */
function parts(skill) {
    const { id, name, jpname, ...rest } = skill;
    const own = {};
    const body = {};
    for (const [key, value] of Object.entries(rest)) (PER_UNIT.includes(key) ? own : body)[key] = value;
    if (body.effects?.some((e) => e.effect?.levelCondition !== undefined)) {
        own.lc = {};
        body.effects = body.effects.map((e, i) => {
            if (e.effect?.levelCondition === undefined) return e;
            const { levelCondition, ...effect } = e.effect;
            own.lc[i] = levelCondition;
            return { ...e, effect };
        });
    }
    return { id, name, jpname: jpname ?? (JAPANESE.test(name) ? name : undefined), body, own };
}

const isSkill = (o) => o.id !== undefined && Array.isArray(o.effects) && o.effects.every((e) => e && typeof e === 'object' && ('effect' in e || 'desc' in e));

/** A copy of `data` with every object `is` picks replaced by what `change` makes of it. */
function replace(data, is, change) {
    if (Array.isArray(data)) return data.map((v) => replace(v, is, change));
    if (!data || typeof data !== 'object') return data;
    if (is(data)) return change(data);
    return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, replace(v, is, change)]));
}

/** The parts of a skill outside the units: the animation of its effects apart. */
function fileParts(skill) {
    const { id, name, body, own } = parts(skill);
    const hits = {};
    body.effects = body.effects.map((e, i) => {
        if (e.effect?.frames === undefined && e.effect?.repartition === undefined) return e;
        const { frames, repartition, ...effect } = e.effect;
        hits[i] = { ...(frames !== undefined && { frames }), ...(repartition !== undefined && { repartition }) };
        return { ...e, effect };
    });
    return { id, name, body, own, hits: Object.keys(hits).length ? hits : undefined };
}

export function splitSkills(units, files = {}) {
    const found = new Map();
    const entryOf = (id) =>
        found.get(String(id)) ??
        found.set(String(id), { names: new Map(), jpnames: new Map(), bodies: new Map(), values: new Map(), fileNames: new Map(), fileBodies: new Map(), hits: new Map() }).get(String(id));
    for (const unit of Object.values(units)) {
        for (const list of LISTS) {
            for (const skill of unit[list] ?? []) {
                const { id, name, jpname, body } = parts(skill);
                const entry = entryOf(id);
                const key = stable(body);
                count(entry.names, name, isJp(unit));
                if (jpname) count(entry.jpnames, jpname, isJp(unit));
                count(entry.bodies, key, isJp(unit));
                entry.values.set(key, body);
            }
        }
    }
    for (const data of Object.values(files)) {
        replace(data, isSkill, (skill) => {
            const { id, name, body, hits } = fileParts(skill);
            const entry = entryOf(id);
            const key = stable(body);
            count(entry.fileNames, name, false);
            count(entry.fileBodies, key, false);
            entry.values.set(key, body);
            if (hits) count(entry.hits, stable(hits), false);
            return skill;
        });
    }

    const skills = {};
    const variantKeys = new Map();
    for (const [id, entry] of [...found].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))) {
        // the units say what a skill is; the other sources add variants
        const base = mostUsed(entry.bodies.size ? entry.bodies : entry.fileBodies);
        const byUses = (bodies) => [...bodies].filter(([key]) => key !== base).sort((a, b) => b[1].all - a[1].all);
        const others = byUses(entry.bodies).concat(byUses(entry.fileBodies).filter(([key]) => !entry.bodies.has(key)));
        const jp = !entry.bodies.size || entry.bodies.get(base).jp ? undefined : others.find(([, uses]) => uses.jp)?.[0];
        const keys = new Map([[base, undefined]]);
        const skill = { name: mostUsed(entry.names.size ? entry.names : entry.fileNames) };
        if (entry.jpnames.size && mostUsed(entry.jpnames) !== skill.name) skill.jpname = mostUsed(entry.jpnames);
        Object.assign(skill, entry.values.get(base));
        let letter = 'b';
        for (const [key] of others) {
            const variant = key === jp ? 'jp' : letter;
            if (key !== jp) letter = String.fromCharCode(letter.charCodeAt(0) + 1);
            keys.set(key, variant);
            const body = entry.values.get(key);
            const baseBody = entry.values.get(base);
            const changes = {};
            for (const field of new Set([...Object.keys(baseBody), ...Object.keys(body)])) {
                if (stable(body[field]) !== stable(baseBody[field])) changes[field] = body[field] ?? null; // null: the variant has no such field
            }
            (skill.variants ??= {})[variant] = changes;
        }
        if (entry.hits.size) skill.hits = JSON.parse(mostUsed(entry.hits));
        skills[id] = skill;
        variantKeys.set(id, keys);
    }

    const refs = {};
    for (const [unitId, unit] of Object.entries(units)) {
        const ref = { ...unit };
        for (const list of LISTS) {
            if (!unit[list]) continue;
            ref[list] = unit[list].map((s) => {
                const { id, name, body, own } = parts(s);
                const v = variantKeys.get(String(id)).get(stable(body));
                return { id, ...(v && { v }), ...own, ...(name !== skills[id].name && { name }) };
            });
        }
        refs[unitId] = ref;
    }

    const fileRefs = Object.fromEntries(
        Object.entries(files).map(([file, data]) => [
            file,
            replace(data, isSkill, (s) => {
                const { id, name, body, own, hits } = fileParts(s);
                const v = variantKeys.get(String(id)).get(stable(body));
                const h = hits && (stable(hits) === stable(skills[id].hits) ? true : hits);
                return { $skill: id, ...(v && { v }), ...(h && { h }), ...own, ...(name !== skills[id].name && { name }) };
            }),
        ]),
    );
    return { skills, units: refs, files: fileRefs };
}

function resolve(ref, skills, jp) {
    const { id, v, name, lc, ...own } = ref;
    const { name: common, jpname, variants, hits, ...body } = skills[id];
    for (const [field, value] of Object.entries(v ? variants[v] : {})) {
        if (value === null) delete body[field];
        else body[field] = value;
    }
    if (lc) body.effects = body.effects.map((e, i) => (lc[i] === undefined ? e : { ...e, effect: { ...e.effect, levelCondition: lc[i] } }));
    // the Japanese name goes with the Japanese units: the formulas of the builder find a skill by it too
    return { name: name ?? common, ...(jp && jpname && { jpname }), id, ...body, ...own };
}

export function joinSkills(refs, skills) {
    const units = {};
    for (const [unitId, ref] of Object.entries(refs)) {
        const unit = { ...ref };
        for (const list of LISTS) if (ref[list]) unit[list] = ref[list].map((s) => resolve(s, skills, isJp(ref)));
        units[unitId] = unit;
    }
    return units;
}

/** A source of `FILES` with its skills in place of the references. */
export function joinFile(refs, skills) {
    return replace(refs, (o) => o.$skill !== undefined, ({ $skill: id, h, ...ref }) => {
        const skill = resolve({ id, ...ref }, skills, false);
        const hits = h === true ? skills[id].hits : h;
        if (hits) skill.effects = skill.effects.map((e, i) => (hits[i] ? { ...e, effect: { ...e.effect, ...hits[i] } } : e));
        return skill;
    });
}

/** One entry per line: a change to a skill or a unit is one line of the diff. */
function write(file, data) {
    const [open, close] = Array.isArray(data) ? '[]' : '{}';
    const lines = Array.isArray(data)
        ? data.map((value) => JSON.stringify(value))
        : Object.entries(data).map(([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${open}\n${lines.join(',\n')}\n${close}\n`);
}

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** The units and the other files with their skills, as the sources give them. */
export function readJoined() {
    const skills = read(SKILLS_FILE);
    const files = Object.fromEntries(Object.entries(FILES).map(([name, file]) => [name, joinFile(read(file), skills)]));
    return { units: joinSkills(read(UNITS_FILE), skills), ...files };
}

/** Writes all the sources: what is not given stays as it is. */
export function writeSources(changes) {
    const { units, ...files } = { ...(fs.existsSync(FILES.data) && readJoined()), ...changes };
    const split = splitSkills(units, files);
    write(SKILLS_FILE, split.skills);
    write(UNITS_FILE, split.units);
    for (const [name, data] of Object.entries(split.files)) write(FILES[name], data);
}
