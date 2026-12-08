// Writes public/ALL/colosseum.json from the wiki page "Colosseum": 3 levels x 5 ranks x 5 rounds, with the ids of the
// save (`exvius_colosseum.rounds`): level * 10000 + rank * 100 + round (Beginner D-1 = 10101, Advanced S-5 = 30505).
//   node tools/events/colosseum.mjs   (before `monsters.mjs`, which adds the monsters of each round as stages 10101-30505)
import fs from 'node:fs';
import { published } from './sources.mjs';

const response = await fetch(
  'https://exvius.fandom.com/api.php?format=json&action=parse&prop=wikitext&page=Colosseum',
  {
    headers: { 'User-Agent': 'data-reader/1.0' },
  },
);
if (!response.ok) throw new Error(`${response.status} Colosseum`);
const wikitext = (await response.json()).parse.wikitext['*'];

const plain = (cell) =>
  cell
    .replace(/\{\{Lapis\|(\d+)\}\}/g, '$1 Lapis')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/align="left"\s*\|/, '')
    .split(/<br\s*\/?>/)
    .map((part) => part.trim())
    .filter(Boolean);

const levels = [];
let level, rankIndex;
for (const line of wikitext.split('\n')) {
  const heading = line.match(/^(={2,3})\s*(.+?)\s*\1$/);
  if (heading?.[1] === '==') levels.push((level = { name: heading[2], ranks: [] }));
  else if (heading && level) level.ranks.push({ name: heading[2].replace(/ Rank$/, ''), rounds: [] });
  const row = line.match(/^\| ([A-S])-(\d) \|\|(.*)$/);
  if (row && level) {
    const [monsters, boss, reward, repeat] = row[3].split('||').map(plain);
    const rank = level.ranks.at(-1);
    rankIndex = level.ranks.length;
    rank.rounds.push({
      id: levels.length * 10000 + rankIndex * 100 + Number(row[2]),
      round: `${row[1]}-${row[2]}`,
      monsters,
      boss,
      reward: reward.join(', '),
      repeat: repeat.join(', '),
    });
  }
}
const rounds = levels.flatMap((l) => l.ranks.flatMap((r) => r.rounds));
if (rounds.length !== 75) throw new Error(`Expected 75 rounds, found ${rounds.length}`);
// the format of `events.json`: a level is an event, a rank one of its dungeons, a round one of its stages; `info` the
// rewards of the boss, `monsters` and `boss` (the names of the wiki) only serve `monsters.mjs`
const events = levels.map((level, l) => ({
  name: `Colosseum - ${level.name}`,
  page: 'Colosseum',
  anchor: level.name,
  kind: 'Colosseum',
  dungeons: level.ranks.map((rank, r) => ({
    id: (l + 1) * 100 + r + 1,
    name: `${rank.name} Rank`,
    // the sections of the wiki page: the id of a title that comes again gets the number of the level
    page: 'Colosseum',
    anchor: `${rank.name}_Rank${l ? `_${l + 1}` : ''}`,
    missions: rank.rounds.map(({ id, round, monsters, boss, reward, repeat }) => ({
      id,
      name: round,
      info: { reward, repeat },
      monsters,
      boss,
    })),
  })),
}));
fs.writeFileSync(published('colosseum'), JSON.stringify(events) + String.fromCharCode(10));
console.log(`${rounds.length} rounds`);
