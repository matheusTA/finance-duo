import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import type { Db } from "../db/client";
import { todayIso } from "../services/calendar";
import { copyDatabase } from "../services/reset";

/** Downloads a consistent copy of the database file (SQLite VACUUM INTO). */
export function backupRoutes(db: Db) {
  const app = new Hono();
  app.get("/backup", async () => {
    const file = join(tmpdir(), `finance-backup-${Date.now()}.db`);
    copyDatabase(db, file);
    const bytes = await Bun.file(file).arrayBuffer();
    rmSync(file, { force: true });
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="finance-${todayIso()}.db"`,
      },
    });
  });
  return app;
}
