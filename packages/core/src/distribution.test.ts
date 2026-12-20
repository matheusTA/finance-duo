import { describe, expect, test } from "bun:test";
import { calculateMonthDistribution, distributionDelta, type MonthDistributionInput } from "./distribution";
import { DEFAULT_RULE_SET as rules, type IncomeInput } from "./types";

const salary = (amount: number, received = true): IncomeInput => ({ amount, type: "salary", received });
const extra = (amount: number, received = true): IncomeInput => ({ amount, type: "extra", received });

function month(overrides: Partial<MonthDistributionInput>): MonthDistributionInput {
  return {
    rules,
    incomes: [],
    expenses: [],
    adjustments: [],
    reserveBalance: 0,
    recentFixedExpenseTotals: [],
    ...overrides,
  };
}

describe("month distribution (rules 1–5)", () => {
  test("example month with the reserve reaching its target mid-month", () => {
    const result = calculateMonthDistribution(
      month({
        incomes: [salary(1_000_000), salary(500_000)],
        expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
        reserveBalance: 1_700_000,
        recentFixedExpenseTotals: [620_000, 600_000, 610_000],
      }),
    );
    expect(result.surplus).toBe(900_000);
    expect(result.investment).toBe(250_000);
    expect(result.reserveTarget).toBe(1_830_000);
    expect(result.surplusDestination).toEqual({ emergencyReserve: 130_000, goals: [], longTerm: 120_000 });
    expect(result.lines).toEqual([
      { account: "personal_1", source: "surplus", amount: 216_666 },
      { account: "personal_2", source: "surplus", amount: 216_666 },
      { account: "joint", source: "surplus", amount: 216_668 },
      { account: "emergency_reserve", source: "surplus", amount: 130_000 },
      { account: "long_term", source: "surplus", amount: 120_000 },
    ]);
  });

  test("tax refund and PLR follow the extra-income rule", () => {
    const result = calculateMonthDistribution(
      month({
        incomes: [salary(1_500_000), extra(40_000), extra(150_000)],
        expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
        reserveBalance: 0,
        recentFixedExpenseTotals: [600_000],
      }),
    );
    expect(result.surplus).toBe(900_000);
    expect(result.investment).toBe(250_000);
    expect(result.shares).toEqual({ personal1: 216_666, personal2: 216_666, joint: 216_668 });
    expect(result.extraIncome).toBe(190_000);
    expect(result.extraInvestment).toBe(95_000);
    expect(result.extraShares).toEqual({ personal1: 31_666, personal2: 31_666, joint: 31_668 });
  });

  test("the reserve gap is filled by the surplus investment first, then by the extra", () => {
    const result = calculateMonthDistribution(
      month({
        incomes: [salary(1_500_000), extra(190_000)],
        expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
        reserveBalance: 1_000_000,
        recentFixedExpenseTotals: [433_333], // target 1.299.999 → gap 299.999
      }),
    );
    expect(result.surplusDestination).toEqual({ emergencyReserve: 250_000, goals: [], longTerm: 0 });
    expect(result.extraDestination).toEqual({ emergencyReserve: 49_999, goals: [], longTerm: 45_001 });
  });

  test("negative surplus: no surplus lines, deficit reported, extra still distributed", () => {
    const result = calculateMonthDistribution(
      month({
        incomes: [salary(500_000), extra(60_000)],
        expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
        reserveBalance: 5_000_000,
        recentFixedExpenseTotals: [600_000],
      }),
    );
    expect(result.deficit).toBe(100_000);
    expect(result.lines).toEqual([
      { account: "personal_1", source: "extra", amount: 10_000 },
      { account: "personal_2", source: "extra", amount: 10_000 },
      { account: "joint", source: "extra", amount: 10_000 },
      { account: "long_term", source: "extra", amount: 30_000 },
    ]);
  });

  test("an adjustment from last month's electricity bill changes the surplus", () => {
    const base = month({
      incomes: [salary(1_500_000)],
      expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
    });
    expect(calculateMonthDistribution({ ...base, adjustments: [3_000] }).surplus).toBe(897_000);
    expect(calculateMonthDistribution({ ...base, adjustments: [-2_000] }).surplus).toBe(902_000);
  });
});

describe("rule 7: staged distribution (second salary arrives late)", () => {
  const december = (secondReceived: boolean) =>
    month({
      incomes: [salary(1_100_000), salary(500_000, secondReceived)],
      expenses: [{ estimatedAmount: 600_000, actualAmount: null }],
      reserveBalance: 1_740_000,
      recentFixedExpenseTotals: [600_000], // target 1.800.000 → gap 60.000
    });

  test("step 1, payday: only the first salary; the share floor reduces the investment", () => {
    const step1 = calculateMonthDistribution(december(false));
    expect(step1.surplus).toBe(500_000);
    expect(step1.investment).toBe(50_000);
    expect(step1.shares).toEqual({ personal1: 150_000, personal2: 150_000, joint: 150_000 });
    expect(distributionDelta(step1.lines, [])).toEqual(step1.lines);
  });

  test("step 2, the second salary arrives: only the difference is transferred", () => {
    const step1 = calculateMonthDistribution(december(false));
    const step2 = calculateMonthDistribution(december(true));
    expect(step2.investment).toBe(300_000);
    expect(step2.shares).toEqual({ personal1: 233_333, personal2: 233_333, joint: 233_334 });
    expect(distributionDelta(step2.lines, step1.lines)).toEqual([
      { account: "personal_1", source: "surplus", amount: 83_333 },
      { account: "personal_2", source: "surplus", amount: 83_333 },
      { account: "joint", source: "surplus", amount: 83_334 },
      { account: "emergency_reserve", source: "surplus", amount: 10_000 },
      { account: "long_term", source: "surplus", amount: 240_000 },
    ]);
  });

  test("nothing new → no transfers", () => {
    const step = calculateMonthDistribution(december(true));
    expect(distributionDelta(step.lines, step.lines)).toEqual([]);
  });

  test("extra income arriving later only adds extra lines", () => {
    const before = calculateMonthDistribution(december(true));
    const after = calculateMonthDistribution({
      ...december(true),
      incomes: [...december(true).incomes, extra(60_000)],
    });
    expect(distributionDelta(after.lines, before.lines)).toEqual([
      { account: "personal_1", source: "extra", amount: 10_000 },
      { account: "personal_2", source: "extra", amount: 10_000 },
      { account: "joint", source: "extra", amount: 10_000 },
      { account: "long_term", source: "extra", amount: 30_000 },
    ]);
  });

  test("an estimate raised after a distribution gives negative lines", () => {
    const before = calculateMonthDistribution(december(true));
    const after = calculateMonthDistribution({
      ...december(true),
      expenses: [{ estimatedAmount: 630_000, actualAmount: null }],
    });
    const delta = distributionDelta(after.lines, before.lines);
    expect(delta.every((line) => line.amount < 0)).toBe(true);
    expect(delta.find((line) => line.account === "long_term")?.amount).toBe(-15_000);
  });

  test("delta sums several earlier steps", () => {
    const target = [{ account: "joint" as const, source: "surplus" as const, amount: 300 }];
    const already = [
      { account: "joint" as const, source: "surplus" as const, amount: 100 },
      { account: "joint" as const, source: "surplus" as const, amount: 150 },
    ];
    expect(distributionDelta(target, already)).toEqual([{ account: "joint", source: "surplus", amount: 50 }]);
  });
});
