import { EX_ABILITY_SLOT, ITEM_AND_VISION_CARD_SLOTS, ITEM_SLOTS } from '../../../../core/builder/slots';
import { rarityPictureId } from '../../../shared/helpers/unit-picture';
import { esperPicture } from '../../../game/helpers/esper-icon';
import { STRINGS } from '../../../strings/en';
import type { SharedUnit } from './state-hash';
import type { BaseStat } from '../../../../core/constants/base-lists';

/** The picture of a team (the old `exportBuildAsImage.js`): one card per unit, a second one for its Brave Shifted form. */

const CARD_HEIGHT = 267;
/** NV+ units have one more row, for the EX ability slot after the materia: the rows after it go down. */
const extraHeight = (unit: SharedUnit): number => (unit.nvPlus ? 30 : 0);

/** The row and column of a slot in the 2-column grid of the items. */
function slotCell(slot: number, unit: SharedUnit): { row: number; column: number } {
  if (slot === EX_ABILITY_SLOT) return { row: 5, column: 0 };
  const row = Math.floor(slot / 2);
  return { row: row >= 5 && unit.nvPlus ? row + 1 : row, column: slot % 2 };
}
export const CARD_WIDTH = 730;
const RACES = [
  'aquatic',
  'beast',
  'bird',
  'bug',
  'demon',
  'dragon',
  'human',
  'machine',
  'plant',
  'undead',
  'stone',
  'spirit',
];
const ELEMENTS = ['fire', 'ice', 'lightning', 'water', 'wind', 'earth', 'light', 'dark'];
const AILMENTS = [
  'poison',
  'blind',
  'sleep',
  'silence',
  'paralysis',
  'confuse',
  'disease',
  'petrification',
  'death',
  'charm',
  'stop',
];
const STATS: BaseStat[] = ['hp', 'mp', 'atk', 'def', 'mag', 'spr'];

const COLORS = [
  'text',
  'note',
  'empty',
  'placeholder',
  'enhanced',
  'shade',
  'positive',
  'negative',
  'background-start',
  'background-end',
] as const;
/** The colours of the picture: the `--color-image-*` tokens of the theme, read when a team is drawn. */
const color = {} as Record<(typeof COLORS)[number], string>;

const loaded = new Map<string, Promise<HTMLImageElement | null>>();

/** A picture of the site, or null when it cannot be loaded. */
function loadImage(url: string): Promise<HTMLImageElement | null> {
  let image = loaded.get(url);
  if (!image) {
    image = new Promise((resolve) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => resolve(null);
      element.src = url;
    });
    loaded.set(url, image);
  }
  return image;
}

/** The picture at `url`, or the one at `fallback` when it does not exist. */
async function loadWithFallback(url: string, fallback: string): Promise<HTMLImageElement | null> {
  return (await loadImage(url)) ?? loadImage(fallback);
}

interface TextStyle {
  style?: string;
  size: number;
  align: CanvasTextAlign;
  baseline: CanvasTextBaseline;
  color?: string;
  /** the text goes on several lines when wider than this */
  maxWidth?: number;
}

function lines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const result: string[] = [];
  let current = words[0];
  for (const word of words.slice(1)) {
    if (ctx.measureText(`${current} ${word}`).width < maxWidth) current += ` ${word}`;
    else {
      result.push(current);
      current = word;
    }
  }
  result.push(current);
  return result;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string | number,
  x: number,
  y: number,
  options: TextStyle,
): void {
  ctx.globalAlpha = 1;
  ctx.font = `${options.style ? `${options.style} ` : ''}${options.size}px Arial`;
  ctx.textBaseline = options.baseline;
  ctx.textAlign = options.align;
  ctx.fillStyle = options.color ?? color.text;
  const rows = options.maxWidth ? lines(ctx, String(text), options.maxWidth) : [String(text)];
  const first = options.baseline === 'middle' ? (-(rows.length - 1) * (options.size + 2)) / 2 : 0;
  rows.forEach((row, i) => ctx.fillText(row, x, first + y + i * (options.size + 2)));
}

function roundedPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  const radius = 10;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawPicture(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  x: number,
  y: number,
  width: number,
  height: number,
  alpha = 1,
  rounded = false,
): void {
  if (!image) return;
  ctx.globalAlpha = alpha;
  if (rounded) {
    ctx.save();
    roundedPath(ctx, x, y, width, height);
    ctx.clip();
  }
  ctx.drawImage(image, x, y, width, height);
  if (rounded) ctx.restore();
}

/** A bar of 15 pixels (the black part, then the green one for the potted share). */
function drawBar(ctx: CanvasRenderingContext2D, x: number, y: number, share: number): void {
  ctx.strokeStyle = color.shade;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 15, y);
  ctx.stroke();
  ctx.strokeStyle = color.positive;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + 15 * Math.min(1, share), y);
  ctx.stroke();
}

