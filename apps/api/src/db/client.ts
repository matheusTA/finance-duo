import { Database } from "bun:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { MIGRATIONS_DIR } from "../paths";
import * as schema from "./schema";

/**
 * Opens (or creates) the SQLite file and applies pending migrations.
 * Pass ":memory:" for a throwaway database (tests).
 */
export function createDatabase(file: string) {
  if (file !== ":memory:") mkdirSync(dirname(file), { recursive: true });
  const sqlite = new Database(file, { create: true });
  // Default rollback journal (not WAL) so all data lives in one file: backup = copy finance.db.
  sqlite.exec("PRAGMA journal_mode = DELETE;");
  const db = drizzle(sqlite, { schema });
  // Foreign keys off while migrating: some migrations rebuild a table (SQLite cannot alter
  // CHECK constraints), and the pragma has no effect inside the migration transaction.
  // Every reference is checked before switching them back on.
  sqlite.exec("PRAGMA foreign_keys = OFF;");
  migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  const broken = sqlite.query("PRAGMA foreign_key_check").all();
  if (broken.length > 0) throw new Error(`Migration left broken references: ${JSON.stringify(broken)}`);
  sqlite.exec("PRAGMA foreign_keys = ON;");
  return db;
}

export type Db = ReturnType<typeof createDatabase>;
