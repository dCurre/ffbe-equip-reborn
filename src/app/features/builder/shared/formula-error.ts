import { FormulaError } from '../../../../core/formula/formula-parser';
import { STRINGS } from '../../../strings/en';

/** What went wrong with a formula the user typed, in a sentence; null when the error is not one of the formula (nothing to explain). */
export function formulaErrorReason(error: unknown): string | null {
  return error instanceof FormulaError ? STRINGS.formulaErrors[error.code](error.params) : null;
}

/** The toast text of a formula that cannot be read: the usual sentence and, when there is one, the reason. */
export function cannotBeReadText(error: unknown): string {
  const reason = formulaErrorReason(error);
  return reason ? `${STRINGS.customGoal.thisFormulaCannotBe}: ${reason}` : STRINGS.customGoal.thisFormulaCannotBe;
}
