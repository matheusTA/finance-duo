import type { Cents } from "./types";

/** Converts reais (e.g. 1234.56) to integer cents (123456). */
export function toCents(reais: number): Cents {
  return Math.round(reais * 100);
}

export function sum(values: readonly Cents[]): Cents {
  return values.reduce((total, value) => total + value, 0);
}

/** Integer percentage of an amount, rounded down to the cent. */
export function percentOf(amount: Cents, pct: number): Cents {
  return Math.floor((amount * pct) / 100);
}

/**
 * Splits an amount into `parts` equal integer values. Cents that do not divide
 * evenly go to the last part (the joint share).
 */
export function splitEvenly(amount: Cents, parts: number): Cents[] {
  const each = Math.floor(amount / parts);
  const result = Array<Cents>(parts).fill(each);
  result[parts - 1] = amount - each * (parts - 1);
  return result;
}
