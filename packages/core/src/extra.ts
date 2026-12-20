import { percentOf } from "./money";
import { type Shares, splitIntoShares } from "./investment";
import type { Cents, RuleSet } from "./types";

export interface ExtraSplit {
  investment: Cents;
  shares: Shares;
}

/** Rule 5: extra income (PLR, tax refund, 13th salary, vacation) outside the surplus. */
export function splitExtraIncome(extraIncome: Cents, rules: RuleSet): ExtraSplit {
  const amount = Math.max(0, extraIncome);
  const investment = percentOf(amount, rules.extraIncomeInvestmentPct);
  return { investment, shares: splitIntoShares(amount - investment) };
}
