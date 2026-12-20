/** Money in integer cents (R$ 1,00 = 100). */
export type Cents = number;

/** Parameters of the calculation rules (table rule_set). Percentages are whole numbers (50 = 50%). */
export interface RuleSet {
  investmentBase: Cents;
  surplusThreshold: Cents;
  investmentPctAboveThreshold: number;
  shareFloor: Cents;
  extraIncomeInvestmentPct: number;
  reserveTargetMonths: number;
}

/** Rule values decided on 17-18/12/2026. */
export const DEFAULT_RULE_SET: RuleSet = {
  investmentBase: 200_000,
  surplusThreshold: 800_000,
  investmentPctAboveThreshold: 50,
  shareFloor: 150_000,
  extraIncomeInvestmentPct: 50,
  reserveTargetMonths: 3,
};

export type IncomeType = "salary" | "extra";

export interface IncomeInput {
  amount: Cents;
  type: IncomeType;
  /** Only received incomes enter the calculation. */
  received: boolean;
}

export interface ExpenseInput {
  estimatedAmount: Cents;
  /** Null while the bill has not arrived yet. */
  actualAmount: Cents | null;
}

/**
 * Destination of a transfer. The two personal shares are always equal, so
 * which person is 1 or 2 is up to the caller.
 */
export type AccountRole = "personal_1" | "personal_2" | "joint" | "emergency_reserve" | "long_term";

/** A goal account ("caixinha") in distribution lines: "goal:<account id>". */
export type GoalKey = `goal:${number}`;

/** Destination of a distribution line: one of the fixed roles or a goal. */
export type AccountKey = AccountRole | GoalKey;

export type DistributionSource = "surplus" | "extra";

export interface DistributionLine {
  account: AccountKey;
  source: DistributionSource;
  amount: Cents;
}
