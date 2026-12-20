// Shapes returned by the API (apps/api). Money is always integer cents.

export interface Person {
  id: number;
  name: string;
  active: boolean;
}

export type AccountType = "personal" | "joint" | "emergency_reserve" | "goal" | "long_term";

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  personId: number | null;
  active: boolean;
  /** Goals ("caixinhas") only. */
  targetAmount: number | null;
  targetDate: string | null;
  /** Goals only: 1 = funded first. */
  priority: number;
  lastBalance: number | null;
  lastBalanceDate: string | null;
}

/** A goal in Cadastros → Caixinhas. */
export interface Goal extends Account {
  /** Transfers to it on or after the last balance date (balance probably outdated). */
  transfersSinceBalance: number;
  /** What it needs in the current calendar month. */
  monthlyNeed: number;
}

export interface GoalList {
  goals: Goal[];
  longTerm: (Account & { transfersSinceBalance: number }) | null;
}

export interface AccountBalance {
  id: number;
  accountId: number;
  date: string;
  balance: number;
}

export type EstimationMode = "fixed" | "three_month_average";

export interface Category {
  id: number;
  name: string;
  group: "income" | "fixed_expense";
  personId: number | null;
  defaultAmount: number;
  estimationMode: EstimationMode;
  sortOrder: number;
  active: boolean;
}

export interface RuleSet {
  id: number;
  effectiveFrom: string;
  investmentBase: number;
  surplusThreshold: number;
  investmentPctAboveThreshold: number;
  shareFloor: number;
  extraIncomeInvestmentPct: number;
  reserveTargetMonths: number;
}

export interface MonthRow {
  id: number;
  year: number;
  month: number;
  status: "open" | "closed";
  ruleSetId: number;
}

export interface Income {
  id: number;
  monthId: number;
  categoryId: number | null;
  personId: number;
  description: string | null;
  amount: number;
  receivedOn: string | null;
  type: "salary" | "extra";
  personName: string | null;
  categoryName: string | null;
}

export interface Expense {
  id: number;
  monthId: number;
  categoryId: number | null;
  description: string | null;
  estimatedAmount: number;
  actualAmount: number | null;
  paid: boolean;
  categoryName: string | null;
  estimationMode: EstimationMode;
  adjustment: number;
}

export interface Adjustment {
  id: number;
  amount: number;
  description: string;
  sourceYear: number;
  sourceMonth: number;
  estimatedAmount: number;
  actualAmount: number | null;
}

export type AccountRole = "personal_1" | "personal_2" | "joint" | "emergency_reserve" | "long_term";

/** A fixed role or a goal ("goal:<account id>"). */
export type AccountKey = AccountRole | `goal:${number}`;

export interface PendingLine {
  account: AccountKey;
  source: "surplus" | "extra";
  amount: number;
  accountId: number | null;
  accountName: string;
}

export interface Shares {
  personal1: number;
  personal2: number;
  joint: number;
}

export interface Calculation {
  salaryIncome: number;
  fixedExpenses: number;
  adjustments: number;
  surplus: number;
  investment: number;
  shares: Shares;
  deficit: number;
  extraIncome: number;
  extraInvestment: number;
  extraShares: Shares;
  reserveTarget: number;
  goalNeeds: { goalId: number; amount: number }[];
  surplusDestination: InvestmentDestination;
  extraDestination: InvestmentDestination;
}

/** Investment split: reserve first, then goals by priority, the rest to long term. */
export interface InvestmentDestination {
  emergencyReserve: number;
  goals: { goalId: number; amount: number }[];
  longTerm: number;
}

export interface BalanceInfo {
  accountId: number | null;
  lastBalance: number | null;
  lastBalanceDate: string | null;
  balanceForCalculation: number;
  transfersSinceBalance: number;
}

export interface MonthGoal extends BalanceInfo {
  accountId: number;
  name: string;
  targetAmount: number;
  targetDate: string;
  priority: number;
  monthlyNeed: number;
}

export interface DistributionStep {
  id: number;
  monthId: number;
  date: string;
  note: string | null;
  items: { id: number; accountId: number; accountName: string | null; amount: number; source: "surplus" | "extra" }[];
}

export interface MonthView {
  month: MonthRow;
  rules: RuleSet;
  incomes: Income[];
  expenses: Expense[];
  adjustments: Adjustment[];
  distributions: DistributionStep[];
  calculation: Calculation;
  pending: PendingLine[];
  setupError: string | null;
  roleNames: Record<AccountRole, string> | null;
  reserve: BalanceInfo;
  goals: MonthGoal[];
  people: Person[];
}

export interface HistoryRow {
  id: number;
  year: number;
  month: number;
  status: "open" | "closed";
  salaryIncome: number;
  extraIncome: number;
  fixedExpenses: number;
  adjustments: number;
  surplus: number;
  invested: number;
  personal1: number;
  personal2: number;
  joint: number;
  pending: number;
}

export interface History {
  months: HistoryRow[];
  totals: Omit<HistoryRow, "id" | "year" | "month" | "status">;
  years: number[];
  shareNames: [string, string, string];
}
