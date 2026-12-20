import { goalMonthlyNeed, sum } from "@finance-duo/core";
import { and, asc, count, desc, eq, gte, max, ne } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { Hono } from "hono";
import { z } from "zod";
import type { Db } from "../db/client";
import {
  ACCOUNT_TYPES,
  CATEGORY_GROUPS,
  ESTIMATION_MODES,
  account,
  accountBalance,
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
import { todayIso } from "../services/calendar";
import { isoDate, paramId, parseBody, positiveCents, cents } from "./validation";

const personSchema = z.object({ name: z.string().trim().min(1), active: z.boolean().optional() });

const accountSchema = z.object({
  name: z.string().trim().min(1),
  type: z.enum(ACCOUNT_TYPES),
  personId: z.number().int().nullable().optional(),
  active: z.boolean().optional(),
  /** Goals only (required for them). */
  targetAmount: z.number().int().min(1, "Informe o valor da meta.").nullable().optional(),
  targetDate: isoDate.nullable().optional(),
});

type AccountData = Partial<z.infer<typeof accountSchema>>;
type AccountRow = typeof account.$inferSelect;

/** Types with exactly one active account; the label is used in messages. */
const SINGLE_ACCOUNT_TYPES: Partial<Record<AccountRow["type"], string>> = {
  joint: "conjunta",
  emergency_reserve: "de reserva de emergência",
  long_term: "de longo prazo",
};

/**
 * Rules that keep the distribution unambiguous (decision of 20/12/2026):
 * - a goal needs a target amount and date;
 * - a personal account belongs to a person, and each person has at most one active personal account;
 * - joint, emergency reserve and long term have at most one active account each;
 * - the long-term account receives what is left after the goals, so it cannot go away.
 */
function checkAccountChange(db: Db, current: AccountRow | undefined, data: AccountData): void {
  const next = { active: true, ...current, ...data };
  const others = (where: ReturnType<typeof and>) =>
    db
      .select()
      .from(account)
      .where(current ? and(where, ne(account.id, current.id)) : where)
      .all();

  if (next.type === "goal" && (!next.targetAmount || !next.targetDate)) {
    throw new HttpError(400, "Uma caixinha precisa de valor da meta e data limite.");
  }

  if (next.type === "personal") {
    if (next.personId === null || next.personId === undefined) {
      throw new HttpError(400, "Escolha a pessoa dona da conta pessoal.");
    }
    if (!db.select().from(person).where(eq(person.id, next.personId)).get()) throw notFound("Pessoa");
    const [other] = next.active
      ? others(and(eq(account.type, "personal"), eq(account.active, true), eq(account.personId, next.personId)))
      : [];
    if (other) {
      throw new HttpError(
        409,
        `Esta pessoa já tem uma conta pessoal ativa (${other.name}). Cada pessoa tem uma só: para trocar, inative a antiga antes.`,
      );
    }
  }

  const type = next.type;
  const single = type ? SINGLE_ACCOUNT_TYPES[type] : undefined;
  if (type && single && next.active) {
    const [other] = others(and(eq(account.type, type), eq(account.active, true)));
    if (other) {
      const howToSwitch =
        type === "long_term"
          ? "Para mudar de banco, edite o nome dela em Caixinhas."
          : "Para trocar, inative a antiga e depois crie ou ative a nova.";
      throw new HttpError(409, `Já existe uma conta ${single} ativa (${other.name}). ${howToSwitch}`);
    }
  }

  const leavesLongTerm =
    current?.type === "long_term" && current.active && (next.type !== "long_term" || next.active === false);
  if (leavesLongTerm) {
    throw new HttpError(
      409,
      "O longo prazo recebe o que sobra depois das caixinhas e precisa existir. Para mudar de banco, edite o nome dele em Caixinhas.",
    );
  }
}

const categorySchema = z.object({
  name: z.string().trim().min(1),
  group: z.enum(CATEGORY_GROUPS),
  personId: z.number().int().nullable().optional(),
  defaultAmount: positiveCents,
  estimationMode: z.enum(ESTIMATION_MODES).optional(),
  sortOrder: z.number().int().optional(),
  active: z.boolean().optional(),
});

const ruleSetSchema = z.object({
  effectiveFrom: isoDate,
  investmentBase: positiveCents,
  surplusThreshold: positiveCents,
  investmentPctAboveThreshold: z.number().int().min(0).max(100),
  shareFloor: positiveCents,
  extraIncomeInvestmentPct: z.number().int().min(0).max(100),
  reserveTargetMonths: z.number().int().min(0).max(24),
});

const balanceSchema = z.object({ date: isoDate, balance: cents });

const orderSchema = z.object({ ids: z.array(z.number().int()).min(1) });

/**
 * Records used by month data cannot be removed (the history would lose them):
 * each check is a table/column pair and the message shown when it is in use.
 */
type Usage = [table: SQLiteTable, column: SQLiteColumn, message: string];

function removeIfUnused(db: Db, table: SQLiteTable & { id: SQLiteColumn }, id: number, what: string, usages: Usage[]) {
  if (!db.select({ id: table.id }).from(table).where(eq(table.id, id)).get()) throw notFound(what);
  for (const [usedIn, column, message] of usages) {
    const [row] = db.select({ n: count() }).from(usedIn).where(eq(column, id)).all();
    if ((row?.n ?? 0) > 0) throw new HttpError(409, message);
  }
  db.delete(table).where(eq(table.id, id)).run();
}

const USE_INACTIVATE = "Use Inativar para tirá-la dos próximos meses.";

export function settingsRoutes(db: Db) {
  const app = new Hono();

  // People
  app.get("/people", (c) => c.json(db.select().from(person).orderBy(asc(person.id)).all()));
  app.post("/people", async (c) => {
    const data = await parseBody(c, personSchema);
    return c.json(db.insert(person).values(data).returning().get(), 201);
  });
  app.patch("/people/:id", async (c) => {
    const data = await parseBody(c, personSchema.partial());
    const row = db.update(person).set(data).where(eq(person.id, paramId(c))).returning().get();
    if (!row) throw notFound("Pessoa");
    return c.json(row);
  });
  app.delete("/people/:id", (c) => {
    removeIfUnused(db, person, paramId(c), "Pessoa", [
      [income, income.personId, `Esta pessoa tem rendas em meses já abertos. ${USE_INACTIVATE}`],
      [account, account.personId, "Esta pessoa está ligada a uma conta. Troque a pessoa da conta ou remova a conta antes."],
      [category, category.personId, "Esta pessoa está ligada a uma renda padrão. Troque a pessoa da renda ou remova a renda antes."],
    ]);
    return c.body(null, 204);
  });

  // Accounts and their real balances
  app.get("/accounts", (c) => {
    const accounts = db.select().from(account).orderBy(asc(account.id)).all();
    const balances = db.select().from(accountBalance).orderBy(desc(accountBalance.date), desc(accountBalance.id)).all();
    return c.json(
      accounts.map((a) => {
        const last = balances.find((b) => b.accountId === a.id);
        return { ...a, lastBalance: last?.balance ?? null, lastBalanceDate: last?.date ?? null };
      }),
    );
  });
  app.post("/accounts", async (c) => {
    const data = await parseBody(c, accountSchema);
    checkAccountChange(db, undefined, data);
    // A new goal goes to the end of the priority list (still before long term).
    const [last] = db.select({ p: max(account.priority) }).from(account).where(eq(account.type, "goal")).all();
    const priority = data.type === "goal" ? (last?.p ?? 0) + 1 : 0;
    return c.json(db.insert(account).values({ ...data, priority }).returning().get(), 201);
  });
  app.patch("/accounts/:id", async (c) => {
    const data = await parseBody(c, accountSchema.partial());
    const current = db.select().from(account).where(eq(account.id, paramId(c))).get();
    if (!current) throw notFound("Conta");
    checkAccountChange(db, current, data);
    return c.json(db.update(account).set(data).where(eq(account.id, current.id)).returning().get());
  });
  app.delete("/accounts/:id", (c) => {
    const current = db.select().from(account).where(eq(account.id, paramId(c))).get();
    if (current) checkAccountChange(db, current, { active: false });
    removeIfUnused(db, account, paramId(c), "Conta", [
      [distributionItem, distributionItem.accountId, `Esta conta já recebeu transferências em meses abertos. ${USE_INACTIVATE}`],
      [accountBalance, accountBalance.accountId, "Esta conta tem saldos informados. Remova os saldos antes ou use Inativar."],
    ]);
    return c.body(null, 204);
  });
  /**
   * Goals ("caixinhas") in priority order with their balance and what they
   * need this month, plus the long-term account that receives the rest.
   */
  app.get("/goals", (c) => {
    const today = todayIso();
    const [year, monthNumber] = today.split("-").map(Number) as [number, number];
    const goals = db
      .select()
      .from(account)
      .where(eq(account.type, "goal"))
      .orderBy(asc(account.priority), asc(account.id))
      .all();
    const longTerm = db
      .select()
      .from(account)
      .where(and(eq(account.type, "long_term"), eq(account.active, true)))
      .orderBy(asc(account.id))
      .get();
    const withBalance = (a: AccountRow) => {
      const last = db
        .select()
        .from(accountBalance)
        .where(eq(accountBalance.accountId, a.id))
        .orderBy(desc(accountBalance.date), desc(accountBalance.id))
        .get();
      const transfersSinceBalance = last
        ? sum(
            db
              .select({ amount: distributionItem.amount, date: distribution.date })
              .from(distributionItem)
              .innerJoin(distribution, eq(distributionItem.distributionId, distribution.id))
              .where(eq(distributionItem.accountId, a.id))
              .all()
              .filter((t) => t.date >= last.date)
              .map((t) => t.amount),
          )
        : 0;
      return {
        ...a,
        lastBalance: last?.balance ?? null,
        lastBalanceDate: last?.date ?? null,
        transfersSinceBalance,
      };
    };
    return c.json({
      goals: goals.map((g) => {
        const info = withBalance(g);
        return {
          ...info,
          monthlyNeed: goalMonthlyNeed(
            {
              id: g.id,
              targetAmount: g.targetAmount ?? 0,
              targetDate: g.targetDate ?? today,
              balance: info.lastBalance ?? 0,
            },
            { year, month: monthNumber },
          ),
        };
      }),
      longTerm: longTerm ? withBalance(longTerm) : null,
    });
  });
  /** Saves a new goal priority: ids listed first (funded first) to last. */
  app.put("/goals/order", async (c) => {
    const { ids } = await parseBody(c, orderSchema);
    db.transaction((tx) => {
      ids.forEach((goalId, index) => {
        tx.update(account)
          .set({ priority: index + 1 })
          .where(and(eq(account.id, goalId), eq(account.type, "goal")))
          .run();
      });
    });
    return c.body(null, 204);
  });
  app.get("/accounts/:id/balances", (c) =>
    c.json(
      db
        .select()
        .from(accountBalance)
        .where(eq(accountBalance.accountId, paramId(c)))
        .orderBy(desc(accountBalance.date), desc(accountBalance.id))
        .all(),
    ),
  );
  app.post("/accounts/:id/balances", async (c) => {
    const accountId = paramId(c);
    if (!db.select().from(account).where(eq(account.id, accountId)).get()) throw notFound("Conta");
    const data = await parseBody(c, balanceSchema);
    return c.json(db.insert(accountBalance).values({ ...data, accountId }).returning().get(), 201);
  });
  app.delete("/balances/:id", (c) => {
    db.delete(accountBalance).where(eq(accountBalance.id, paramId(c))).run();
    return c.body(null, 204);
  });

  // Categories (default incomes and fixed expenses)
  app.get("/categories", (c) =>
    c.json(db.select().from(category).orderBy(asc(category.group), asc(category.sortOrder), asc(category.id)).all()),
  );
  app.post("/categories", async (c) => {
    const data = await parseBody(c, categorySchema);
    return c.json(db.insert(category).values(data).returning().get(), 201);
  });
  /** Saves a new order: ids listed first to last. */
  app.put("/categories/order", async (c) => {
    const { ids } = await parseBody(c, orderSchema);
    db.transaction((tx) => {
      ids.forEach((categoryId, index) => {
        tx.update(category).set({ sortOrder: index + 1 }).where(eq(category.id, categoryId)).run();
      });
    });
    return c.body(null, 204);
  });
  app.patch("/categories/:id", async (c) => {
    const data = await parseBody(c, categorySchema.partial());
    const row = db.update(category).set(data).where(eq(category.id, paramId(c))).returning().get();
    if (!row) throw notFound("Categoria");
    return c.json(row);
  });
  app.delete("/categories/:id", (c) => {
    const message = `Já foi usada em meses abertos. ${USE_INACTIVATE}`;
    removeIfUnused(db, category, paramId(c), "Categoria", [
      [income, income.categoryId, message],
      [expense, expense.categoryId, message],
    ]);
    return c.body(null, 204);
  });

  // Rule set versions
  app.get("/rules", (c) =>
    c.json(db.select().from(ruleSet).orderBy(desc(ruleSet.effectiveFrom), desc(ruleSet.id)).all()),
  );
  /**
   * Creates a new version. Open months from the effective month on switch to
   * it; closed months keep the rules they were calculated with.
   */
  app.post("/rules", async (c) => {
    const data = await parseBody(c, ruleSetSchema);
    const created = db.transaction((tx) => {
      const row = tx.insert(ruleSet).values(data).returning().get();
      const [year, monthNumber] = data.effectiveFrom.split("-").map(Number) as [number, number];
      for (const m of tx.select().from(month).where(gte(month.year, year)).all()) {
        const after = m.year * 100 + m.month >= year * 100 + monthNumber;
        if (after && m.status === "open") {
          tx.update(month).set({ ruleSetId: row.id }).where(eq(month.id, m.id)).run();
        }
      }
      return row;
    });
    return c.json(created, 201);
  });

  return app;
}
