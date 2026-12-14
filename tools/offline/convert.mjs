// Elvlin rows -> the shape of the aEnigmatic datamine, the input of the old parsers (parser.mjs, unitParser.mjs).
// Checked on every Global entry of the datamine (2026-12-11): equipment 4273/4275, materia 1674/1674, passive effects
// and requirements, card restrictions, actives 24604/28212 (all but effect values Elvlin updated), LBs 3492/3584 (same),
// units: Phantom Thief Xon and Storm Seeker Esther come out as the site has them.
import assert from 'node:assert';

export const n = Number;
/** A unit row Elvlin made. A "Data dump/..." mark is an original unit put back from the Japanese archive: not theirs. */
export const madeByElvlin = (r) => !!r.provenance && !String(r.provenance).startsWith('Data dump');
const list = (s) => (s ? String(s).split(',').map(n) : []);
export const ids = (s) => (s && s !== '0' ? String(s).split(',').map(n) : []);
const ELEMENTS = ['Fire', 'Ice', 'Lightning', 'Water', 'Wind', 'Earth', 'Light', 'Dark'];
const AILMENTS = ['Poison', 'Blind', 'Sleep', 'Silence', 'Paralyze', 'Confusion', 'Disease', 'Petrify'];
const STATS = ['HP', 'MP', 'ATK', 'DEF', 'MAG', 'SPR'];
const GROWING = ['em5hx4FX', 'L0MX7edB', 'o7Ynu1XP', '6tyb58Kc', 'Y9H6TWnv', 'sa8Ewx3H'];
const ATTACK = { 0: 'Unknown', 1: 'Physical', 2: 'Magic', 3: 'Hybrid', 4: 'None' };
const named = (s, names) => {
  const values = Object.fromEntries(list(s).flatMap((v, i) => (v ? [[names[i], v]] : [])));
  return Object.keys(values).length ? values : null;
};
// "1" resists death, "1:50" half of it
const death = (s) => (s && s !== '0' ? { Death: n(s.split(':')[1] ?? 100) } : null);
// abilities and spells first, then passives: the order of the datamine
export const itemSkills = (r) => [...ids(r.GiBvPK84), ...ids(r.t42Xb3jV)];

/** Requirements of an item: "1@2" sex, "3@a:b" units, "7@rule", several joined by "&". */
export function requirements(s) {
  if (!s) return null;
  const rules = s.split('&').map((part) => {
    const [kind, value] = part.split('@');
    const values = value.split(':').map(n);
    const rule = { 1: 'SEX', 3: 'UNIT_ID', 7: 'RULE' }[kind];
    assert(rule, `requirement not known: ${part}`);
    return [rule, values.length > 1 ? values : values[0]];
  });
  return rules.length > 1 ? rules : rules[0];
}

/** Requirements of a skill: "6@21:<item>@1,…" (equipped with); the 1941 of the datamine use only it, 6p90IFnC and juA0Z4m7. */
export function skillRequirements(r) {
  // shortcut: skills limited to units (6p90IFnC) or to a switch (juA0Z4m7) are refused; add them when one comes
  assert(!r['6p90IFnC'] && !r.juA0Z4m7, `ability ${r.Ga5V42LZ}: requirements not handled`);
  if (!r.t5Q4wZ7v) return null;
  return r.t5Q4wZ7v.split(',').map((part) => {
    const match = /^6@\d+:(\d+)@1$/.exec(part);
    assert(match, `ability ${r.Ga5V42LZ}: requirement not handled: ${part}`);
    return ['EQUIP', n(match[1])];
  });
}

export function equipment(r) {
  const stats = Object.fromEntries(['fh31sk7B', 'PC97pWQj', '9NBV1XCS', 'Pn5w9dfh', '84FJM3PD', 'T8xMDAZ4'].map((c, i) => [STATS[i], n(r[c])]));
  const inflict = list(r.Jn6BbR2P).flatMap((v, i) => (v ? [ELEMENTS[i]] : []));
  const resist = named(r.D9Nb7jgd, AILMENTS) || death(r.zPu2iUK8) ? { ...named(r.D9Nb7jgd, AILMENTS), ...death(r.zPu2iUK8) } : null;
  Object.assign(stats, {
    element_resist: named(r.hn42BL3Q, ELEMENTS),
    element_inflict: inflict.length ? inflict : null,
    status_resist: resist,
    status_inflict: named(r.SxREt1M0, AILMENTS),
  });
  return {
    rarity: n(r['52KBR9qV']),
    type_id: n(r['8DZGF4Nn']),
    stats,
    requirements: requirements(r.t5Q4wZ7v),
    is_twohanded: r.fUnkv59o === '1',
    accuracy: n(r.ECbv61DK),
    dmg_variance: r.u2I6pR9T && r.u2I6pR9T !== '0' ? list(r.u2I6pR9T).map((v) => v / 100) : null,
    compendium_id: n(r.QLfe23bu),
    skills: itemSkills(r),
  };
}

