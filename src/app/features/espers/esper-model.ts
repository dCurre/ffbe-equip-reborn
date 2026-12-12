import { baseStats } from '../../../core/constants/base-lists';
import { importBoardConversion, importBoardOuter } from '../../../core/constants/game-ids';
import { percentValues } from '../../../core/constants/stat-values';
import type { CoreEsper } from '../../../core/builder/build-types';
import type { Skill } from '../../../core/skill-data';
import { fields, text, texts } from '../../shared/helpers/unknown-values';

// The rules of the Esper training board: SP, stats, what a node gives and the shared link. No DOM, no Angular.
// The saved shape of an owned Esper is the one of the old site (the Drive file `espers_<server>.json`): the unit builder reads it.

export type Stat = 'hp' | 'mp' | 'atk' | 'def' | 'mag' | 'spr';
export interface Resist {
  name: string;
  percent: number;
}
export interface Killer {
  name: string;
  physical?: number;
  magical?: number;
}
export interface Conditional {
  equipedCondition?: string;
  icon?: string;
  [key: string]: unknown;
}
export interface Evade {
  physical?: number;
  magical?: number;
}
export type StatBonus = Record<Stat, number>;

/** What a node and an owned Esper have in common: the effects that can be added up. */
interface Effects {
  resist?: Resist[];
  killers?: Killer[];
  /** the killers of the Galvanite nodes (Stat Break): a bucket of their own, capped at 50% per race, on top of the 300% of the killers */
  limitKillers?: Killer[];
  esperStatsBonus?: { all: StatBonus };
  lbPerTurn?: { min: number; max?: number };
  lbFillRate?: number;
  lbDamage?: number;
  jumpDamage?: number;
  evade?: Evade;
  conditional?: Conditional[];
}

export interface BoardNode extends Omit<Effects, 'esperStatsBonus'> {
  position: [number, number];
  cost: { SP: number; [item: string]: number };
  children: BoardNode[];
  special?: string[];
  /** the damage ability the node teaches, as the units and items have it (the Builder goal offers it) */
  skills?: Skill[];
  esperStatsBonus?: StatBonus;
  [stat: string]: unknown;
}

export interface EsperBoard {
  stats: Record<string, Record<string, [number, number]>>;
  resist: Record<string, Resist[]>;
  statPattern: Record<string, number>;
  nodes: BoardNode[];
  progression: Record<string, number[]>;
}

/** The evocation of one rarity (`summon` of `espers.json`): the damage part is left out for the ones that do not hurt. */
export interface EsperSummon {
  name?: string;
  type?: 'physical' | 'magical';
  element?: string;
  modifier?: number;
  evo?: string;
  effects: string[];
}

export interface EsperInfo {
  id: string;
  name: string;
  /** one evocation per rarity */
  summon?: EsperSummon[];
  /** the highest rarity (stars) of the Esper, 3 or 1: the name comes from the game data and is not a level (see `LEVEL_RANGE`) */
  maxLevel: number;
}

export interface OwnedEsper extends Effects {
  name: string;
  id: string;
  rarity: number;
  level: number;
  selectedSkills: string[];
  [stat: string]: unknown;
}

/** What the link of an Esper board holds. */
export type EsperLinkFields = Pick<OwnedEsper, 'name' | 'rarity' | 'level' | 'selectedSkills'>;

/** The levels of each rarity: any rarity can go down to level 1. */
export const LEVEL_RANGE: Record<number, { min: number; max: number }> = {
  1: { min: 1, max: 30 },
  2: { min: 1, max: 40 },
  3: { min: 1, max: 60 },
};

export function clampLevel(level: number, rarity: number): number {
  const { min, max } = LEVEL_RANGE[rarity];
  return Math.min(Math.max(level, min), max);
}

/** Rarity 3 gains one point per level after the first (0 to 60), the same in both stat patterns. */
const LINEAR_PROGRESSION: number[] = Array.from({ length: LEVEL_RANGE[3].max }, (_, level) => (level ? level + 1 : 0));

