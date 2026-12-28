import { baseStats } from '../../../core/constants/base-lists';
import { percentValues } from '../../../core/constants/stat-values';
import { typeList } from '../../../core/constants/item-types';
import { BoardNode, Killer, Resist, Stat } from './esper-model';
import { STRINGS } from '../../strings/en';

const WIKI = 'https://exvius.fandom.com/wiki/';

export interface ConditionalPart {
  icon: string;
  stats: string;
  equipment: string;
}

/** One ability a node teaches: its name and what it does, as the game words it. */
export interface NodeDetail {
  name: string;
  description: string;
}

/** What a board node shows: its kind (the color), picture, text and SP cost. */
export interface NodeView {
  kinds: string[];
  icon?: string;
  text?: string;
  wiki?: string;
  resist?: Resist[];
  killers?: Killer[];
  conditional?: ConditionalPart[];
  /** every ability of the node (a node can teach more than one), shown when the pointer is on it */
  details: NodeDetail[];
  cost: number;
}

const abilityIcon = (text: string): string | undefined => text.match(/ability_\d+\.png/)?.[0];
// [Bird Killer | Stat Break I | ability_79.png ] or [Bird Killer | ability_79.png]: the part inside the brackets, without the picture
const abilityName = (text: string): string => text.replace(/\|ability_\d+\.png/, '').replace(/\[|\]/g, '');

// "[Name|ability_N.png]:Description": the name can hold brackets itself ("Bird Killer [Stat Break I]")
const detailPattern = /^\[(.*)\|ability_\d+\.png\s*\]:(.*)$/s;

// Abilities with no page on the wiki (checked 2026-12-28): the link would open an empty page.
const NO_WIKI_PAGE = new Set([
  'Phantom Wings of the Monstrous Bird',
  'Protective Wind Wall',
  "Twin Wings' Blessing",
  'Garuda Evocation',
  'Radiance of the Strange Eye',
  'Burst (FFBE)',
  'Whale Evocation',
  'Whale Song Ensemble',
  'Bubbles of Annihilation',
]);

/** The wiki page of the first ability of a node: "Bird Killer [Stat Break I]" is the page "Bird Killer". */
function abilityWikiPage(details: NodeDetail[]): string | undefined {
  const name = details[0]?.name;
  if (!name || NO_WIKI_PAGE.has(name)) return undefined;
  return encodeURIComponent(name.replace(/ \[Stat Break I+\]$/, '').replace(/ /g, '_'));
}

function nodeDetails(node: BoardNode): NodeDetail[] {
  const details = (node.special ?? []).flatMap((entry) => {
    const match = detailPattern.exec(entry.toString());
    return match ? [{ name: match[1], description: match[2].trim() }] : [];
  });
  // the other nodes say what they give on their hexagon; this one only has a name
  if (node.esperStatsBonus) {
    details.push({
      name: STRINGS.nodeView.stReflectionBoost,
      description: STRINGS.nodeView.stReflectionBoostDescription(node.esperStatsBonus.hp),
    });
  }
  return details;
}

/** The same cases and the same priority as the old `showNode`: a later case replaces what the earlier ones showed. */
export function nodeView(node: BoardNode): NodeView {
  const view: NodeView = { kinds: [], details: nodeDetails(node), cost: node.cost.SP };
  const show = (kind: string, content: Omit<NodeView, 'kinds' | 'cost' | 'details'>) => {
    view.icon = content.icon;
    view.text = content.text;
    view.wiki = content.wiki;
    view.resist = content.resist;
    view.killers = content.killers;
    view.conditional = content.conditional;
    if (!view.kinds.includes(kind)) view.kinds.push(kind);
  };

  for (const stat of baseStats as Stat[]) {
    if (node[stat]) {
      show(stat, { text: `${stat.toUpperCase()} + ${node[stat]}` });
      break;
    }
    const percent = percentValues[stat];
    if (node[percent]) {
      show(stat, { icon: 'ability_77.png', text: `${stat.toUpperCase()} + ${node[percent]}%` });
      break;
    }
  }
  if (node.special) {
    const text = node.special[0].toString();
    const bracket = text.indexOf('[');
    const ability = text.substring(bracket, bracket + text.indexOf(':'));
    show('ability', { icon: abilityIcon(ability), text: abilityName(ability), wiki: abilityWikiPage(view.details) });
  }
  if (node.resist) show('resist', { resist: node.resist });
  if (node.killers) show('killer', { killers: node.killers });
  if (node.esperStatsBonus) {
    show('ability', { icon: 'ability_77.png', text: STRINGS.nodeView.stReflectionBoost, wiki: 'ST_Reflection_Boost' });
  }
  if (node.lbPerTurn)
    show('ability', { icon: 'ability_91.png', text: `+${node.lbPerTurn.min} LS/turn`, wiki: 'Auto-Limit' });
  if (node.lbFillRate) show('ability', { icon: 'ability_78.png', text: STRINGS.nodeView.lbFillRate(node.lbFillRate) });
  if (node.lbDamage) show('ability', { icon: 'ability_78.png', text: STRINGS.nodeView.lbDamage(node.lbDamage) });
  if (node.evade?.physical) {
    show('ability', {
      icon: 'ability_97.png',
      text: STRINGS.nodeView.physicalEvasion(node.evade.physical),
      wiki: 'Air_Step',
    });
  }
  if (node.evade?.magical) {
    show('ability', {
      icon: 'ability_97.png',
      text: STRINGS.nodeView.magicalEvasion(node.evade.magical),
      wiki: 'Air_Wall',
    });
  }
  if (node.jumpDamage) show('ability', { icon: 'ability_80.png', text: STRINGS.nodeView.jumpDamage(node.jumpDamage) });
  if (node.conditional) {
    const parts = node.conditional
      .filter((c) => c.equipedCondition && typeList.includes(c.equipedCondition))
      .map((c) => ({
        icon: c.icon as string,
        equipment: c.equipedCondition as string,
        stats: baseStats
          .filter((stat) => c[`${stat}%`])
          .map((stat) => `${stat.toUpperCase()}+${c[`${stat}%`]}%`)
          .join(', '),
      }));
    show('ability', { conditional: parts });
  }
  if (view.wiki) view.wiki = WIKI + view.wiki;
  return view;
}
