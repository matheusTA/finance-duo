import { sum } from "./money";
import type { Cents, RuleSet } from "./types";

export const RESERVE_AVERAGE_MONTHS = 3;

/**
 * Average of the most recent monthly fixed-expense totals (up to 3, ordered
 * oldest to newest), rounded to the cent. Zero when there is no history.
 */
export function averageRecentFixedExpenses(monthlyTotals: readonly Cents[]): Cents {
  const recent = monthlyTotals.slice(-RESERVE_AVERAGE_MONTHS);
  return recent.length === 0 ? 0 : Math.round(sum(recent) / recent.length);
}

/** Rule 4: reserve target = target months × average fixed expenses. */
export function reserveTarget(monthlyTotals: readonly Cents[], rules: RuleSet): Cents {
  return rules.reserveTargetMonths * averageRecentFixedExpenses(monthlyTotals);
}
