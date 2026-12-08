import { describe, expect, it } from 'vitest';
import { boostText } from './leader-skill';

describe('boostText', () => {
  it('puts the stats with the same value together', () => {
    expect(boostText({ atk: 1250, def: 200, mag: 1250, spr: 200 })).toBe('ATK and MAG +1250%, DEF and SPR +200%');
  });

  it('lists three stats with commas, and is empty for no boost', () => {
    expect(boostText({ atk: 100, def: 100, mag: 100 })).toBe('ATK, DEF and MAG +100%');
    expect(boostText({})).toBe('');
  });
});