async function drawStats(ctx: CanvasRenderingContext2D, unit: SharedUnit, top: number): Promise<void> {
  const x = 105;
  const y = 35 + top;
  drawText(ctx, unit.exAwakening ? `${unit.name} EX+${unit.exAwakening}` : unit.name, 105, y - 5, {
    size: 16,
    align: 'start',
    baseline: 'bottom',
  });
  STATS.forEach((stat, index) => {
    const column = index % 2;
    const line = Math.floor(index / 2);
    drawText(ctx, stat.toUpperCase(), x + column * 120, y + 16 + line * 25, {
      style: 'italic',
      size: 12,
      align: 'start',
      baseline: 'bottom',
    });
    drawText(ctx, unit.calculatedValues[stat].value, x + 80 + column * 120, y + 21 + line * 25, {
      style: 'bold',
      size: 18,
      align: 'end',
      baseline: 'bottom',
    });
    const barY = y + 18 + line * 25;
    const pots = unit.pots[stat];
    const maxPots = unit.maxPots[stat];
    if (pots) drawBar(ctx, x + column * 120, barY, pots / maxPots);
    if (pots > maxPots) drawBar(ctx, x + 17 + column * 120, barY, (pots - maxPots) / (maxPots / 2));
    if (unit.buffs[stat]) {
      drawText(ctx, `↑${unit.buffs[stat]}${stat === 'hp' ? '' : '%'}`, x + 82 + column * 120, barY, {
        style: 'italic',
        size: 10,
        align: 'start',
        baseline: 'bottom',
        color: color.note,
      });
    }
  });

  const values = unit.calculatedValues;
  const additional = [
    { name: STRINGS.buildImage.evasion, value: values.physicalEvasion.value, buff: 0 },
    { name: STRINGS.buildImage.provoke, value: values.drawAttacks.value, buff: unit.buffs.drawAttacks },
    { name: STRINGS.buildImage.lbDamage, value: values.lbDamage.value, buff: unit.buffs.lbDamage },
    { name: STRINGS.buildImage.mpPerTurn, value: (values.mpRefresh.value * values.mp.value) / 100, buff: 0 },
    { name: STRINGS.buildImage.lbPerTurn, value: values.lbPerTurn.value, buff: 0 },
    { name: STRINGS.buildImage.lbFill, value: values.lbFillRate.value, buff: unit.buffs.lbFillRate },
    { name: STRINGS.buildImage.jumpDamage, value: values.jumpDamage.value, buff: 0 },
    { name: STRINGS.buildImage.evoMag, value: values.evoMag.value, buff: 0 },
    { name: STRINGS.buildImage.evoke, value: values.evokeDamageBoost.value, buff: 0 },
  ].filter((entry) => entry.value);
  additional.forEach((entry, index) => {
    const column = index % 3;
    const line = Math.floor(index / 3);
    const left = 25 + column * 100;
    const baseline = 130 + top + line * 20;
    drawText(ctx, entry.name, left + 50, baseline, { style: 'italic', size: 12, align: 'end', baseline: 'bottom' });
    drawText(ctx, entry.value, left + 54, baseline, { style: 'bold', size: 14, align: 'start', baseline: 'bottom' });
    if (entry.buff) {
      drawText(ctx, `↑${entry.buff}`, left + 56 + ctx.measureText(String(entry.value)).width, baseline, {
        style: 'italic',
        size: 10,
        align: 'start',
        baseline: 'bottom',
        color: color.note,
      });
    }
  });
}

async function drawItems(ctx: CanvasRenderingContext2D, unit: SharedUnit, top: number): Promise<void> {
  const x = 355;
  const y = 5 + top;
  for (const item of unit.items) {
    if (!item || item.id === 'unavailable') continue;
    const { row, column } = slotCell(item.slot, unit);
    const textX = x + 40 + column * 180;
    const textY = y + row * 30 + 20;
    if (item.name) {
      const unknown = 'img/items/icon_unknown.png';
      const picture = await loadWithFallback(item.icon ? `img/items/${item.icon}` : unknown, unknown);
      drawPicture(ctx, picture, x + column * 180, y + row * 30, 40, 40);
      const enhanced = unit.itemEnchantments?.[unit.items.indexOf(item)];
      drawText(ctx, item.name, textX, textY, {
        style: 'bold',
        size: 12,
        align: 'start',
        baseline: 'middle',
        maxWidth: 130,
        color: enhanced ? color.enhanced : color.text,
      });
    } else {
      // a placeholder: an item type without a chosen item, its id is the type
      drawText(ctx, STRINGS.buildImage.any(item.id), textX, textY, {
        style: 'italic',
        size: 12,
        align: 'start',
        baseline: 'middle',
        maxWidth: 130,
        color: color.placeholder,
      });
    }
  }
  // the slots with nothing at all (unavailable slots, as the left hand with a two-handed weapon, stay blank)
  for (const slot of ITEM_AND_VISION_CARD_SLOTS) {
    if (unit.items.some((item) => item && item.slot === slot)) continue;
    if (slot === EX_ABILITY_SLOT && !unit.nvPlus) continue;
    const { row, column } = slotCell(slot, unit);
    drawText(ctx, STRINGS.buildImage.empty, x + 40 + column * 180, y + row * 30 + 20, {
      style: 'italic',
      size: 12,
      align: 'start',
      baseline: 'middle',
      maxWidth: 130,
      color: color.empty,
    });
  }
  const picture = await loadImage(
    unit.esperId ? `img/espers/${esperPicture(unit.esperId, unit.esper?.rarity ?? 3)}.jpg` : 'img/espers/ALL.png',
  );
  const esperY = y + 155 + extraHeight(unit);
  drawPicture(ctx, picture, x + 185, esperY, 30, 30, 1, true);
  drawText(ctx, unit.esperId ? unit.esperId.replace('_', ' ') : STRINGS.buildImage.noEsper, x + 220, esperY + 15, {
    style: 'bold',
    size: 12,
    align: 'start',
    baseline: 'middle',
    maxWidth: 130,
  });
}

