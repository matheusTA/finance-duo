import { describe, expect, test } from "bun:test";
import { calculateMonthDistribution, distributionDelta, type MonthDistributionInput } from "./distribution";
import { type GoalInput, goalMonthlyNeed, monthsUntil } from "./goals";
import { DEFAULT_RULE_SET as rules, type IncomeInput } from "./types";

const salary = (amount: number, received = true): IncomeInput => ({ amount, type: "salary", received });
const extra = (amount: number): IncomeInput => ({ amount, type: "extra", received: true });
const january = { year: 2027, month: 1 };

/** Salaries of the example month: surplus 9.000,00 → investment 2.500,00. */
const EXAMPLE_INCOMES = [salary(1_000_000), salary(500_000)];
const INVESTMENT = 250_000;

function month(overrides: Partial<MonthDistributionInput>): MonthDistributionInput {
  return {
    rules,
    incomes: EXAMPLE_INCOMES,
    expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
    adjustments: [],
    // Reserve already at its target unless a test says otherwise.
    reserveBalance: 10_000_000,
    recentFixedExpenseTotals: [600_000],
    period: january,
    ...overrides,
  };
}

/** Goal that needs exactly `need` this month (one month left). */
const goal = (id: number, need: number, balance = 0): GoalInput => ({
  id,
  targetAmount: need + balance,
  targetDate: "2027-01-31",
  balance,
});

const goalsOf = (destination: { goals: { goalId: number; amount: number }[] }) =>
  Object.fromEntries(destination.goals.map((g) => [g.goalId, g.amount]));

describe("monthly need of a goal", () => {
  test("months left count the current month", () => {
    expect(monthsUntil("2027-06-30", january)).toBe(6);
    expect(monthsUntil("2027-01-15", january)).toBe(1);
    expect(monthsUntil("2026-12-31", january)).toBe(0);
  });

  test("missing amount divided by the months left, rounded up to the cent", () => {
    const trip = { id: 1, targetAmount: 600_000, targetDate: "2027-06-30", balance: 0 };
    expect(goalMonthlyNeed(trip, january)).toBe(100_000);
    expect(goalMonthlyNeed({ ...trip, targetAmount: 100_000, targetDate: "2027-03-31" }, january)).toBe(33_334);
    expect(goalMonthlyNeed({ ...trip, balance: 450_000 }, january)).toBe(25_000);
  });

  test("past the date it needs everything still missing; a reached goal needs nothing", () => {
    const late = { id: 1, targetAmount: 600_000, targetDate: "2026-10-31", balance: 150_000 };
    expect(goalMonthlyNeed(late, january)).toBe(450_000);
    expect(goalMonthlyNeed({ ...late, balance: 600_000 }, january)).toBe(0);
    expect(goalMonthlyNeed({ ...late, balance: 700_000 }, january)).toBe(0);
  });
});

describe("investment cascade: reserve → goals by priority → long term", () => {
  test("without goals everything after the reserve goes to long term", () => {
    const result = calculateMonthDistribution(month({ goals: [] }));
    expect(result.surplusDestination).toEqual({ emergencyReserve: 0, goals: [], longTerm: INVESTMENT });
  });

  test("goals are funded in priority order and the rest goes to long term", () => {
    const result = calculateMonthDistribution(month({ goals: [goal(1, 100_000), goal(2, 50_000)] }));
    expect(goalsOf(result.surplusDestination)).toEqual({ 1: 100_000, 2: 50_000 });
    expect(result.surplusDestination.longTerm).toBe(INVESTMENT - 150_000);
    expect(result.goalNeeds).toEqual([
      { goalId: 1, amount: 100_000 },
      { goalId: 2, amount: 50_000 },
    ]);
  });

  test("when the money runs out mid-list, lower priorities get nothing this month", () => {
    const result = calculateMonthDistribution(
      month({ goals: [goal(1, 100_000), goal(2, 200_000), goal(3, 50_000)] }),
    );
    expect(goalsOf(result.surplusDestination)).toEqual({ 1: 100_000, 2: 150_000, 3: 0 });
    expect(result.surplusDestination.longTerm).toBe(0);
  });

  test("the reserve gap comes before any goal", () => {
    const result = calculateMonthDistribution(
      month({ reserveBalance: 1_700_000, goals: [goal(1, 100_000), goal(2, 200_000)] }),
    );
    expect(result.reserveTarget).toBe(1_800_000);
    expect(result.surplusDestination.emergencyReserve).toBe(100_000);
    expect(goalsOf(result.surplusDestination)).toEqual({ 1: 100_000, 2: 50_000 });
  });

  test("a goal already reached or past its date is handled by its need", () => {
    const reached: GoalInput = { id: 1, targetAmount: 300_000, targetDate: "2027-12-31", balance: 300_000 };
    const late: GoalInput = { id: 2, targetAmount: 300_000, targetDate: "2026-11-30", balance: 200_000 };
    const result = calculateMonthDistribution(month({ goals: [reached, late] }));
    expect(goalsOf(result.surplusDestination)).toEqual({ 1: 0, 2: 100_000 });
    expect(result.surplusDestination.longTerm).toBe(INVESTMENT - 100_000);
  });

  test("the extra-income investment continues the cascade where the surplus stopped", () => {
    const result = calculateMonthDistribution(
      month({
        incomes: [...EXAMPLE_INCOMES, extra(100_000)],
        goals: [goal(1, 100_000), goal(2, 200_000), goal(3, 50_000)],
      }),
    );
    // Surplus investment: 1.000,00 + 1.500,00; extra investment 500,00 finishes goal 2 (500,00 open).
    expect(goalsOf(result.surplusDestination)).toEqual({ 1: 100_000, 2: 150_000, 3: 0 });
    expect(result.extraInvestment).toBe(50_000);
    expect(goalsOf(result.extraDestination)).toEqual({ 1: 0, 2: 50_000, 3: 0 });
    expect(result.extraDestination.longTerm).toBe(0);
    expect(result.lines.filter((l) => l.account.startsWith("goal:"))).toEqual([
      { account: "goal:1", source: "surplus", amount: 100_000 },
      { account: "goal:2", source: "surplus", amount: 150_000 },
      { account: "goal:2", source: "extra", amount: 50_000 },
    ]);
  });

  test("incremental distribution only transfers the differences, goals between reserve and long term", () => {
    const goals = [goal(1, 100_000), goal(2, 50_000)];
    // Step 1: only the first salary arrived (no investment yet).
    const step1 = calculateMonthDistribution(month({ incomes: [salary(1_000_000), salary(500_000, false)], goals }));
    expect(step1.investment).toBe(0);
    // Step 2: the second salary arrives.
    const step2 = calculateMonthDistribution(month({ goals }));
    const pending = distributionDelta(step2.lines, step1.lines);
    expect(pending.map((l) => l.account)).toEqual([
      "personal_1",
      "personal_2",
      "joint",
      "goal:1",
      "goal:2",
      "long_term",
    ]);
    expect(pending.find((l) => l.account === "goal:1")?.amount).toBe(100_000);
    // Recalculating with the same data after transferring leaves nothing pending.
    expect(distributionDelta(step2.lines, step2.lines)).toEqual([]);
  });
});
