import { afterAll, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { createDatabase } from "./db/client";
import { MIGRATIONS_DIR } from "./paths";

const dir = mkdtempSync(join(tmpdir(), "finance-migration-"));
afterAll(() => {
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file for a moment; it is only a temp folder.
  }
});

/** Copy of the migrations folder with only the first `count` migrations. */
function migrationsUpTo(count: number): string {
  const folder = join(dir, `migrations-${count}`);
  mkdirSync(join(folder, "meta"), { recursive: true });
  const journal = JSON.parse(readFileSync(join(MIGRATIONS_DIR, "meta/_journal.json"), "utf8"));
  journal.entries = journal.entries.slice(0, count);
  for (const entry of journal.entries) cpSync(join(MIGRATIONS_DIR, `${entry.tag}.sql`), join(folder, `${entry.tag}.sql`));
  writeFileSync(join(folder, "meta/_journal.json"), JSON.stringify(journal));
  return folder;
}

test("the goal-accounts migration keeps existing accounts and everything that points to them", () => {
  const file = join(dir, "old.db");
  const old = new Database(file, { create: true });
  old.exec("PRAGMA foreign_keys = ON;");
  migrate(drizzle(old), { migrationsFolder: migrationsUpTo(2) });
  old.exec(`
    INSERT INTO person (id, name) VALUES (1, 'Ana');
    INSERT INTO account (id, name, type, person_id) VALUES (1, 'Pessoal Ana', 'personal', 1), (4, 'Reserva', 'emergency_reserve', NULL);
    INSERT INTO account_balance (account_id, date, balance) VALUES (4, '2026-12-01', 1600000);
    INSERT INTO rule_set (id, effective_from, investment_base, surplus_threshold, investment_pct_above_threshold, share_floor, extra_income_investment_pct, reserve_target_months)
      VALUES (1, '2027-01-01', 200000, 800000, 50, 150000, 50, 3);
    INSERT INTO month (id, year, month, rule_set_id) VALUES (1, 2026, 12, 1);
    INSERT INTO distribution (id, month_id, date) VALUES (1, 1, '2026-12-05');
    INSERT INTO distribution_item (distribution_id, account_id, amount, source) VALUES (1, 4, 200000, 'surplus');
  `);
  old.close();

  const db = createDatabase(file);
  const sqlite = db.$client;
  expect(sqlite.query("select id, name, type, priority, target_amount from account order by id").all()).toEqual([
    { id: 1, name: "Pessoal Ana", type: "personal", priority: 0, target_amount: null },
    { id: 4, name: "Reserva", type: "emergency_reserve", priority: 0, target_amount: null },
  ]);
  expect(sqlite.query("select account_id, amount from distribution_item").all()).toEqual([
    { account_id: 4, amount: 200000 },
  ]);
  expect(sqlite.query("select account_id from account_balance").all()).toEqual([{ account_id: 4 }]);
  expect(sqlite.query("PRAGMA foreign_keys").get()).toEqual({ foreign_keys: 1 });
  // The new type is accepted; an unknown one is still refused.
  sqlite.exec("INSERT INTO account (name, type, target_amount, target_date, priority) VALUES ('Viagem', 'goal', 600000, '2027-06-30', 1)");
  expect(() => sqlite.exec("INSERT INTO account (name, type) VALUES ('X', 'other')")).toThrow();
  // References are enforced again after the migration.
  expect(() => sqlite.exec("INSERT INTO account_balance (account_id, date, balance) VALUES (999, '2027-01-01', 1)")).toThrow();
  sqlite.close();
});
