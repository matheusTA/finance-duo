import {
  type AccountKey,
  type AccountRole,
  calculateMonthDistribution,
  distributionDelta,
  type DistributionLine,
  expenseAdjustment,
  type GoalInput,
  goalIdOf,
  goalKey,
  goalMonthlyNeed,
  type MonthDistribution,
  suggestEstimate,
  sum,
} from "@finance-duo/core";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import type { Db } from "../db/client";
import {
  account,
  accountBalance,
  adjustment,
  category,
  distribution,
  distributionItem,
  expense,
  income,
  month,
  person,
  ruleSet,
} from "../db/schema";
import { HttpError, notFound } from "../errors";
import { type YearMonth, monthIndex, nextMonth, previousMonth } from "./calendar";
import { type RuleSetRow, ruleSetForMonth } from "./rules";

type MonthRow = typeof month.$inferSelect;
type ExpenseRow = typeof expense.$inferSelect;
type AccountRow = typeof account.$inferSelect;
type DbOrTx = Pick<Db, "select" | "insert" | "update" | "delete">;

// ---------------------------------------------------------------- lookups

export function findMonth(db: DbOrTx, ym: YearMonth): MonthRow | undefined {
  return db
    .select()
    .from(month)
    .where(and(eq(month.year, ym.year), eq(month.month, ym.month)))
    .get();
}

export function getMonth(db: DbOrTx, monthId: number): MonthRow {
  const row = db.select().from(month).where(eq(month.id, monthId)).get();
  if (!row) throw notFound("Mês");
  return row;
}

function assertOpen(row: MonthRow): void {
  if (row.status === "closed") {
    throw new HttpError(409, "Este mês está fechado. Reabra o mês para alterar.");
  }
}

/** Months before the given one, newest first. */
function monthsBefore(db: DbOrTx, ym: YearMonth, limit: number): MonthRow[] {
  return db
    .select()
    .from(month)
    .orderBy(desc(month.year), desc(month.month))
    .all()
    .filter((m) => monthIndex(m) < monthIndex(ym))
    .slice(0, limit);
}

function hasDistributions(db: DbOrTx, monthId: number): boolean {
  return db.select().from(distribution).where(eq(distribution.monthId, monthId)).all().length > 0;
}

// ----------------------------------------------------------------- roles

export type RoleAccounts = Record<AccountRole, AccountRow>;

/** Active goal accounts ("caixinhas") in priority order (1 = funded first). */
export function activeGoals(db: DbOrTx): AccountRow[] {
  return db
    .select()
    .from(account)
    .where(and(eq(account.type, "goal"), eq(account.active, true)))
    .orderBy(asc(account.priority), asc(account.id))
    .all();
}

/**
 * Maps the core roles to real accounts (decision of 20/12/2026): shares 1
 * and 2 are the active personal accounts of the two active people (in the
 * order the people were registered); joint, reserve and long term are the
 * only active account of each type. Returns a message explaining what to fix
 * when an account is missing or ambiguous: nothing is left out silently.
 */
export function roleAccounts(db: DbOrTx): { accounts?: RoleAccounts; error?: string } {
  const active = db.select().from(account).where(eq(account.active, true)).orderBy(asc(account.id)).all();
  const people = db.select().from(person).where(eq(person.active, true)).orderBy(asc(person.id)).all();
  const problems: string[] = [];

  if (people.length !== 2) {
    problems.push(`a divisão é entre 2 pessoas ativas (hoje há ${people.length})`);
  }
  const personal = people.slice(0, 2).map((p) => {
    const own = active.filter((a) => a.type === "personal" && a.personId === p.id);
    if (own.length === 0) problems.push(`${p.name} não tem conta pessoal ativa`);
    if (own.length > 1) problems.push(`${p.name} tem ${own.length} contas pessoais ativas (inative as que não usa)`);
    return own[0];
  });
  const orphan = active.filter((a) => a.type === "personal" && !people.some((p) => p.id === a.personId));
  if (orphan.length > 0) {
    problems.push(`conta pessoal sem pessoa ativa: ${orphan.map((a) => a.name).join(", ")} (escolha a pessoa ou inative)`);
  }

  const single = (type: AccountRow["type"], label: string) => {
    const list = active.filter((a) => a.type === type);
    if (list.length === 0) problems.push(`falta uma conta ${label} ativa`);
    if (list.length > 1) problems.push(`há ${list.length} contas ${label} ativas (${list.map((a) => a.name).join(", ")}): deixe só uma`);
    return list[0];
  };
  const joint = single("joint", "conjunta");
  const reserve = single("emergency_reserve", "de reserva de emergência");
  const longTerm = single("long_term", "de longo prazo");

  const [personal1, personal2] = personal;
  if (problems.length > 0 || !personal1 || !personal2 || !joint || !reserve || !longTerm) {
    return {
      error: `Não dá para calcular a distribuição: ${problems.join("; ")}. Ajuste em Cadastros.`,
    };
  }
  return {
    accounts: {
      personal_1: personal1,
      personal_2: personal2,
      joint,
      emergency_reserve: reserve,
      long_term: longTerm,
    },
  };
}

