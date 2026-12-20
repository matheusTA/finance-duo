import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_RULE_SET, toCents } from "@finance-duo/core";
import { z } from "zod";
import type { Db } from "../db/client";
import { account, category, person, ruleSet } from "../db/schema";

/** First-run data: the two people with their salaries and the default fixed expenses (amounts in reais). */
export interface SeedData {
  people: { name: string; salary: number }[];
  fixedExpenses: { name: string; amount: number; threeMonthAverage?: boolean }[];
}

/**
 * Fictitious example used when there is no personal seed file. The real
 * values of the couple live only in `data/seed.json`, which is never committed.
 */
export const EXAMPLE_SEED: SeedData = {
  people: [
    { name: "Ana", salary: 10_000 },
    { name: "Bruno", salary: 5_000 },
  ],
  fixedExpenses: [
    { name: "Aluguel", amount: 2_500 },
    { name: "Condomínio", amount: 600 },
    { name: "Luz", amount: 300, threeMonthAverage: true },
    { name: "Internet", amount: 120 },
    { name: "Mercado", amount: 1_000 },
    { name: "Diarista", amount: 500 },
    { name: "Combustível", amount: 300 },
    { name: "Seguro do carro", amount: 250 },
    { name: "Escola", amount: 300 },
    { name: "Plano de saúde", amount: 100 },
    { name: "Academia", amount: 30 },
  ],
};

const seedSchema = z.object({
  people: z.array(z.object({ name: z.string().min(1), salary: z.number().min(0) })).length(2),
  fixedExpenses: z.array(
    z.object({ name: z.string().min(1), amount: z.number().min(0), threeMonthAverage: z.boolean().optional() }),
  ),
});

/** Name of the optional personal seed file, next to the database file. */
export const SEED_FILE_NAME = "seed.json";

/** Reads `seed.json` from the data folder when it exists; otherwise the fictitious example. */
export function loadSeedData(dataDir: string): SeedData {
  const file = join(dataDir, SEED_FILE_NAME);
  if (!existsSync(file)) return EXAMPLE_SEED;
  const parsed = seedSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    throw new Error(`${file} inválido: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
  }
  return parsed.data;
}

/**
 * First-run data so the app is usable right away. Each table is seeded only
 * when it is empty; everything can be edited in the UI afterwards.
 */
export function seedInitialData(db: Db, data: SeedData = EXAMPLE_SEED): void {
  db.transaction((tx) => {
    let personIds: (number | null)[] = [null, null];

    if (tx.select().from(person).all().length === 0) {
      personIds = data.people.map((p) => tx.insert(person).values({ name: p.name }).returning().get().id);
    }

    if (tx.select().from(account).all().length === 0) {
      tx.insert(account)
        .values([
          ...data.people.map((p, i) => ({ name: `Pessoal ${p.name}`, type: "personal" as const, personId: personIds[i] ?? null })),
          { name: "Conjunto", type: "joint" },
          { name: "Reserva de emergência", type: "emergency_reserve" },
          { name: "Longo prazo", type: "long_term" },
        ])
        .run();
    }

    if (tx.select().from(ruleSet).all().length === 0) {
      tx.insert(ruleSet).values({ effectiveFrom: "2027-01-01", ...DEFAULT_RULE_SET }).run();
    }

    if (tx.select().from(category).all().length === 0) {
      tx.insert(category)
        .values([
          ...data.people.map((p, i) => ({
            name: `Salário ${p.name}`,
            personId: personIds[i] ?? null,
            defaultAmount: toCents(p.salary),
            group: "income" as const,
            sortOrder: i + 1,
          })),
          ...data.fixedExpenses.map((e, i) => ({
            name: e.name,
            group: "fixed_expense" as const,
            defaultAmount: toCents(e.amount),
            estimationMode: e.threeMonthAverage ? ("three_month_average" as const) : ("fixed" as const),
            sortOrder: i + 1,
          })),
        ])
        .run();
    }
  });
}
