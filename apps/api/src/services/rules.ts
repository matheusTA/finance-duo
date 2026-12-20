import { desc } from "drizzle-orm";
import type { Db } from "../db/client";
import { ruleSet } from "../db/schema";
import { HttpError } from "../errors";
import { type YearMonth, firstDay } from "./calendar";

export type RuleSetRow = typeof ruleSet.$inferSelect;

/**
 * Rule set in force for a month: the newest version effective on or before
 * the month's first day. Months before the first version use the oldest one.
 */
export function ruleSetForMonth(db: Db, ym: YearMonth): RuleSetRow {
  const versions = db.select().from(ruleSet).orderBy(desc(ruleSet.effectiveFrom), desc(ruleSet.id)).all();
  const day = firstDay(ym);
  const found = versions.find((v) => v.effectiveFrom <= day) ?? versions.at(-1);
  if (!found) throw new HttpError(400, "Cadastre as regras de distribuição antes de abrir um mês.");
  return found;
}