// ------------------------------------------------------------ open month

/**
 * Opens a month: creates the incomes and fixed expenses from the defaults
 * (estimates by the 3-month average where configured) and the adjustments
 * coming from the previous month's bills.
 */
export function openMonth(db: Db, ym: YearMonth): MonthRow {
  if (findMonth(db, ym)) throw new HttpError(409, "Este mês já foi aberto.");
  const rules = ruleSetForMonth(db, ym);

  return db.transaction((tx) => {
    const created = tx
      .insert(month)
      .values({ year: ym.year, month: ym.month, status: "open", ruleSetId: rules.id })
      .returning()
      .get();

    const categories = tx
      .select()
      .from(category)
      .where(eq(category.active, true))
      .orderBy(asc(category.sortOrder), asc(category.id))
      .all();

    for (const c of categories.filter((c) => c.group === "income")) {
      if (c.personId === null) continue; // an income must belong to someone
      tx.insert(income)
        .values({
          monthId: created.id,
          categoryId: c.id,
          personId: c.personId,
          amount: c.defaultAmount,
          type: "salary",
        })
        .run();
    }

    const previous = monthsBefore(tx, ym, 3).reverse(); // oldest → newest
    for (const c of categories.filter((c) => c.group === "fixed_expense")) {
      let estimate = c.defaultAmount;
      if (c.estimationMode === "three_month_average" && previous.length > 0) {
        const history = tx
          .select()
          .from(expense)
          .where(
            and(
              eq(expense.categoryId, c.id),
              inArray(
                expense.monthId,
                previous.map((m) => m.id),
              ),
            ),
          )
          .all()
          .sort(
            (a, b) =>
              previous.findIndex((m) => m.id === a.monthId) - previous.findIndex((m) => m.id === b.monthId),
          );
        estimate = suggestEstimate(history, c.defaultAmount);
      }
      tx.insert(expense).values({ monthId: created.id, categoryId: c.id, estimatedAmount: estimate }).run();
    }

    // Bills of the previous month whose actual amount differs from the estimate.
    const prev = findMonth(tx, previousMonth(ym));
    if (prev) {
      for (const e of tx.select().from(expense).where(eq(expense.monthId, prev.id)).all()) {
        syncAdjustment(tx, e);
      }
    }
    return created;
  });
}

// ------------------------------------------------------------ adjustments

/**
 * Rule 6: keeps the adjustment of a bill in the next month in step with
 * (actual − estimated). Removes it when the difference is zero. Does nothing
 * while the next month has not been opened (opening it creates it).
 */
function syncAdjustment(db: DbOrTx, e: ExpenseRow): void {
  const source = getMonth(db, e.monthId);
  const target = findMonth(db, nextMonth(source));
  const existing = db.select().from(adjustment).where(eq(adjustment.sourceExpenseId, e.id)).get();
  const amount = expenseAdjustment(e);

  if (!target || amount === 0) {
    if (existing) db.delete(adjustment).where(eq(adjustment.id, existing.id)).run();
    return;
  }
  if (existing) {
    db.update(adjustment).set({ amount, targetMonthId: target.id }).where(eq(adjustment.id, existing.id)).run();
  } else {
    db.insert(adjustment).values({ targetMonthId: target.id, sourceExpenseId: e.id, amount }).run();
  }
}

// --------------------------------------------------------------- incomes

