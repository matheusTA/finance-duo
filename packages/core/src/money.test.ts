import { describe, expect, test } from "bun:test";
import { percentOf, splitEvenly, sum, toCents } from "./money";

describe("money helpers", () => {
  test("toCents converts reais to integer cents without float noise", () => {
    expect(toCents(1234.56)).toBe(123456);
    expect(toCents(0.1 + 0.2)).toBe(30);
  });

  test("sum adds cents", () => {
    expect(sum([])).toBe(0);
    expect(sum([100, 250, -50])).toBe(300);
  });

  test("percentOf rounds down to the cent", () => {
    expect(percentOf(100_000, 50)).toBe(50_000);
    expect(percentOf(200_001, 50)).toBe(100_000);
  });

  test("splitEvenly gives leftover cents to the last part", () => {
    expect(splitEvenly(650_000, 3)).toEqual([216_666, 216_666, 216_668]);
    expect(splitEvenly(300, 3)).toEqual([100, 100, 100]);
    expect(splitEvenly(0, 3)).toEqual([0, 0, 0]);
  });
});
