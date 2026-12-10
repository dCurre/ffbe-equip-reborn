import { describe, expect, it } from 'vitest';
import { FormulaError, parseFormula } from '../../../../core/formula/formula-parser';
import { cannotBeReadText, formulaErrorReason } from './formula-error';

const reasonOf = (formula: string): string | null => {
  try {
    parseFormula(formula, null);
  } catch (error) {
    return formulaErrorReason(error);
  }
  return null;
};

describe('the reason a formula cannot be read', () => {
  it('writes a sentence for each code of the core, with what the error carries', () => {
    expect(formulaErrorReason(new FormulaError('expectedConstant', { position: 4 }))).toBe('Expected a constant at position 4');
    expect(formulaErrorReason(new FormulaError('leftMustBeBoolean', { operator: 'AND' }))).toContain('left part of a AND');
    expect(formulaErrorReason(new FormulaError('skillNotUnderstood', { token: 'SKILL(x)' }))).toContain('SKILL(x)');
  });

  it('explains what the parser finds in a real formula', () => {
    expect(reasonOf('(ATK')).toBe('Mismatched parentheses');
    expect(reasonOf('ATK +')).toBe('Malformed expression');
    expect(reasonOf('ATK $ 2')).toContain('is not a valid variable');
  });

  it('has nothing to say about an error that is not of the formula', () => {
    expect(formulaErrorReason(new Error('boom'))).toBeNull();
    expect(formulaErrorReason(undefined)).toBeNull();
  });

  it('adds the reason to the usual sentence of the toast, or leaves the sentence alone', () => {
    expect(cannotBeReadText(new FormulaError('malformedExpression'))).toBe('This formula cannot be read: Malformed expression');
    expect(cannotBeReadText(new Error('empty'))).toBe('This formula cannot be read');
  });
});
