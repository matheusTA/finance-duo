import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";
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
import { type SeedData, seedInitialData } from "./seed";

/** Writes a consistent copy of the database to `file` (SQLite VACUUM INTO). */
export function copyDatabase(db: Db, file: string): void {
  db.$client.run(`VACUUM INTO '${file.replaceAll("'", "''")}'`);
}

/** Local date and time for file names: 2026-12-19-0412. */
function fileStamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

/**
 * Test-period helper: saves a backup copy in `backupDir`, then deletes all
 * data and seeds the initial data again, as on the first run.
 * Returns the path of the backup file.
 */
export function resetDatabase(db: Db, backupDir: string, seed?: SeedData): string {
  mkdirSync(backupDir, { recursive: true });
  const backupFile = join(backupDir, `finance-${fileStamp()}.db`);
  copyDatabase(db, backupFile);

  db.transaction((tx) => {
    // Children before parents (foreign keys are on).
    for (const table of [
      distributionItem,
      distribution,
      adjustment,
      income,
      expense,
      accountBalance,
      month,
      category,
      account,
      ruleSet,
      person,
    ]) {
      tx.delete(table).run();
    }
    tx.run(sql`DELETE FROM sqlite_sequence`);
  });
  seedInitialData(db, seed);
  return backupFile;
}
