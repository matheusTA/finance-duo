import { describe, expect, test } from "bun:test";
import { splitExtraIncome } from "./extra";
import { DEFAULT_RULE_SET as rules } from "./types";

describe("rule 5: extra income", () => {
  test("PLR of 1.500,01: 50% investment (rounded down), 50% in 3 shares", () => {
    expect(splitExtraIncome(150_001, rules)).toEqual({
      investment: 75_000,
      shares: { personal1: 25_000, personal2: 25_000, joint: 25_001 },
    });
  });

  test("no share floor applies to extra income", () => {
    expect(splitExtraIncome(60_000, rules)).toEqual({
      investment: 30_000,
      shares: { personal1: 10_000, personal2: 10_000, joint: 10_000 },
    });
  });

  test("no extra income → nothing", () => {
    expect(splitExtraIncome(0, rules).investment).toBe(0);
  });
});
