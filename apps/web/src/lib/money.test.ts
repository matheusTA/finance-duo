import { describe, expect, test } from "bun:test";
import { formatBRL, formatDecimal } from "./money";

describe("Brazilian money format", () => {
  test("formats cents", () => {
    expect(formatBRL(123_456)).toBe("R$ 1.234,56");
    expect(formatBRL(-2_000)).toBe("-R$ 20,00");
    expect(formatBRL(0)).toBe("R$ 0,00");
  });
});

test("formatDecimal drops the currency symbol", () => {
  expect(formatDecimal(123456)).toBe("1.234,56");
  expect(formatDecimal(-5)).toBe("-0,05");
});
