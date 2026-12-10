import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ESPER_SLOT } from '../../../../core/builder/slots';
import { getEsperItem } from '../../../../core/builder/item-conditions';
import type { CoreEsper, Slot } from '../../../../core/builder/build-types';
import type { UnitBuild } from '../../../../core/builder/unit-build';
import { adaptEsperMastery } from './item-actions';

describe('Esper mastery', () => {
  const espers: CoreEsper[] = JSON.parse(readFileSync(join(process.cwd(), 'public/ALL/defaultBuilderEspers.json'), 'utf8'));
  const odin = espers.find((esper) => esper.name === 'Odin')!;

  const buildWith = (weapon: string, esper: Slot): UnitBuild => {
    const build: Slot[] = Array(ESPER_SLOT + 1).fill(null);
    build[0] = { id: weapon, name: weapon, type: weapon };
    build[ESPER_SLOT] = esper;
    return { build } as unknown as UnitBuild;
  };

  it('gives the bonus of the equipped type, and takes it back for another form', () => {
    const katana = buildWith('katana', getEsperItem(odin));
    adaptEsperMastery(katana);
    expect(katana.build[ESPER_SLOT]!['atk%']).toBe(30);
    // the other form of a Brave Shift gets that Esper but holds a dagger: shown, it adapts it again
    const dagger = buildWith('dagger', katana.build[ESPER_SLOT]);
    adaptEsperMastery(dagger);
    expect(dagger.build[ESPER_SLOT]!['atk%']).toBeUndefined();
  });
});
