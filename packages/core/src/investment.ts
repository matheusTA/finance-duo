import { percentOf, splitEvenly } from "./money";
import type { Cents, RuleSet } from "./types";

export const SHARE_COUNT = 3;

export interface Shares {
  personal1: Cents;
  personal2: Cents;
  joint: Cents;
}

export interface SurplusSplit {
  investment: Cents;
  shares: Shares;
  /** How much the surplus is negative (0 when it is not). Nothing is distributed. */
  deficit: Cents;
}

/** Investment before the share floor: base + pct of the surplus above the threshold. */
export function rawInvestment(surplus: Cents, rules: RuleSet): Cents {
  const excess = Math.max(0, surplus - rules.surplusThreshold);
  return rules.investmentBase + percentOf(excess, rules.investmentPctAboveThreshold);
}

/** Splits an amount into the 3 equal shares; leftover cents go to the joint share. */
export function splitIntoShares(amount: Cents): Shares {
  const [personal1 = 0, personal2 = 0, joint = 0] = splitEvenly(amount, SHARE_COUNT);
  return { personal1, personal2, joint };
}

/**
 * Rules 2 and 3: investment, reduced (down to zero) so each share gets at
 * least the floor; the rest is split into 3 equal shares.
 * Surplus below 3 × floor: no investment and the shares split what there is.
 * Negative surplus: nothing is distributed and the deficit is reported.
 */
export function splitSurplus(surplus: Cents, rules: RuleSet): SurplusSplit {
  if (surplus <= 0) {
    return { investment: 0, shares: splitIntoShares(0), deficit: Math.max(0, -surplus) };
  }
  const maxInvestment = Math.max(0, surplus - SHARE_COUNT * rules.shareFloor);
  const investment = Math.min(rawInvestment(surplus, rules), maxInvestment);
  return { investment, shares: splitIntoShares(surplus - investment), deficit: 0 };
}