export function visionCard(r, levels, conditions) {
  const stats = Object.fromEntries(GROWING.map((c, i) => [STATS[i], list(r[c])]));
  stats.element_resist = named(r.hn42BL3Q, ELEMENTS);
  stats.status_resist = named(r.D9Nb7jgd, AILMENTS);
  const skills = {};
  for (const level of levels) if (ids(level['1Zsh27mS']).length) (skills[level['7wV3QZ80']] ??= []).push(...ids(level['1Zsh27mS']));
  const restriction = {};
  for (const c of conditions) for (const skill of ids(c.a4hXTIm0)) (restriction[skill] ??= []).push(...ids(c['9qQg2zjH']));
  // shortcut: a skill limited to some units is refused; add the rule -> units lists of the 20 Japan cards (offline-ids.md) when one comes
  assert(!Object.keys(restriction).length, `card ${r['5giCMUd2']}: skills limited to some units are not handled`);
  return { rarity: n(r['9fW0TePj']), compendium_id: n(r.QLfe23bu), max_level: n(r.aU3o2D4t), stat_pattern: n(r.uk6Wh8mw), stats, skills };
}

const decoded = (t) => (t !== '' && /^-?\d+(\.\d+)?$/.test(t) ? n(t) : t);
const value = (t) => (t.includes('&') ? t.split('&').map(decoded) : t.includes(':') ? t.split(':').map(decoded) : decoded(t));
/** The effects of an ability or LB: [area, target, type, parameters] each, several separated by "@". */
export function effectsRaw(r) {
  if (!r['2kq0BpnD']) return [];
  const areas = r.oPD4yL58.split('@'), targets = r.a4hXTIm0.split('@'), params = r.Ha9G5sCS.split('@');
  return r['2kq0BpnD'].split('@').map((type, i) => [
    decoded(areas[i] ?? areas[0]),
    decoded(targets[i] ?? targets[0]),
    decoded(type),
    (params[i] ?? '') === '' ? [] : params[i].split(',').map(value),
  ]);
}

/** Hits "frame:damage:…-…", one group per damage effect ("@"). */
const hits = (s) => (s ? s.split('@').map((group) => group.split('-').map((hit) => hit.split(':').map(n))) : []);

/** An active ability (`KosY4a18` 2). Only the MP cost: the LB and EP costs are not in the row. */
export function active(r) {
  const groups = hits(r.a9DvZ70c);
  const element = list(r.Jn6BbR2P).flatMap((v, i) => (v ? [ELEMENTS[i]] : []));
  return {
    cost: +r['8cY9hejo'] ? { MP: n(r['8cY9hejo']) } : {},
    attack_type: ATTACK[r.Isb1GDe2],
    move_type: n(r.Af2Pc0Jz),
    attack_count: groups.length ? groups.map((g) => g.length) : [0],
    attack_frames: groups.length ? groups.map((g) => g.map((h) => h[0])) : [[]],
    attack_damage: groups.length ? groups.map((g) => g.map((h) => h[1])) : [[]],
    element_inflict: element.length ? element : null,
    effects_raw: effectsRaw(r),
  };
}

/** A limit burst: the effects of its row with the parameters of each level row (cost in hundredths). */
export function limitBurst(r, levels) {
  const base = active(r);
  return {
    attack_count: base.attack_count,
    attack_damage: base.attack_damage,
    attack_frames: base.attack_frames,
    move_type: base.move_type,
    damage_type: ATTACK[r.Isb1GDe2],
    element_inflict: base.element_inflict,
    levels: [...levels]
      .sort((a, b) => a['7wV3QZ80'] - b['7wV3QZ80'])
      .map((l) => [n(l['7LIoPpG9']) / 100, effectsRaw({ ...r, Ha9G5sCS: l.Ha9G5sCS })]),
  };
}