/** Percent of the stat gain reached at each level, by stat pattern and rarity. */
const STATS_PROGRESSION: Record<number, Record<number, number[]>> = {
  1: {
    1: [
      0, 3, 7, 10, 14, 17, 21, 24, 28, 31, 35, 38, 42, 45, 49, 52, 55, 58, 62, 65, 69, 72, 76, 79, 83, 86, 90, 93, 97,
      100,
    ],
    2: [
      0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 37, 40, 43, 46, 49, 52, 55, 58, 61, 64, 67, 70,
      73, 76, 79, 82, 85, 88, 91, 94, 97, 100,
    ],
    3: LINEAR_PROGRESSION,
  },
  2: {
    1: [
      0, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 21, 24, 27, 30, 33, 37, 41, 45, 49, 54, 59, 64, 69, 75, 81, 87, 93, 100,
    ],
    2: [
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 37, 40, 43, 46, 49, 52, 56,
      60, 64, 68, 72, 77, 82, 88, 94, 100,
    ],
    3: LINEAR_PROGRESSION,
  },
};

export const positionString = (x: number, y: number): string => `${x < 0 ? `m${-x}` : x}_${y < 0 ? `m${-y}` : y}`;

const parseCoordinate = (token: string): number =>
  token.startsWith('m') ? -Number.parseInt(token.slice(1)) : Number.parseInt(token);

export function parsePosition(text: string): { x: number; y: number } {
  const [x, y] = text.split('_');
  return { x: parseCoordinate(x), y: parseCoordinate(y) };
}

/** Distance from the center of the board, in hexagons. */
export const distance = (x: number, y: number): number => (Math.abs(x) + Math.abs(x - y) + Math.abs(y)) / 2;

/** The nodes from the first one down to (x, y), or null when there is no node there. */
export function findPathTo(x: number, y: number, nodes: BoardNode[], path: BoardNode[] = []): BoardNode[] | null {
  for (const node of nodes) {
    const here = [...path, node];
    if (node.position[0] === x && node.position[1] === y) return here;
    const found = findPathTo(x, y, node.children, here);
    if (found) return found;
  }
  return null;
}

export function calculateSp(board: EsperBoard, esper: OwnedEsper): { used: number; available: number } {
  let available = 0;
  for (let rarity = 1; rarity < esper.rarity; rarity++) {
    for (const sp of board.progression[rarity]) available += sp;
  }
  for (let level = 0; level < esper.level; level++) available += board.progression[esper.rarity][level];
  const used = (nodes: BoardNode[]): number =>
    nodes.reduce(
      (sum, node) =>
        esper.selectedSkills.includes(positionString(...node.position))
          ? sum + node.cost.SP + used(node.children)
          : sum,
      0,
    );
  return { used: used(board.nodes), available };
}

/** Recomputes the six stats of the Esper from its rarity, level and selected nodes (the same rounding as the old site). */
/** The Espers whose 3★ stat range is the one of level 60 (the wiki lists their maximum at 60), not of level 100 like the others. */
const FULL_AT_MAX_LEVEL = new Set(['Asura']);

export function updateStats(board: EsperBoard, esper: OwnedEsper): void {
  const progression = STATS_PROGRESSION[board.statPattern[esper.rarity]][esper.rarity];
  const scale = esper.rarity === 3 && FULL_AT_MAX_LEVEL.has(esper.name) ? 100 / LEVEL_RANGE[3].max : 1;
  for (const stat of baseStats) {
    const [min, max] = board.stats[esper.rarity][stat.toUpperCase()];
    esper[stat] = Math.round(min + ((max - min) * progression[esper.level - 1] * scale) / 100);
  }
  const addSelected = (nodes: BoardNode[]): void => {
    for (const node of nodes) {
      if (!esper.selectedSkills.includes(positionString(...node.position))) continue;
      for (const stat of baseStats) if (node[stat]) esper[stat] = (esper[stat] as number) + (node[stat] as number);
      addSelected(node.children);
    }
  };
  addSelected(board.nodes);
}

