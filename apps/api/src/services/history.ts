import { sum } from "@finance-duo/core";
import { asc, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { month } from "../db/schema";
import { calculateMonth, roleAccounts } from "./months";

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
  /** Amounts actually transferred (confirmed distribution steps) to the reserve, goals and long term. */
  invested: number;
  personal1: number;
  personal2: number;
  joint: number;
  /** Amount still pending distribution. */
  pending: number;
}

type Totals = Omit<HistoryRow, "id" | "year" | "month" | "status">;

/** Month-by-month summary of a year plus the yearly totals. */
export function getHistory(
  db: Db,
  year: number,
): { months: HistoryRow[]; totals: Totals; years: number[]; shareNames: [string, string, string] } {
  const { accounts } = roleAccounts(db);
  const shareNames: [string, string, string] = [
    accounts?.personal_1.name ?? "Parte 1",
    accounts?.personal_2.name ?? "Parte 2",
    accounts?.joint.name ?? "Conjunto",
  ];
  const all = db.select().from(month).orderBy(asc(month.year), asc(month.month)).all();
  const years = [...new Set(all.map((m) => m.year))];

  const months = all
    .filter((m) => m.year === year)
    .map((m): HistoryRow => {
      const { result, distributed, pending } = calculateMonth(db, m);
      const transferred = (roles: string[]) =>
        sum(distributed.filter((l) => roles.includes(l.account)).map((l) => l.amount));
      return {
        id: m.id,
        year: m.year,
        month: m.month,
        status: m.status,
        salaryIncome: result.salaryIncome,
        extraIncome: result.extraIncome,
        fixedExpenses: result.fixedExpenses,
        adjustments: result.adjustments,
        surplus: result.surplus,
        invested: sum(
          distributed
            .filter((l) => !["personal_1", "personal_2", "joint"].includes(l.account))
            .map((l) => l.amount),
        ),
        personal1: transferred(["personal_1"]),
        personal2: transferred(["personal_2"]),
        joint: transferred(["joint"]),
        pending: sum(pending.map((l) => l.amount)),
      };
    });

  const keys: (keyof Totals)[] = [
    "salaryIncome",
    "extraIncome",
    "fixedExpenses",
    "adjustments",
    "surplus",
    "invested",
    "personal1",
    "personal2",
    "joint",
    "pending",
  ];
  const totals = Object.fromEntries(keys.map((k) => [k, sum(months.map((m) => m[k]))])) as Totals;
  return { months, totals, years, shareNames };
}
