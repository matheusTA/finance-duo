import { describe, expect, test } from "bun:test";
import { calculateSurplus, expenseAdjustment } from "./surplus";

describe("rule 1: surplus", () => {
  test("salaries − fixed expenses", () => {
    const result = calculateSurplus({
      incomes: [
        { amount: 1_000_000, type: "salary", received: true },
        { amount: 500_000, type: "salary", received: true },
      ],
      expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
      adjustments: [],
    });
    expect(result).toEqual({
      salaryIncome: 1_500_000,
      fixedExpenses: 600_000,
      adjustments: 0,
      surplus: 900_000,
    });
  });

  test("ignores incomes not received yet and extra income", () => {
    const result = calculateSurplus({
      incomes: [
        { amount: 1_000_000, type: "salary", received: true },
        { amount: 400_000, type: "salary", received: false },
        { amount: 150_000, type: "extra", received: true },
      ],
      expenses: [],
      adjustments: [],
    });
    expect(result.salaryIncome).toBe(1_000_000);
  });

  test("expenses count with the estimated amount (the difference goes to next month)", () => {
    const result = calculateSurplus({
      incomes: [{ amount: 1_000_000, type: "salary", received: true }],
      expenses: [
        { estimatedAmount: 300_000, actualAmount: null },
        { estimatedAmount: 25_000, actualAmount: 28_000 },
      ],
      adjustments: [],
    });
    expect(result.fixedExpenses).toBe(325_000);
  });

  test("a positive adjustment (bill came higher) reduces the surplus", () => {
    const result = calculateSurplus({
      incomes: [{ amount: 1_000_000, type: "salary", received: true }],
      expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
      adjustments: [3_000],
    });
    expect(result.surplus).toBe(397_000);
  });

  test("a negative adjustment (bill came lower) increases the surplus", () => {
    const result = calculateSurplus({
      incomes: [{ amount: 1_000_000, type: "salary", received: true }],
      expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
      adjustments: [-2_000],
    });
    expect(result.surplus).toBe(402_000);
  });
});

describe("rule 6: adjustment from an estimated bill", () => {
  test("bill higher than estimated → positive", () => {
    expect(expenseAdjustment({ estimatedAmount: 25_000, actualAmount: 28_000 })).toBe(3_000);
  });

  test("bill lower than estimated → negative", () => {
    expect(expenseAdjustment({ estimatedAmount: 25_000, actualAmount: 23_000 })).toBe(-2_000);
  });

  test("actual amount unknown or equal → zero", () => {
    expect(expenseAdjustment({ estimatedAmount: 25_000, actualAmount: null })).toBe(0);
    expect(expenseAdjustment({ estimatedAmount: 25_000, actualAmount: 25_000 })).toBe(0);
  });
});
