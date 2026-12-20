import { sum } from "./money";
import type { Cents, ExpenseInput } from "./types";

export const ESTIMATE_AVERAGE_MONTHS = 3;

/** Amount a past bill really cost: the actual amount when known, else the estimate. */
export function effectiveExpenseAmount(expense: ExpenseInput): Cents {
  return expense.actualAmount ?? expense.estimatedAmount;
}

/**
 * Rule 6: suggested estimate for a bill that closes later (e.g. electricity):
 * average of the last 3 months (ordered oldest to newest), rounded to the cent.
 * Uses fewer months when there is less history, and the fallback when none.
 */
export function suggestEstimate(history: readonly ExpenseInput[], fallback: Cents): Cents {
  const recent = history.slice(-ESTIMATE_AVERAGE_MONTHS).map(effectiveExpenseAmount);
  return recent.length === 0 ? fallback : Math.round(sum(recent) / recent.length);
}