/** A row of icons (elements, ailments, killers) with the value of each over its corner; the ones without a value are dim. */
async function drawIconRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  names: string[],
  path: (name: string) => string,
  value: (name: string) => number,
  look: { shade: number; color: (value: number) => string },
): Promise<void> {
  for (const [index, name] of names.entries()) {
    const amount = value(name);
    const picture = await loadImage(path(name));
    drawPicture(ctx, picture, x + index * 30, y, 30, 30, amount ? 1 : 0.4);
    if (!amount) continue;
    ctx.font = 'bold 14px Arial';
    const width = ctx.measureText(String(amount)).width;
    ctx.fillStyle = color.shade;
    ctx.globalAlpha = look.shade;
    ctx.fillRect(x + 29 - width + index * 30, y + 16, width, 12);
    drawText(ctx, amount, x + 28 + index * 30, y + 30, {
      style: 'bold',
      size: 12,
      align: 'end',
      baseline: 'bottom',
      color: look.color(amount),
    });
  }
}

async function drawCard(ctx: CanvasRenderingContext2D, unit: SharedUnit, top: number, braveShifted: boolean): Promise<void> {
  const extra = extraHeight(unit);
  const gradient = ctx.createLinearGradient(0, 0, 900, CARD_HEIGHT);
  gradient.addColorStop(0, color['background-start']);
  gradient.addColorStop(1, color['background-end']);
  ctx.fillStyle = gradient;
  ctx.fillRect(4, 4 + top, 726, 258 + extra);
  drawPicture(ctx, await loadImage('img/box.png'), 0, top, CARD_WIDTH, CARD_HEIGHT + extra);
  if (braveShifted) drawPicture(ctx, await loadImage('img/icons/braveShift_small.png'), 5, -6 + top, 66, 12);

  const portrait = await loadWithFallback(
    `img/units/unit_ills_${rarityPictureId(unit.id, unit.rarity)}.png`,
    'img/units/unit_ills_999999999.png',
  );
  if (portrait) {
    ctx.globalAlpha = 1;
    ctx.drawImage(portrait, 52 - portrait.width / 2, 52 + top - portrait.height / 2);
  }
  await drawStats(ctx, unit, top);
  await drawItems(ctx, unit, top);

  const values = unit.calculatedValues;
  const resist = { shade: 1, color: (value: number) => (value < 0 ? color.negative : color.positive) };
  const killer = { shade: 0.5, color: () => color.text };
  await drawIconRow(
    ctx,
    10,
    196 + extra + top,
    ELEMENTS,
    (n) => `img/icons/elements/${n}.png`,
    (n) => values.elementResists[n],
    resist,
  );
  await drawIconRow(
    ctx,
    10,
    228 + extra + top,
    AILMENTS,
    (n) => `img/icons/ailments/${n}.png`,
    (n) => Math.min(100, values.ailmentResists[n]),
    resist,
  );
  await drawIconRow(
    ctx,
    355,
    196 + extra + top,
    RACES,
    (n) => `img/icons/killers/physical-${n}.png`,
    (n) => values.killers[n].physical,
    killer,
  );
  await drawIconRow(
    ctx,
    355,
    228 + extra + top,
    RACES,
    (n) => `img/icons/killers/magical-${n}.png`,
    (n) => values.killers[n].magical,
    killer,
  );
}

const showsBraveShift = (unit: SharedUnit): boolean =>
  !!unit.braveShiftedUnit?.items.filter((item) => ITEM_SLOTS.includes(item.slot)).length;

/** Draws the units (the `units` of a link) on the canvas, which is resized to fit them. */
export async function drawTeam(canvas: HTMLCanvasElement, units: SharedUnit[]): Promise<void> {
  const cards = units.flatMap((unit) => (showsBraveShift(unit) ? [unit, unit.braveShiftedUnit!] : [unit]));
  canvas.width = CARD_WIDTH;
  canvas.height = cards.reduce((total, unit) => total + CARD_HEIGHT + extraHeight(unit), 0);
  const ctx = canvas.getContext('2d')!;
  const style = getComputedStyle(canvas);
  for (const name of COLORS) color[name] = style.getPropertyValue(`--color-image-${name}`).trim();
  let top = 0;
  for (const unit of cards) {
    // a card that is not a unit of the link is a Brave Shifted form
    await drawCard(ctx, unit, top, !units.includes(unit));
    top += CARD_HEIGHT + extraHeight(unit);
  }
}
