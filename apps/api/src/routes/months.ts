import { desc } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { Db } from "../db/client";
import { month } from "../db/schema";
import { todayIso } from "../services/calendar";
import { getHistory } from "../services/history";
import {
  addExpense,
  addIncome,
  confirmDistribution,
  deleteDistribution,
  deleteExpense,
  deleteIncome,
  deleteMonth,
  findMonth,
  getMonthView,
  openMonth,
  setMonthStatus,
  updateExpense,
  updateIncome,
} from "../services/months";
import { cents, isoDate, paramId, parseBody, positiveCents } from "./validation";

const yearMonthSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  month: z.number().int().min(1).max(12),
});

const incomeSchema = z.object({
  personId: z.number().int(),
  categoryId: z.number().int().nullable().optional(),
  description: z.string().trim().nullable().optional(),
  amount: positiveCents,
  type: z.enum(["salary", "extra"]),
  receivedOn: isoDate.nullable().optional(),
});

const expenseSchema = z.object({
  categoryId: z.number().int().nullable().optional(),
  description: z.string().trim().nullable().optional(),
  estimatedAmount: cents,
  actualAmount: cents.nullable().optional(),
  paid: z.boolean().optional(),
});

export function monthRoutes(db: Db) {
  const app = new Hono();

  app.get("/months", (c) => c.json(db.select().from(month).orderBy(desc(month.year), desc(month.month)).all()));

  /** Today's month and whether it was opened already. */
  app.get("/months/current", (c) => {
    const [year, monthNumber] = todayIso().split("-").map(Number) as [number, number];
    const ym = { year, month: monthNumber };
    return c.json({ ...ym, id: findMonth(db, ym)?.id ?? null });
  });

  app.post("/months", async (c) => {
    const data = await parseBody(c, yearMonthSchema);
    return c.json(openMonth(db, data), 201);
  });
  app.get("/months/:id", (c) => c.json(getMonthView(db, paramId(c))));
  app.patch("/months/:id", async (c) => {
    const { status } = await parseBody(c, z.object({ status: z.enum(["open", "closed"]) }));
    return c.json(setMonthStatus(db, paramId(c), status));
  });

  app.delete("/months/:id", (c) => {
    deleteMonth(db, paramId(c));
    return c.body(null, 204);
  });

  app.post("/months/:id/incomes", async (c) => {
    const data = await parseBody(c, incomeSchema);
    return c.json(addIncome(db, paramId(c), data), 201);
  });
  app.patch("/incomes/:id", async (c) => {
    const data = await parseBody(c, incomeSchema.partial());
    return c.json(updateIncome(db, paramId(c), data));
  });
  app.delete("/incomes/:id", (c) => {
    deleteIncome(db, paramId(c));
    return c.body(null, 204);
  });

  app.post("/months/:id/expenses", async (c) => {
    const data = await parseBody(c, expenseSchema);
    return c.json(addExpense(db, paramId(c), data), 201);
  });
  app.patch("/expenses/:id", async (c) => {
    const data = await parseBody(c, expenseSchema.partial());
    return c.json(updateExpense(db, paramId(c), data));
  });
  app.delete("/expenses/:id", (c) => {
    deleteExpense(db, paramId(c));
    return c.body(null, 204);
  });

  app.post("/months/:id/distributions", async (c) => {
    const data = await parseBody(c, z.object({ date: isoDate, note: z.string().trim().nullable().optional() }));
    return c.json(confirmDistribution(db, paramId(c), data), 201);
  });
  app.delete("/distributions/:id", (c) => {
    deleteDistribution(db, paramId(c));
    return c.body(null, 204);
  });

  app.get("/history", (c) => {
    const year = Number(c.req.query("year") ?? todayIso().slice(0, 4));
    return c.json(getHistory(db, year));
  });

  return app;
}
