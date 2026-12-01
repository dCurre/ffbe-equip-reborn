// Builds `public/ALL/missionChallenges.json`: the bonus objectives of every stage of `events.json` and of
// `storyChapters.json`, from the stages of the aEnigmatic datamine (`fetch.mjs`; run it after `events.mjs`). Each text is
// written once: a stage lists the positions of its texts, in the order of the game.
import assert from 'node:assert';
import fs from 'node:fs';
import { json, published } from './sources.mjs';

const client = json('aenigmatic/missions.json');
const stages = ['events', 'storyChapters']
  .flatMap((name) => JSON.parse(fs.readFileSync(published(name), 'utf8')))
  .flatMap((event) => event.dungeons ?? [])
  .flatMap((dungeon) => dungeon.missions);

const texts = [];
const positions = new Map();
const position = (text) => {
  if (!positions.has(text)) positions.set(text, texts.push(text) - 1);
  return positions.get(text);
};
const missions = {};
for (const { id } of stages) {
  const challenges = client[id]?.challenges;
  if (challenges?.length) missions[id] = challenges.map((challenge) => position(challenge.string));
}

// Earth Shrine - Entrance, the first stage of the game with battles
assert.strictEqual(missions[1110101].length, 4);
assert.strictEqual(texts[missions[1110101][0]], 'Complete the quest');

fs.writeFileSync(published('missionChallenges'), JSON.stringify({ texts, missions }));
console.log(`${Object.keys(missions).length} stages of ${stages.length}, ${texts.length} texts`);
