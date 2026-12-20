import { describe, expect, test } from "bun:test";
import { suggestEstimate } from "./estimate";

describe("rule 6: suggested estimate (3-month average)", () => {
  test("average of the last 3 months, using actual amounts", () => {
    const history = [
      { estimatedAmount: 25_000, actualAmount: 28_000 },
      { estimatedAmount: 25_000, actualAmount: 26_000 },
      { estimatedAmount: 25_000, actualAmount: 30_000 },
      { estimatedAmount: 25_000, actualAmount: 31_000 },
    ];
    expect(suggestEstimate(history, 0)).toBe(29_000);
  });

  test("falls back to the estimate when a month has no actual amount", () => {
    const history = [
      { estimatedAmount: 30_000, actualAmount: 30_000 },
      { estimatedAmount: 27_000, actualAmount: null },
    ];
    expect(suggestEstimate(history, 0)).toBe(28_500);
  });

  test("no history → default amount", () => {
    expect(suggestEstimate([], 28_000)).toBe(28_000);
  });

  test("rounds to the nearest cent", () => {
    const history = [
      { estimatedAmount: 0, actualAmount: 100 },
      { estimatedAmount: 0, actualAmount: 100 },
      { estimatedAmount: 0, actualAmount: 101 },
    ];
    expect(suggestEstimate(history, 0)).toBe(100);
  });
});