/** The bonus of the Esper to the unit that equips it (percent of the stat, plus the ST Reflection Boost). */
/** The stat of an Esper, rounded. */
export function statValue(esper: OwnedEsper, stat: Stat): number {
  return Math.round(esper[stat] as number);
}

export function statBonus(esper: OwnedEsper, stat: Stat): number {
  const boost = esper.esperStatsBonus?.all[stat];
  return Math.floor(((esper[stat] as number) * (1 + (boost ? boost / 100 : 0))) / 100);
}

/** The resistances the selected nodes add to the ones of the rarity. */
export function nodesResist(board: EsperBoard, esper: OwnedEsper): Resist[] {
  const total: Resist[] = [];
  const walk = (nodes: BoardNode[]): void =>
    nodes.forEach((node) => {
      if (esper.selectedSkills.includes(positionString(...node.position))) {
        for (const { name, percent } of node.resist ?? []) {
          const entry = total.find((r) => r.name === name);
          if (entry) entry.percent += percent;
          else total.push({ name, percent });
        }
      }
      walk(node.children);
    });
  walk(board.nodes);
  return total;
}

/** How far from the center the board goes: one ring per star, and at 3 stars also the outer ring of the Galvanite nodes. */
export const boardReach = (rarity: number): number => (rarity < 3 ? rarity + 1 : 5);

/** A node that is not part of the board of this rarity. */
export const isOutsideBoard = (node: BoardNode, rarity: number): boolean =>
  distance(...node.position) > boardReach(rarity);

type KillerField = 'killers' | 'limitKillers';

function addKillers(esper: OwnedEsper, killers: Killer[], field: KillerField = 'killers'): void {
  const list = (esper[field] ??= []);
  for (const { name, physical, magical } of killers) {
    let data = list.find((k) => k.name === name);
    if (!data) list.push((data = { name }));
    if (physical) data.physical = (data.physical ?? 0) + physical;
    if (magical) data.magical = (data.magical ?? 0) + magical;
  }
}

function removeKillers(esper: OwnedEsper, killers: Killer[], field: KillerField = 'killers'): void {
  for (const killer of killers) {
    const index = esper[field]?.findIndex((k) => k.name === killer.name) ?? -1;
    if (index < 0) continue;
    const data = esper[field]![index];
    for (const kind of ['physical', 'magical'] as const) {
      if (!killer[kind]) continue;
      data[kind] = (data[kind] ?? 0) - killer[kind];
      if (data[kind] === 0) delete data[kind];
    }
    if (!data.physical && !data.magical) esper[field]!.splice(index, 1);
  }
  if (esper[field]?.length === 0) delete esper[field];
}

function addResist(esper: OwnedEsper, resist: Resist[]): void {
  esper.resist ??= [];
  for (const entry of resist) {
    const existing = esper.resist.find((r) => r.name === entry.name);
    if (existing) existing.percent += entry.percent;
    else esper.resist.push({ ...entry });
  }
}

function removeResist(esper: OwnedEsper, resist: Resist[]): void {
  for (const entry of resist) {
    const index = esper.resist?.findIndex((r) => r.name === entry.name) ?? -1;
    if (index < 0) continue;
    esper.resist![index].percent -= entry.percent;
    if (esper.resist![index].percent === 0) esper.resist!.splice(index, 1);
  }
  if (esper.resist?.length === 0) delete esper.resist;
}

