import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { FILES, joinFile, joinSkills, readJoined, splitSkills, SKILLS_FILE, UNITS_FILE } from '../../tools/skills.mjs';

const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// the sources in data/ are what tools/skills.mjs would write from the files they give
test('the skill catalogue and its users survive a join and a split', () => {
    const { units, ...files } = readJoined();
    const split = splitSkills(units, files);
    assert.deepStrictEqual(split.skills, read(SKILLS_FILE));
    assert.deepStrictEqual(split.units, read(UNITS_FILE));
    assert.deepStrictEqual(joinSkills(split.units, split.skills), units);
    for (const [name, file] of Object.entries(FILES)) {
        assert.deepStrictEqual(split.files[name], read(file), name);
        assert.deepStrictEqual(joinFile(split.files[name], split.skills), files[name], name);
    }
});
