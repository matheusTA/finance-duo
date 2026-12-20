import { sum } from "./money";
import type { Cents, ExpenseInput, IncomeInput } from "./types";

/**
 * Rule 6: difference between the actual and the estimated bill, carried to the
 * next month. Positive = the bill was higher (reduces next month's surplus).
 * Zero while the actual amount is unknown.
 */
export function expenseAdjustment(expense: ExpenseInput): Cents {
  return expense.actualAmount === null ? 0 : expense.actualAmount - expense.estimatedAmount;
}

export interface SurplusInput {
  incomes: readonly IncomeInput[];
  expenses: readonly ExpenseInput[];
  /** Adjustments carried from previous months (positive reduces the surplus). */
  adjustments: readonly Cents[];
}

export interface SurplusResult {
  salaryIncome: Cents;
  fixedExpenses: Cents;
  adjustments: Cents;
  surplus: Cents;
}

/**
 * Rule 1: surplus = received salary incomes − fixed expenses − adjustments.
 * Expenses always count with their estimated amount; the difference to the
 * actual amount goes to the next month (rule 6). Extra income is not part of
 * the surplus (rule 5).
 */
export function calculateSurplus(input: SurplusInput): SurplusResult {
  const salaryIncome = sum(
    input.incomes.filter((i) => i.received && i.type === "salary").map((i) => i.amount),
  );
  const fixedExpenses = sum(input.expenses.map((e) => e.estimatedAmount));
  const adjustments = sum(input.adjustments);
  return { salaryIncome, fixedExpenses, adjustments, surplus: salaryIncome - fixedExpenses - adjustments };
}