function addNodeEffects(esper: OwnedEsper, node: BoardNode): void {
  if (node.killers) addKillers(esper, node.killers);
  if (node.limitKillers) addKillers(esper, node.limitKillers, 'limitKillers');
  if (node.resist) addResist(esper, node.resist);
  if (node.esperStatsBonus) {
    esper.esperStatsBonus ??= { all: { hp: 0, mp: 0, atk: 0, def: 0, mag: 0, spr: 0 } };
    for (const stat of baseStats as Stat[]) esper.esperStatsBonus.all[stat] += node.esperStatsBonus[stat];
  }
  if (node.lbPerTurn) esper.lbPerTurn = node.lbPerTurn;
  if (node.lbFillRate) esper.lbFillRate = node.lbFillRate;
  if (node.lbDamage) esper.lbDamage = node.lbDamage;
  if (node.evade?.physical || node.evade?.magical) {
    esper.evade ??= {};
    if (node.evade.physical) esper.evade.physical = node.evade.physical;
    if (node.evade.magical) esper.evade.magical = node.evade.magical;
  }
  if (node.conditional) (esper.conditional ??= []).push(...node.conditional);
  for (const stat of baseStats) {
    const key = percentValues[stat as Stat];
    if (node[key]) esper[key] = ((esper[key] as number | undefined) ?? 0) + (node[key] as number);
  }
}

function removeNodeEffects(esper: OwnedEsper, node: BoardNode): void {
  if (node.killers) removeKillers(esper, node.killers);
  if (node.limitKillers) removeKillers(esper, node.limitKillers, 'limitKillers');
  if (node.resist) removeResist(esper, node.resist);
  if (node.esperStatsBonus && esper.esperStatsBonus) {
    for (const stat of baseStats as Stat[]) esper.esperStatsBonus.all[stat] -= node.esperStatsBonus[stat];
    if ((baseStats as Stat[]).every((stat) => esper.esperStatsBonus!.all[stat] === 0)) delete esper.esperStatsBonus;
  }
  if (node.lbPerTurn) delete esper.lbPerTurn;
  if (node.lbFillRate) delete esper.lbFillRate;
  if (node.lbDamage) delete esper.lbDamage;
  if (node.jumpDamage) delete esper.jumpDamage;
  if (node.evade?.physical && esper.evade?.physical) delete esper.evade.physical;
  if (node.evade?.magical && esper.evade?.magical) delete esper.evade.magical;
  if (node.evade && !node.evade.physical && !node.evade.magical) delete esper.evade;
  if (node.conditional && esper.conditional) {
    for (const entry of node.conditional) {
      const index = esper.conditional.findIndex((c) => c.equipedCondition === entry.equipedCondition);
      if (index >= 0) esper.conditional.splice(index, 1);
    }
    if (esper.conditional.length === 0) delete esper.conditional;
  }
  for (const stat of baseStats) {
    const key = percentValues[stat as Stat];
    if (!node[key]) continue;
    esper[key] = (esper[key] as number) - (node[key] as number);
    if (esper[key] === 0) delete esper[key];
  }
}

function unselect(esper: OwnedEsper, node: BoardNode): void {
  const position = positionString(...node.position);
  const index = esper.selectedSkills.indexOf(position);
  if (index < 0) return;
  esper.selectedSkills.splice(index, 1);
  removeNodeEffects(esper, node);
  node.children.forEach((child) => unselect(esper, child));
}

/**
 * A click on the board: the center resets everything, a selected node frees itself and its descendants, any other node
 * selects the whole path to it. Returns false when there is no node there (nothing changed).
 */
export function toggleNode(board: EsperBoard, esper: OwnedEsper, x: number, y: number): boolean {
  const isCenter = x === 0 && y === 0;
  const path = findPathTo(x, y, board.nodes);
  if (!path && !isCenter) return false;
  if (isCenter) {
    board.nodes.forEach((node) => unselect(esper, node));
  } else if (esper.selectedSkills.includes(positionString(x, y))) {
    unselect(esper, path![path!.length - 1]);
  } else {
    for (const node of path!) {
      const position = positionString(...node.position);
      if (esper.selectedSkills.includes(position)) continue;
      esper.selectedSkills.push(position);
      addNodeEffects(esper, node);
    }
  }
  updateStats(board, esper);
  return true;
}

/** The effects of the selected nodes, added to an Esper that only has its `selectedSkills` (a shared link). */
export function applySelectedNodes(board: EsperBoard, esper: OwnedEsper): void {
  for (const position of esper.selectedSkills) {
    const { x, y } = parsePosition(position);
    const path = findPathTo(x, y, board.nodes);
    if (path) addNodeEffects(esper, path[path.length - 1]);
  }
}