export interface IncomeData {
  personId: number;
  categoryId?: number | null;
  description?: string | null;
  amount: number;
  type: "salary" | "extra";
  receivedOn?: string | null;
}

export function addIncome(db: Db, monthId: number, data: IncomeData) {
  assertOpen(getMonth(db, monthId));
  return db.insert(income).values({ ...data, monthId }).returning().get();
}

export function updateIncome(db: Db, incomeId: number, data: Partial<IncomeData>) {
  const row = db.select().from(income).where(eq(income.id, incomeId)).get();
  if (!row) throw notFound("Renda");
  assertOpen(getMonth(db, row.monthId));
  return db.update(income).set(data).where(eq(income.id, incomeId)).returning().get();
}

export function deleteIncome(db: Db, incomeId: number): void {
  const row = db.select().from(income).where(eq(income.id, incomeId)).get();
  if (!row) throw notFound("Renda");
  assertOpen(getMonth(db, row.monthId));
  db.delete(income).where(eq(income.id, incomeId)).run();
}

// -------------------------------------------------------------- expenses

export interface ExpenseData {
  categoryId?: number | null;
  description?: string | null;
  estimatedAmount: number;
  actualAmount?: number | null;
  paid?: boolean;
}

export function addExpense(db: Db, monthId: number, data: ExpenseData) {
  assertOpen(getMonth(db, monthId));
  return db.transaction((tx) => {
    const created = tx.insert(expense).values({ ...data, monthId }).returning().get();
    syncAdjustment(tx, created);
    return created;
  });
}

/**
 * Updates a bill. When the actual amount is entered before any distribution
 * of the month, the estimate follows it (nothing to carry over). Otherwise the
 * difference becomes an adjustment of the next month.
 */
export function updateExpense(db: Db, expenseId: number, data: Partial<ExpenseData>) {
  const row = db.select().from(expense).where(eq(expense.id, expenseId)).get();
  if (!row) throw notFound("Conta");
  assertOpen(getMonth(db, row.monthId));

  return db.transaction((tx) => {
    const patch = { ...data };
    const settingActual = data.actualAmount !== undefined && data.actualAmount !== null;
    if (settingActual && data.estimatedAmount === undefined && !hasDistributions(tx, row.monthId)) {
      patch.estimatedAmount = data.actualAmount as number;
    }
    const updated = tx.update(expense).set(patch).where(eq(expense.id, expenseId)).returning().get();
    syncAdjustment(tx, updated);
    return updated;
  });
}

export function deleteExpense(db: Db, expenseId: number): void {
  const row = db.select().from(expense).where(eq(expense.id, expenseId)).get();
  if (!row) throw notFound("Conta");
  assertOpen(getMonth(db, row.monthId));
  db.transaction((tx) => {
    tx.delete(adjustment).where(eq(adjustment.sourceExpenseId, expenseId)).run();
    tx.delete(expense).where(eq(expense.id, expenseId)).run();
  });
}

// ----------------------------------------------------------- calculation

export interface BalanceInfo {
  accountId: number | null;
  /** Latest balance entered, or null if none was entered yet. */
  lastBalance: number | null;
  lastBalanceDate: string | null;
  /** Balance used by the calculation (without this month's transfers). */
  balanceForCalculation: number;
  /**
   * Transfers to the reserve in other months on or after the last balance
   * date: the balance is probably outdated and should be entered again.
   */
  transfersSinceBalance: number;
}

export type ReserveInfo = BalanceInfo;

export interface GoalInfo extends BalanceInfo {
  accountId: number;
  name: string;
  targetAmount: number;
  targetDate: string;
  priority: number;
  /** What the goal needs this month (decision of 19/12/2026, item 3). */
  monthlyNeed: number;
}

export interface MonthCalculation {
  rules: RuleSetRow;
  result: MonthDistribution;
  /** What still has to be transferred (rule 7). */
  pending: DistributionLine[];
  /** What was already transferred this month. */
  distributed: DistributionLine[];
  accounts?: RoleAccounts;
  setupError?: string;
  reserve: ReserveInfo;
  /** Goals considered this month, in priority order. */
  goals: GoalInfo[];
}

type DistributedItem = { item: typeof distributionItem.$inferSelect; date: string };

