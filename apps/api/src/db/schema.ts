// Database schema. See docs/modelo-dados.md (section "Nomes no código").
// Money is always stored as integer cents. Totals, surplus and shares are
// computed, never stored; only what was actually transferred is stored
// (distribution_item).
import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/** "goal" = a savings box with a target amount and date ("caixinha"), funded by priority. */
export const ACCOUNT_TYPES = ["personal", "joint", "emergency_reserve", "goal", "long_term"] as const;
export const CATEGORY_GROUPS = ["income", "fixed_expense"] as const;
export const ESTIMATION_MODES = ["fixed", "three_month_average"] as const;
export const MONTH_STATUSES = ["open", "closed"] as const;
export const INCOME_TYPES = ["salary", "extra"] as const;
export const DISTRIBUTION_SOURCES = ["surplus", "extra"] as const;

/** Builds an SQL "IN (...)" list from a list of allowed text values. */
const inList = (values: readonly string[]) =>
  sql.raw(values.map((v) => `'${v}'`).join(", "));

export const person = sqliteTable("person", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const account = sqliteTable(
  "account",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    type: text("type", { enum: ACCOUNT_TYPES }).notNull(),
    personId: integer("person_id").references(() => person.id),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    /** Goals only: amount to reach, in cents. */
    targetAmount: integer("target_amount"),
    /** Goals only: ISO date by which the target should be reached. */
    targetDate: text("target_date"),
    /** Goals only: 1 = funded first. */
    priority: integer("priority").notNull().default(0),
  },
  (t) => [check("account_type_check", sql`${t.type} IN (${inList(ACCOUNT_TYPES)})`)],
);

export const category = sqliteTable(
  "category",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    group: text("group", { enum: CATEGORY_GROUPS }).notNull(),
    /** Only for income categories: whose income this is. */
    personId: integer("person_id").references(() => person.id),
    defaultAmount: integer("default_amount").notNull().default(0),
    estimationMode: text("estimation_mode", { enum: ESTIMATION_MODES }).notNull().default("fixed"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [
    check("category_group_check", sql`${t.group} IN (${inList(CATEGORY_GROUPS)})`),
    check("category_estimation_mode_check", sql`${t.estimationMode} IN (${inList(ESTIMATION_MODES)})`),
  ],
);

/**
 * Versioned rule parameters. Changing a value inserts a new row; old months
 * keep the rule set they were calculated with.
 * Current values: 200000, 800000, 50, 150000, 50, 3.
 */
export const ruleSet = sqliteTable("rule_set", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** ISO date (YYYY-MM-DD) from which this rule set applies. */
  effectiveFrom: text("effective_from").notNull(),
  investmentBase: integer("investment_base").notNull(),
  surplusThreshold: integer("surplus_threshold").notNull(),
  investmentPctAboveThreshold: integer("investment_pct_above_threshold").notNull(),
  shareFloor: integer("share_floor").notNull(),
  extraIncomeInvestmentPct: integer("extra_income_investment_pct").notNull(),
  reserveTargetMonths: integer("reserve_target_months").notNull(),
});

export const month = sqliteTable(
  "month",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    year: integer("year").notNull(),
    month: integer("month").notNull(),
    status: text("status", { enum: MONTH_STATUSES }).notNull().default("open"),
    ruleSetId: integer("rule_set_id")
      .notNull()
      .references(() => ruleSet.id),
  },
  (t) => [
    uniqueIndex("month_year_month_unique").on(t.year, t.month),
    check("month_month_check", sql`${t.month} BETWEEN 1 AND 12`),
    check("month_status_check", sql`${t.status} IN (${inList(MONTH_STATUSES)})`),
  ],
);

export const income = sqliteTable(
  "income",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    monthId: integer("month_id")
      .notNull()
      .references(() => month.id),
    categoryId: integer("category_id").references(() => category.id),
    personId: integer("person_id")
      .notNull()
      .references(() => person.id),
    description: text("description"),
    amount: integer("amount").notNull(),
    /** ISO date. Null = not received yet, excluded from the calculation. */
    receivedOn: text("received_on"),
    type: text("type", { enum: INCOME_TYPES }).notNull().default("salary"),
  },
  (t) => [check("income_type_check", sql`${t.type} IN (${inList(INCOME_TYPES)})`)],
);

export const expense = sqliteTable("expense", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  monthId: integer("month_id")
    .notNull()
    .references(() => month.id),
  categoryId: integer("category_id").references(() => category.id),
  description: text("description"),
  estimatedAmount: integer("estimated_amount").notNull(),
  /** Null = still an estimate (e.g. electricity before the bill closes). */
  actualAmount: integer("actual_amount"),
  paid: integer("paid", { mode: "boolean" }).notNull().default(false),
});

/**
 * Created when an expense's actual amount arrives after the distribution.
 * Positive = the bill was higher than estimated (reduces next month's surplus).
 */
export const adjustment = sqliteTable("adjustment", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  targetMonthId: integer("target_month_id")
    .notNull()
    .references(() => month.id),
  sourceExpenseId: integer("source_expense_id")
    .notNull()
    .references(() => expense.id),
  amount: integer("amount").notNull(),
});

/** One row per distribution step (payday, the day the other income arrived...). */
export const distribution = sqliteTable("distribution", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  monthId: integer("month_id")
    .notNull()
    .references(() => month.id),
  /** ISO date. */
  date: text("date").notNull(),
  note: text("note"),
});

/** What was transferred to each account in a distribution step. */
export const distributionItem = sqliteTable(
  "distribution_item",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    distributionId: integer("distribution_id")
      .notNull()
      .references(() => distribution.id),
    accountId: integer("account_id")
      .notNull()
      .references(() => account.id),
    amount: integer("amount").notNull(),
    source: text("source", { enum: DISTRIBUTION_SOURCES }).notNull(),
  },
  (t) => [check("distribution_item_source_check", sql`${t.source} IN (${inList(DISTRIBUTION_SOURCES)})`)],
);

/** Real balance entered by the user (includes yield). Source of truth for goals. */
export const accountBalance = sqliteTable("account_balance", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accountId: integer("account_id")
    .notNull()
    .references(() => account.id),
  /** ISO date. */
  date: text("date").notNull(),
  balance: integer("balance").notNull(),
});