/**
 * An Esper of a link as the page can use it: a name with a board and a rarity of the game, the level kept in its range,
 * the nodes as texts. Null for anything else (a link edited by hand).
 */
export function linkedEsper(value: unknown, boards: Record<string, EsperBoard>): OwnedEsper | null {
  const esper = fields(value) as OwnedEsper;
  const name = text(esper.name);
  if (!name || !Object.hasOwn(boards, name) || !Number.isInteger(esper.rarity) || !LEVEL_RANGE[esper.rarity])
    return null;
  esper.level = clampLevel(Number.isInteger(esper.level) ? esper.level : LEVEL_RANGE[esper.rarity].max, esper.rarity);
  esper.selectedSkills = texts(esper.selectedSkills);
  return esper;
}

/** The Esper at another rarity: the nodes it picked stay picked, except the ones the new rarity does not have. */
export function changeRarity(board: EsperBoard, esper: OwnedEsper, rarity: number): OwnedEsper {
  const changed = newEsper(esper, rarity, board);
  changed.selectedSkills = esper.selectedSkills.filter((position) => {
    const { x, y } = parsePosition(position);
    return distance(x, y) <= boardReach(rarity);
  });
  applySelectedNodes(board, changed);
  updateStats(board, changed);
  return changed;
}

/** A new Esper at the given rarity: level at the maximum, no node selected. */
export function newEsper(info: Pick<EsperInfo, 'name' | 'id'>, rarity: number, board: EsperBoard): OwnedEsper {
  const esper: OwnedEsper = {
    name: info.name,
    id: info.id,
    rarity,
    level: LEVEL_RANGE[rarity].max,
    selectedSkills: [],
    resist: structuredClone(board.resist[rarity]),
  };
  updateStats(board, esper);
  return esper;
}

// --- Shared link: `Name|rarity|level|<hex of the selected nodes>` ---