/**
 * Balance of an account for a month's calculation: the latest balance
 * entered, without this month's own transfers (so recalculating is stable).
 * A transfer dated before the balance date is assumed to be included in it;
 * one on the same day is not (the usual flow is: enter balance, then transfer).
 */
function balanceInfo(db: DbOrTx, accountId: number, row: MonthRow, items: DistributedItem[]): BalanceInfo {
  const lastBalance = db
    .select()
    .from(accountBalance)
    .where(eq(accountBalance.accountId, accountId))
    .orderBy(desc(accountBalance.date), desc(accountBalance.id))
    .get();
  if (!lastBalance) {
    return { accountId, lastBalance: null, lastBalanceDate: null, balanceForCalculation: 0, transfersSinceBalance: 0 };
  }
  const balanceForCalculation =
    lastBalance.balance -
    sum(
      items
        .filter(({ item, date }) => item.accountId === accountId && date < lastBalance.date)
        .map(({ item }) => item.amount),
    );
  const transfersSinceBalance = sum(
    db
      .select({ amount: distributionItem.amount, date: distribution.date })
      .from(distributionItem)
      .innerJoin(distribution, eq(distributionItem.distributionId, distribution.id))
      .where(and(eq(distributionItem.accountId, accountId), ne(distribution.monthId, row.id)))
      .all()
      .filter((t) => t.date >= lastBalance.date)
      .map((t) => t.amount),
  );
  return {
    accountId,
    lastBalance: lastBalance.balance,
    lastBalanceDate: lastBalance.date,
    balanceForCalculation,
    transfersSinceBalance,
  };
}

/**
 * Fixed expenses a month counted (estimated amounts, like the surplus), so a
 * bill arriving later does not move money already distributed.
 */
function fixedExpenseTotal(db: DbOrTx, monthId: number): number {
  return sum(db.select().from(expense).where(eq(expense.monthId, monthId)).all().map((e) => e.estimatedAmount));
}

/** Runs the core rules for a month with the data stored so far. */
export function calculateMonth(db: DbOrTx, row: MonthRow): MonthCalculation {
  const rules = db.select().from(ruleSet).where(eq(ruleSet.id, row.ruleSetId)).get();
  if (!rules) throw notFound("Regra");
  const { accounts, error } = roleAccounts(db);

  const incomes = db.select().from(income).where(eq(income.monthId, row.id)).all();
  const expenses = db.select().from(expense).where(eq(expense.monthId, row.id)).all();
  const adjustments = db.select().from(adjustment).where(eq(adjustment.targetMonthId, row.id)).all();

  const items: DistributedItem[] = db
    .select({ item: distributionItem, date: distribution.date })
    .from(distributionItem)
    .innerJoin(distribution, eq(distributionItem.distributionId, distribution.id))
    .where(eq(distribution.monthId, row.id))
    .all();

  // Goals of the month. Open months use the active goals in priority order.
  // A closed month keeps what it did: only the goals that received transfers
  // in it, each needing exactly what it received (goals created later do not
  // change past months).
  const goalAccounts = db.select().from(account).where(eq(account.type, "goal")).all();
  const goalRows =
    row.status === "open"
      ? activeGoals(db)
      : goalAccounts
          .filter((g) => items.some(({ item }) => item.accountId === g.id))
          .sort((a, b) => a.priority - b.priority || a.id - b.id);
  const goals: GoalInfo[] = goalRows.map((g) => {
    const info = balanceInfo(db, g.id, row, items);
    const input = goalInput(g, info.balanceForCalculation);
    return {
      ...info,
      accountId: g.id,
      name: g.name,
      targetAmount: g.targetAmount ?? 0,
      targetDate: g.targetDate ?? "",
      priority: g.priority,
      monthlyNeed: goalMonthlyNeed(input, row),
    };
  });
  const goalInputs: GoalInput[] =
    row.status === "open"
      ? goalRows.map((g, i) => goalInput(g, goals[i]!.balanceForCalculation))
      : goalRows.map((g) => ({
          id: g.id,
          targetAmount: sum(items.filter(({ item }) => item.accountId === g.id).map(({ item }) => item.amount)),
          targetDate: "0000-01-01",
          balance: 0,
        }));

  // Lines already transferred this month, mapped back to roles and goals.
  const keyByAccountId = new Map<number, AccountKey>(
    accounts ? (Object.entries(accounts) as [AccountRole, AccountRow][]).map(([role, a]) => [a.id, role]) : [],
  );
  for (const g of goalAccounts) keyByAccountId.set(g.id, goalKey(g.id));
  const distributed: DistributionLine[] = [];
  for (const { item } of items) {
    const key = keyByAccountId.get(item.accountId);
    if (key) distributed.push({ account: key, source: item.source, amount: item.amount });
  }

  const reserveAccount = accounts?.emergency_reserve;
  const reserve: ReserveInfo = reserveAccount
    ? balanceInfo(db, reserveAccount.id, row, items)
    : { accountId: null, lastBalance: null, lastBalanceDate: null, balanceForCalculation: 0, transfersSinceBalance: 0 };

  const recentFixedExpenseTotals = [
    ...monthsBefore(db, row, 2)
      .reverse()
      .map((m) => fixedExpenseTotal(db, m.id)),
    fixedExpenseTotal(db, row.id),
  ];

  const result = calculateMonthDistribution({
    rules,
    incomes: incomes.map((i) => ({ amount: i.amount, type: i.type, received: i.receivedOn !== null })),
    expenses,
    adjustments: adjustments.map((a) => a.amount),
    reserveBalance: reserve.balanceForCalculation,
    recentFixedExpenseTotals,
    goals: goalInputs,
    period: row,
  });

  return {
    rules,
    result,
    pending: distributionDelta(result.lines, distributed),
    distributed,
    accounts,
    setupError: error,
    reserve,
    goals,
  };
}

