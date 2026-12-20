import { describe, expect, test } from "bun:test";
import { rawInvestment, splitSurplus } from "./investment";
import { DEFAULT_RULE_SET as rules } from "./types";

describe("rule 2: investment", () => {
  test("base only when the surplus is at or below the threshold", () => {
    expect(rawInvestment(800_000, rules)).toBe(200_000);
    expect(rawInvestment(700_000, rules)).toBe(200_000);
  });

  test("base + 50% of the surplus above the threshold", () => {
    expect(rawInvestment(900_001, rules)).toBe(250_000);
    expect(rawInvestment(1_100_000, rules)).toBe(350_000);
  });

  test("an odd cent above the threshold is rounded down (stays in the shares)", () => {
    expect(splitSurplus(800_001, rules)).toEqual({
      investment: 200_000,
      shares: { personal1: 200_000, personal2: 200_000, joint: 200_001 },
      deficit: 0,
    });
  });
});

describe("rules 2 and 3: share floor and 3 equal shares", () => {
  test("example: surplus 9.000 → investment 2.500 and shares 2.166,66 / 2.166,66 / 2.166,68", () => {
    expect(splitSurplus(900_000, rules)).toEqual({
      investment: 250_000,
      shares: { personal1: 216_666, personal2: 216_666, joint: 216_668 },
      deficit: 0,
    });
  });

  test("surplus 5.000 → shares 1.500 each and investment 500", () => {
    expect(splitSurplus(500_000, rules)).toEqual({
      investment: 50_000,
      shares: { personal1: 150_000, personal2: 150_000, joint: 150_000 },
      deficit: 0,
    });
  });

  test("surplus exactly 3 × floor + base → full base investment", () => {
    expect(splitSurplus(650_000, rules).investment).toBe(200_000);
  });

  test("surplus exactly 3 × floor → no investment", () => {
    expect(splitSurplus(450_000, rules)).toEqual({
      investment: 0,
      shares: { personal1: 150_000, personal2: 150_000, joint: 150_000 },
      deficit: 0,
    });
  });

  test("surplus below 3 × floor → no investment, shares split what there is", () => {
    expect(splitSurplus(400_000, rules)).toEqual({
      investment: 0,
      shares: { personal1: 133_333, personal2: 133_333, joint: 133_334 },
      deficit: 0,
    });
  });

  test("zero surplus → nothing distributed", () => {
    expect(splitSurplus(0, rules)).toEqual({
      investment: 0,
      shares: { personal1: 0, personal2: 0, joint: 0 },
      deficit: 0,
    });
  });

  test("negative surplus → nothing distributed and the deficit is reported", () => {
    expect(splitSurplus(-100_000, rules)).toEqual({
      investment: 0,
      shares: { personal1: 0, personal2: 0, joint: 0 },
      deficit: 100_000,
    });
  });

  test("uses the rule set values (versioned rules)", () => {
    const custom = { ...rules, investmentBase: 100_000, shareFloor: 200_000 };
    expect(splitSurplus(700_000, custom).investment).toBe(100_000);
    expect(splitSurplus(650_000, custom).investment).toBe(50_000);
  });
});
