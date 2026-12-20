import { describe, expect, test } from "bun:test";
import { allocateInvestment } from "./goals";
import { averageRecentFixedExpenses, reserveTarget } from "./reserve";

/** Investment split with only the reserve (no goals), as before the goals decision. */
const splitInvestmentDestination = (investment: number, balance: number, target: number) => {
  const { emergencyReserve, longTerm } = allocateInvestment(investment, {
    reserve: Math.max(0, target - balance),
    goals: [],
  }).destination;
  return { emergencyReserve, longTerm };
};
import { DEFAULT_RULE_SET as rules } from "./types";

describe("rule 4: reserve target", () => {
  test("3 × average of the last 3 months (older months ignored)", () => {
    const totals = [100_000, 620_000, 600_000, 610_000];
    expect(averageRecentFixedExpenses(totals)).toBe(610_000);
    expect(reserveTarget(totals, rules)).toBe(1_830_000);
  });

  test("uses the months available when there are fewer than 3", () => {
    expect(averageRecentFixedExpenses([600_000])).toBe(600_000);
    expect(averageRecentFixedExpenses([100, 101])).toBe(101);
  });

  test("no history → target zero", () => {
    expect(reserveTarget([], rules)).toBe(0);
  });
});

describe("rule 4: investment destination", () => {
  test("below the target → everything to the reserve", () => {
    expect(splitInvestmentDestination(250_000, 1_000_000, 1_830_000)).toEqual({
      emergencyReserve: 250_000,
      longTerm: 0,
    });
  });

  test("target reached this month → split between reserve and long term", () => {
    expect(splitInvestmentDestination(250_000, 1_700_000, 1_830_000)).toEqual({
      emergencyReserve: 130_000,
      longTerm: 120_000,
    });
  });

  test("target already reached (or passed) → everything to long term", () => {
    expect(splitInvestmentDestination(250_000, 1_830_000, 1_830_000)).toEqual({
      emergencyReserve: 0,
      longTerm: 250_000,
    });
    expect(splitInvestmentDestination(250_000, 2_100_000, 1_830_000).longTerm).toBe(250_000);
  });
});