function goalInput(g: AccountRow, balance: number): GoalInput {
  return { id: g.id, targetAmount: g.targetAmount ?? 0, targetDate: g.targetDate ?? "0000-01-01", balance };
}

/** Real account of a distribution line (null when the accounts are incomplete). */
function accountOfLine(calc: MonthCalculation, key: AccountKey): { id: number; name: string } | null {
  const goalId = goalIdOf(key);
  if (goalId !== null) {
    const goal = calc.goals.find((g) => g.accountId === goalId);
    return { id: goalId, name: goal?.name ?? "Caixinha" };
  }
  const a = calc.accounts?.[key as AccountRole];
  return a ? { id: a.id, name: a.name } : null;
}

// -------------------------------------------------------------- month view

/** Everything the month screen needs. */
export function getMonthView(db: Db, monthId: number) {
  const row = getMonth(db, monthId);
  const calc = calculateMonth(db, row);

  const people = db.select().from(person).all();
  const categories = db.select().from(category).all();
  const accounts = db.select().from(account).all();
  const nameOf = <T extends { id: number; name: string }>(list: T[], id: number | null) =>
    id === null ? null : (list.find((x) => x.id === id)?.name ?? null);
  const categoryOf = (id: number | null) => (id === null ? undefined : categories.find((c) => c.id === id));

  const incomes = db
    .select()
    .from(income)
    .where(eq(income.monthId, monthId))
    .orderBy(asc(income.id))
    .all()
    .map((i) => ({ ...i, personName: nameOf(people, i.personId), categoryName: nameOf(categories, i.categoryId) }));

  const expenses = db
    .select()
    .from(expense)
    .where(eq(expense.monthId, monthId))
    .all()
    .map((e) => {
      const c = categoryOf(e.categoryId);
      return {
        ...e,
        categoryName: c?.name ?? null,
        estimationMode: c?.estimationMode ?? "fixed",
        sortOrder: c?.sortOrder ?? 999,
        adjustment: expenseAdjustment(e),
      };
    })
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

  const adjustments = db
    .select({ a: adjustment, e: expense, m: month })
    .from(adjustment)
    .innerJoin(expense, eq(adjustment.sourceExpenseId, expense.id))
    .innerJoin(month, eq(expense.monthId, month.id))
    .where(eq(adjustment.targetMonthId, monthId))
    .all()
    .map(({ a, e, m }) => ({
      id: a.id,
      amount: a.amount,
      description: e.description ?? nameOf(categories, e.categoryId) ?? "Conta",
      sourceYear: m.year,
      sourceMonth: m.month,
      estimatedAmount: e.estimatedAmount,
      actualAmount: e.actualAmount,
    }));

  const distributions = db
    .select()
    .from(distribution)
    .where(eq(distribution.monthId, monthId))
    .orderBy(asc(distribution.date), asc(distribution.id))
    .all()
    .map((d) => ({
      ...d,
      items: db
        .select()
        .from(distributionItem)
        .where(eq(distributionItem.distributionId, d.id))
        .all()
        .map((it) => ({ ...it, accountName: nameOf(accounts, it.accountId) })),
    }));

  const withAccount = (lines: DistributionLine[]) =>
    lines.map((l) => {
      const a = accountOfLine(calc, l.account);
      return { ...l, accountId: a?.id ?? null, accountName: a?.name ?? l.account };
    });

  return {
    month: row,
    rules: calc.rules,
    incomes,
    expenses,
    adjustments,
    distributions,
    calculation: calc.result,
    pending: withAccount(calc.pending),
    setupError: calc.setupError ?? null,
    /** Account name for each role (null when the accounts are incomplete). */
    roleNames: calc.accounts
      ? (Object.fromEntries(Object.entries(calc.accounts).map(([role, a]) => [role, a.name])) as Record<
          AccountRole,
          string
        >)
      : null,
    reserve: calc.reserve,
    goals: calc.goals,
    people: people.filter((p) => p.active),
  };
}