/** The old `escapeName`: the name as used in the link and in the picture class. */
export const escapeName = (name: string): string => name.replace(/[+%&': ().]/g, '_');

const bin2hex = (bin: string): string =>
  (bin + '0'.repeat((4 - (bin.length % 4)) % 4))
    .match(/.{4}/g)!
    .map((bits) => parseInt(bits, 2).toString(16))
    .join('');

const hex2bin = (hex: string): string =>
  [...hex].map((char) => parseInt(char, 16).toString(2).padStart(4, '0')).join('');

export function encodeEsperLink(esper: EsperLinkFields): string {
  const bit = ([x, y]: number[]): string => {
    const position = positionString(x, y);
    return position === '0_0' || esper.selectedSkills.includes(position) ? '1' : '0';
  };
  // the outer ring goes after the nodes of the game files, up to the last one selected (a link without any stays as it was)
  const outer = importBoardOuter.map(bit).join('').replace(/0+$/, '');
  const board = importBoardConversion.map(bit).join('') + outer;
  return `${escapeName(esper.name)}|${esper.rarity}|${esper.level}|${bin2hex(board)}`;
}

/**
 * The positions marked in the hex board of a link or of an imported file (the center is not a node). `outer` is the order of
 * the nodes of the outer ring there: a link and a save differ.
 */
export function decodeBoard(hex: string, outer: readonly number[][]): string[] {
  const positions: string[] = [];
  [...hex2bin(hex)].forEach((bit, index) => {
    const coordinate = importBoardConversion[index] ?? outer[index - importBoardConversion.length];
    if (bit === '1' && coordinate) positions.push(positionString(coordinate[0], coordinate[1]));
  });
  return positions;
}

/** Reads `Name|rarity|level|hex`; null when the Esper is unknown. The `selectedSkills` include the center, as the old site did. */
export function decodeEsperLink(text: string, espers: EsperInfo[]): OwnedEsper | null {
  const [name, rarity, level, board] = decodeURI(text).split('|');
  const esperName = name.replace('_', ' ');
  const info = espers.find((esper) => esper.id.toUpperCase() === esperName.toUpperCase());
  if (!info) return null;
  return {
    ...structuredClone(info),
    name: esperName,
    rarity: parseInt(rarity),
    level: parseInt(level),
    selectedSkills: decodeBoard(board ?? '', importBoardOuter),
  };
}

/** The id of the evocation of an Esper in the goal list. */
export const SUMMON_PREFIX = 'summon-';

/**
 * The evocation damage of the rarity the Esper has, as a skill the goal can maximize (wiki Mechanics, "Esper damage"):
 * the Esper's stats are fixed, so only EVO MAG, the evoke boost and the enemy count.
 */
function summonSkill(esper: CoreEsper, summons: EsperSummon[] | undefined): Skill[] {
  const [, linkRarity, linkLevel] = decodeURI(esper.buildLink?.split('#')[1] ?? '').split('|');
  const rarity = esper.rarity ?? (parseInt(linkRarity) || esper.maxLevel || 1);
  const level = esper.level ?? (parseInt(linkLevel) || 1);
  const summon = summons?.[rarity - 1];
  if (!summon?.type || summon.modifier === undefined) return [];
  const physical = summon.type === 'physical';
  // the stats are added first and divided by 100 after, not rounded here (the damage rounds it down, see `damage-attack.ts`)
  const power = (physical ? esper.atk + esper.def + esper.mag / 2 + esper.spr / 2 : esper.atk / 2 + esper.def / 2 + esper.mag + esper.spr) / 100;
  const element = summon.element ? ` ${summon.element}` : '';
  return [
    {
      id: SUMMON_PREFIX + esper.name,
      name: summon.name ?? esper.name,
      icon: `img/espers/${esper.name.replace(' ', '_')}_${rarity}.jpg`,
      noMulticast: true,
      effects: [
        {
          effect: {
            area: 'AOE',
            target: 'ENEMY',
            damage: {
              mechanism: 'esperSummon',
              damageType: physical ? 'body' : 'mind',
              coef: summon.modifier,
              elements: summon.element ? [summon.element] : undefined,
              esper: { power, level },
            },
          },
          desc: `${physical ? 'Physical' : 'Magic'}${element} damage (${summon.modifier}x, Esper) to all enemies`,
        },
      ],
    },
  ];
}

/**
 * The abilities an Esper teaches: its selected nodes (owned), else the nodes of its board link (game Espers, links); then its
 * evocation, when `summons` (the `summon` of its `espers.json` entry) are given.
 */
export function esperSkills(esper: CoreEsper, board: EsperBoard | undefined, summons?: EsperSummon[]): Skill[] {
  const hex = decodeURI(esper.buildLink?.split('#')[1] ?? '').split('|')[3];
  const selected = new Set(esper.selectedSkills ?? (hex ? decodeBoard(hex, importBoardOuter) : []));
  const skills: Skill[] = [];
  const walk = (nodes: BoardNode[]): void =>
    nodes.forEach((node) => {
      if (node.skills && selected.has(positionString(...node.position))) skills.push(...node.skills);
      walk(node.children);
    });
  walk(board?.nodes ?? []);
  return [...skills, ...summonSkill(esper, summons)];
}

/** The Esper ids of the game files that can be imported (the old import feature). */
export const IMPORT_ESPER_NAMES: Record<number, string> = {
  1: 'Siren',
  2: 'Ifrit',
  3: 'Shiva',
  4: 'Carbuncle',
  5: 'Diabolos',
  6: 'Golem',
  7: 'Ramuh',
  8: 'Titan',
  9: 'Tetra Sylphid',
  10: 'Odin',
  11: 'Lakshmi',
  12: 'Leviathan',
  13: 'Alexander',
  14: 'Phoenix',
  15: 'Bahamut',
  16: 'Fenrir',
  17: 'Anima',
  18: 'Asura',
  19: 'Kokuryu',
  20: 'Garuda',
  21: 'Bismarck',
};
