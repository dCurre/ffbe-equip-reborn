// Builds, from the sources in data/ (see tools/skills.mjs):
// - public/<server>/data.json (the items), visionCards.json and esperBoards.json;
// - public/<server>/unitsWithSkill.json: the units with their skills;
// - public/<server>/unit/<unitId>.json: one file per unit. These replace the former server endpoint
//   GET /:server/unit/:unitId, so the builder can load unit skills from any static host (e.g. GitHub Pages).
// Both are generated (git-ignored): run `npm run build:units`.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { FILES, readJoined, SKILLS_FILE, UNITS_FILE } from './skills.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_DIR = path.join(__dirname, '..', 'public', 'ALL'); // the Global and Japan data are merged
const STAMP_FILE = '.generated';
const force = process.argv.includes('--force');

const joinedFile = path.join(SERVER_DIR, 'unitsWithSkill.json');
const outDir = path.join(SERVER_DIR, 'unit');
const stamp = path.join(outDir, STAMP_FILE);
const sources = [SKILLS_FILE, UNITS_FILE, ...Object.values(FILES), path.join(__dirname, 'skills.mjs')];
const built = Object.keys(FILES).map((name) => path.join(SERVER_DIR, name + '.json'));

// Skip when the files are already up to date with the sources (writing ~3000 files is slow on Windows)
if (!force && [joinedFile, ...built].every((f) => fs.existsSync(f)) && fs.existsSync(stamp) && sources.every((s) => fs.statSync(stamp).mtimeMs >= fs.statSync(s).mtimeMs)) {
    console.log('unit files up to date (use --force to regenerate)');
} else {
    const { units, ...files } = readJoined();
    for (const [name, data] of Object.entries(files)) fs.writeFileSync(path.join(SERVER_DIR, name + '.json'), JSON.stringify(data));
    // Unit Search downloads this file and does not show the Japanese names of the skills: only the builder's unit files keep them
    fs.writeFileSync(joinedFile, JSON.stringify(units, function (key, value) {
        return key === 'jpname' && this.effects ? undefined : value;
    }));

    // Start from a clean folder so removed units don't leave stale files behind
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });

    const unitIds = Object.keys(units);
    for (const unitId of unitIds) {
        fs.writeFileSync(path.join(outDir, unitId + '.json'), JSON.stringify(units[unitId]));
    }
    fs.writeFileSync(stamp, new Date().toISOString());
    console.log(`generated unitsWithSkill.json and ${unitIds.length} unit files in ${path.relative(process.cwd(), outDir)}`);
}