// ---------------------------------------------------------- distribution

/** Rule 7: records a distribution step with what is still pending. */
export function confirmDistribution(db: Db, monthId: number, data: { date: string; note?: string | null }) {
  const row = getMonth(db, monthId);
  assertOpen(row);
  return db.transaction((tx) => {
    const calc = calculateMonth(tx, row);
    if (!calc.accounts) throw new HttpError(400, calc.setupError ?? "Contas incompletas.");
    if (calc.pending.length === 0) throw new HttpError(400, "Não há nada a transferir neste momento.");
    const created = tx
      .insert(distribution)
      .values({ monthId, date: data.date, note: data.note ?? null })
      .returning()
      .get();
    tx.insert(distributionItem)
      .values(
        calc.pending.map((l) => ({
          distributionId: created.id,
          accountId: accountOfLine(calc, l.account)!.id,
          amount: l.amount,
          source: l.source,
        })),
      )
      .run();
    return created;
  });
}

/** Removes a distribution step (e.g. confirmed by mistake). */
export function deleteDistribution(db: Db, distributionId: number): void {
  const row = db.select().from(distribution).where(eq(distribution.id, distributionId)).get();
  if (!row) throw notFound("Distribuição");
  assertOpen(getMonth(db, row.monthId));
  db.transaction((tx) => {
    tx.delete(distributionItem).where(eq(distributionItem.distributionId, distributionId)).run();
    tx.delete(distribution).where(eq(distribution.id, distributionId)).run();
  });
}

/**
 * Deletes an open month with everything in it (e.g. test data). Refused when
 * the next month already carries adjustments from this month's bills.
 */
export function deleteMonth(db: Db, monthId: number): void {
  const row = getMonth(db, monthId);
  if (row.status !== "open") throw new HttpError(409, "Só é possível excluir um mês aberto. Reabra o mês antes.");
  const expenses = db.select().from(expense).where(eq(expense.monthId, monthId)).all();
  const outgoing = db
    .select()
    .from(adjustment)
    .all()
    .filter((a) => expenses.some((e) => e.id === a.sourceExpenseId));
  if (outgoing.length > 0) {
    throw new HttpError(
      409,
      "O mês seguinte já tem ajustes vindos das contas deste mês. Exclua o mês seguinte antes.",
    );
  }
  db.transaction((tx) => {
    tx.delete(adjustment).where(eq(adjustment.targetMonthId, monthId)).run();
    for (const d of tx.select().from(distribution).where(eq(distribution.monthId, monthId)).all()) {
      tx.delete(distributionItem).where(eq(distributionItem.distributionId, d.id)).run();
    }
    tx.delete(distribution).where(eq(distribution.monthId, monthId)).run();
    tx.delete(expense).where(eq(expense.monthId, monthId)).run();
    tx.delete(income).where(eq(income.monthId, monthId)).run();
    tx.delete(month).where(eq(month.id, monthId)).run();
  });
}

export function setMonthStatus(db: Db, monthId: number, status: "open" | "closed") {
  getMonth(db, monthId);
  return db.update(month).set({ status }).where(eq(month.id, monthId)).returning().get();
}
