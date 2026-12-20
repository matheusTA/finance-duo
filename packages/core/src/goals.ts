import type { Cents, GoalKey } from "./types";

/** A savings box ("caixinha"): reaches `targetAmount` by `targetDate`. Given in priority order. */
export interface GoalInput {
  id: number;
  targetAmount: Cents;
  /** ISO date (YYYY-MM-DD). */
  targetDate: string;
  /** Real balance, NOT counting this month's transfers (like the reserve). */
  balance: Cents;
}

export interface YearMonth {
  year: number;
  month: number;
}

export const goalKey = (id: number): GoalKey => `goal:${id}`;

/** Goal id of a "goal:<id>" key, or null for the other accounts. */
export function goalIdOf(key: string): number | null {
  return key.startsWith("goal:") ? Number(key.slice(5)) : null;
}

/**
 * Months left to reach a goal, counting the current month: 1 when the
 * target date is in the current month, 0 or less when it has passed.
 */
export function monthsUntil(targetDate: string, current: YearMonth): number {
  const [year, month] = targetDate.split("-").map(Number) as [number, number];
  return year * 12 + month - (current.year * 12 + current.month) + 1;
}

/**
 * Decision of 19/12/2026, item 3: what a goal needs this month =
 * (target − balance) ÷ months left (rounded up to the cent). Past the date it
 * needs everything still missing; a goal already reached needs nothing.
 */
export function goalMonthlyNeed(goal: GoalInput, current: YearMonth): Cents {
  const missing = Math.max(0, goal.targetAmount - goal.balance);
  if (missing === 0) return 0;
  return Math.min(missing, Math.ceil(missing / Math.max(1, monthsUntil(goal.targetDate, current))));
}

export interface GoalAllocation {
  goalId: number;
  amount: Cents;
}

/** Where an investment amount goes: reserve first, then goals by priority, the rest to long term. */
export interface InvestmentDestination {
  emergencyReserve: Cents;
  goals: GoalAllocation[];
  longTerm: Cents;
}

/** What is still open in the month: the reserve gap and each goal's need, in priority order. */
export interface InvestmentNeeds {
  reserve: Cents;
  goals: GoalAllocation[];
}

/**
 * Decision of 19/12/2026, items 1, 2 and 4: fills the reserve gap, then each
 * goal in priority order up to its need; when the money runs out the next
 * goals get nothing. Whatever is left goes to long term.
 * Returns the split and the needs still open (for the extra-income investment).
 */
export function allocateInvestment(
  amount: Cents,
  needs: InvestmentNeeds,
): { destination: InvestmentDestination; remaining: InvestmentNeeds } {
  let left = Math.max(0, amount);
  const take = (need: Cents) => {
    const given = Math.min(left, Math.max(0, need));
    left -= given;
    return given;
  };

  const emergencyReserve = take(needs.reserve);
  const goals = needs.goals.map((g) => ({ goalId: g.goalId, amount: take(g.amount) }));
  return {
    destination: { emergencyReserve, goals, longTerm: left },
    remaining: {
      reserve: needs.reserve - emergencyReserve,
      goals: needs.goals.map((g, i) => ({ goalId: g.goalId, amount: g.amount - goals[i]!.amount })),
    },
  };
}
