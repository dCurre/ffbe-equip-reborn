import { describe, expect, it } from 'vitest';
import { bool, fields, finite, text, texts, textsOr } from './unknown-values';

describe('the values a user can change', () => {
  it('keep only the values of the expected kind', () => {
    expect(texts(['a', 1, null, 'b'])).toEqual(['a', 'b']);
    expect(texts('a')).toEqual([]);
    expect(textsOr('a', ['x'])).toEqual(['x']);
    expect(textsOr([], ['x'])).toEqual([]);
    expect(text(5)).toBeUndefined();
    expect(finite('5')).toBeUndefined();
    expect(finite(Infinity)).toBeUndefined();
    expect(finite(0)).toBe(0);
    expect(bool('true')).toBeUndefined();
    expect(fields(['a'])).toEqual({});
    expect(fields(null)).toEqual({});
    expect(fields({ a: 1 })).toEqual({ a: 1 });
  });
});
