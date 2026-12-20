import { splitExtraIncome } from "./extra";
import {
  allocateInvestment,
  type GoalInput,
  goalIdOf,
  goalKey,
  goalMonthlyNeed,
  type InvestmentDestination,
  type YearMonth,
} from "./goals";
import { sum } from "./money";
import { type Shares, splitSurplus } from "./investment";
import { reserveTarget } from "./reserve";
import { calculateSurplus, type SurplusInput, type SurplusResult } from "./surplus";
import type { AccountKey, AccountRole, Cents, DistributionLine, DistributionSource, RuleSet } from "./types";

export interface MonthDistributionInput extends SurplusInput {
  rules: RuleSet;
  /**
   * Real emergency reserve balance, NOT counting this month's distributions
   * (so recalculating the month gives the same destination split).
   */
  reserveBalance: Cents;
  /** Fixed-expense totals of the recent months, oldest to newest, including this month. */
  recentFixedExpenseTotals: readonly Cents[];
  /** Active goals in priority order (first = funded first). */
  goals?: readonly GoalInput[];
  /** The month being calculated (for the months left until each goal's date). */
  period?: YearMonth;
}

export interface MonthDistribution extends SurplusResult {
  investment: Cents;
  shares: Shares;
  deficit: Cents;
  extraIncome: Cents;
  extraInvestment: Cents;
  extraShares: Shares;
  reserveTarget: Cents;
  /** What each goal needed this month, in priority order. */
  goalNeeds: { goalId: number; amount: Cents }[];
  /** Destination of the surplus investment and of the extra-income investment. */
  surplusDestination: InvestmentDestination;
  extraDestination: InvestmentDestination;
  /** What each account should have received in the month so far (non-zero lines). */
  lines: DistributionLine[];
}

/**
 * Full month calculation with every income received so far (rules 1–5 and the
 * goals decision of 19/12/2026). The investment fills, in order, the reserve
 * gap, each goal's monthly need by priority and then long term; the surplus
 * investment goes first, the extra-income investment continues where it stopped.
 */
export function calculateMonthDistribution(input: MonthDistributionInput): MonthDistribution {
  const { rules } = input;
  const surplusResult = calculateSurplus(input);
  const split = splitSurplus(surplusResult.surplus, rules);

  const extraIncome = sum(
    input.incomes.filter((i) => i.received && i.type === "extra").map((i) => i.amount),
  );
  const extra = splitExtraIncome(extraIncome, rules);

  const target = reserveTarget(input.recentFixedExpenseTotals, rules);
  const goals = input.goals ?? [];
  if (goals.length > 0 && !input.period) throw new Error("period is required to calculate goals");
  const goalNeeds = goals.map((g) => ({ goalId: g.id, amount: goalMonthlyNeed(g, input.period!) }));
  const fromSurplus = allocateInvestment(split.investment, {
    reserve: Math.max(0, target - input.reserveBalance),
    goals: goalNeeds,
  });
  const fromExtra = allocateInvestment(extra.investment, fromSurplus.remaining);
  const surplusDestination = fromSurplus.destination;
  const extraDestination = fromExtra.destination;

  const lines = [
    ...linesFor("surplus", split.shares, surplusDestination),
    ...linesFor("extra", extra.shares, extraDestination),
  ].filter((line) => line.amount !== 0);

  return {
    ...surplusResult,
    investment: split.investment,
    shares: split.shares,
    deficit: split.deficit,
    extraIncome,
    extraInvestment: extra.investment,
    extraShares: extra.shares,
    reserveTarget: target,
    goalNeeds,
    surplusDestination,
    extraDestination,
    lines,
  };
}

function linesFor(
  source: DistributionSource,
  shares: Shares,
  destination: InvestmentDestination,
): DistributionLine[] {
  return [
    { account: "personal_1", source, amount: shares.personal1 },
    { account: "personal_2", source, amount: shares.personal2 },
    { account: "joint", source, amount: shares.joint },
    { account: "emergency_reserve", source, amount: destination.emergencyReserve },
    ...destination.goals.map((g) => ({ account: goalKey(g.goalId), source, amount: g.amount })),
    { account: "long_term", source, amount: destination.longTerm },
  ];
}

/** Display order of the destinations; goals sit between the reserve and long term. */
const ROLE_RANK: Record<AccountRole, number> = {
  personal_1: 0,
  personal_2: 1,
  joint: 2,
  emergency_reserve: 3,
  long_term: 5,
};
const SOURCE_ORDER: readonly DistributionSource[] = ["surplus", "extra"];

/**
 * Rule 7: what still has to be transferred = month target − already
 * distributed, per account and source. Only non-zero lines are returned.
 * A negative amount means more was transferred than the month now needs
 * (e.g. an estimate was raised after a distribution).
 */
export function distributionDelta(
  target: readonly DistributionLine[],
  alreadyDistributed: readonly DistributionLine[],
): DistributionLine[] {
  const totals = new Map<string, Cents>();
  // Accounts in the order they first appear (goals keep their priority order).
  const accounts: AccountKey[] = [];
  const add = (line: DistributionLine, sign: 1 | -1) => {
    if (!accounts.includes(line.account)) accounts.push(line.account);
    const key = `${line.account}|${line.source}`;
    totals.set(key, (totals.get(key) ?? 0) + sign * line.amount);
  };
  target.forEach((line) => add(line, 1));
  alreadyDistributed.forEach((line) => add(line, -1));

  const rank = (account: AccountKey) => (goalIdOf(account) === null ? ROLE_RANK[account as AccountRole] : 4);
  const ordered = accounts
    .map((account, index) => ({ account, index }))
    .sort((a, b) => rank(a.account) - rank(b.account) || a.index - b.index)
    .map((a) => a.account);

  const result: DistributionLine[] = [];
  for (const source of SOURCE_ORDER) {
    for (const account of ordered) {
      const amount = totals.get(`${account}|${source}`) ?? 0;
      if (amount !== 0) result.push({ account, source, amount });
    }
  }
  return result;
}