const reward = (s) => {
  const [kind, id] = String(s).split(':');
  return { 21: ['EQUIP', n(id)], 22: ['MATERIA', n(id)] }[kind] ?? null;
};

/**
 * One form of a unit (`F_UNIT_MST` row). `t`: categoryNames, unitNames, games (game id -> name), ex (`F_NV_EX_CLASS_UP_MST`),
 * acquire (`F_UNIT_SERIES_LV_ACQUIRE_MST`).
 */
export function unit(r, t) {
  const id = r['3HriTp6B'];
  const categories = list(r.GPUkhv72).map((c) => t.categoryNames.get(String(c)));
  const groups = hits(r.a9DvZ70c)[0] ?? [];
  const rarity = n(r['9fW0TePj']);
  const entry = {
    compendium_id: n(r.Z0EN6jSh),
    rarity,
    // the role categories (2000…); the datamine calls "Physical Tank" Tank
    roles: list(r.GPUkhv72)
      .filter((c) => String(c).startsWith('2000'))
      .map((c) => t.categoryNames.get(String(c)).replace('Physical Tank', 'Tank')),
    categories,
    exp_pattern: n(r['0W7g6YXS']),
    stat_pattern: n(r.uk6Wh8mw),
    stats: Object.fromEntries(GROWING.map((c, i) => [STATS[i], list(r[c])])),
    limitburst_id: n(r.PR2HIc71),
    attack_count: groups.length,
    attack_damage: [groups.map((h) => h[1])],
    attack_frames: groups.map((h) => h[0]),
    max_lb_drop: n(r.DjNRx0d6),
    ability_slots: n(r['19ykfMgL']),
    magic_affinity: list(r['5VtY0SIU']),
    element_resist: list(r.hn42BL3Q),
    status_resist: list(r.D9Nb7jgd),
    physical_resist: n(r.f67khsQZ),
    magical_resist: n(r.Q1qLbx93),
    awakening: null,
    nv_upgrade: t.ex
      .filter((e) => e.JPW8Vs40 === r.JPW8Vs40)
      .sort((a, b) => a.f8vk4JrD - b.f8vk4JrD)
      .map((e) => ({
        gil: n(e['7UR4J2SE']),
        materials: Object.fromEntries(e.KCk8u0am.split(',').map((m) => m.split(':')).map(([, item, count]) => [item, n(count)])),
        stats: Object.fromEntries(list(e['3X2V5mxS']).map((v, i) => [STATS[i], v])),
      })),
    brave_shift: n(r.rZhG3M4b),
  };
  // a unit Global changed has its Global kit in rows '1' (Elvlin ids), its Japan one in rows '0'
  const all = t.acquire.filter((a) => a.woghJa61 === id);
  const kit = all.some((a) => a['5Mgpv8hJ'] === '1') ? '1' : '0';
  const acquired = all.filter((a) => a['5Mgpv8hJ'] === kit);
  // the NV+ ranks (`f8vk4JrD`) after the others
  const ordered = [...acquired.filter((a) => a.f8vk4JrD === '0'), ...acquired.filter((a) => a.f8vk4JrD !== '0').sort((a, b) => a.f8vk4JrD - b.f8vk4JrD)];
  const skills = ordered.flatMap((a) => {
    const at = a.f8vk4JrD !== '0' ? `NV+${a.f8vk4JrD}` : n(a['2EusAP6T']) || rarity;
    const level = n(a['7wV3QZ80']);
    return [
      ...ids(a.i6kc1jN0).map((skill) => ({ rarity: at, level, type: 'MAGIC', id: skill })),
      ...ids(a['1Zsh27mS']).map((skill) => ({ rarity: at, level, type: 'ABILITY', id: skill })),
    ];
  });
  return {
    rarity_min: rarity,
    rarity_max: rarity,
    base_id: n(r.JPW8Vs40),
    name: t.unitNames.get(id),
    game_id: n(r.taQ69cIx),
    game: t.games.get(n(r.taQ69cIx)),
    sex: { 1: 'Male', 2: 'Female' }[r.UbSL8C7i] ?? 'Other',
    TMR: reward(r['9mu4boy7']),
    sTMR: reward(r.C74EmZ1I),
    equip: list(r.yY7U9TsP),
    entries: { [id]: entry },
    skills,
  };
}
