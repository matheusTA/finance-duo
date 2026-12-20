import { sql } from "drizzle-orm";
import { Hono } from "hono";
import type { Db } from "./db/client";
import { HttpError } from "./errors";
import { join } from "node:path";
import { DATA_DIR } from "./paths";
import { adminRoutes } from "./routes/admin";
import { backupRoutes } from "./routes/backup";
import { monthRoutes } from "./routes/months";
import { settingsRoutes } from "./routes/settings";
import type { SeedData } from "./services/seed";

export interface AppOptions {
  /** Where the reset saves its automatic backup. Default: data/backups. */
  backupDir?: string;
  /** Initial data the reset recreates. Default: the fictitious example. */
  seed?: SeedData;
}

export function createApp(db: Db, options: AppOptions = {}) {
  const app = new Hono();

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
    console.error(err);
    return c.json({ error: "Erro inesperado no servidor." }, 500);
  });

  app.get("/api/health", (c) => {
    const [row] = db.all<{ ok: number }>(sql`select 1 as ok`);
    return c.json({ status: "ok", database: row?.ok === 1 ? "ok" : "error" });
  });

  app.route("/api", settingsRoutes(db));
  app.route("/api", monthRoutes(db));
  app.route("/api", backupRoutes(db));
  app.route("/api", adminRoutes(db, options.backupDir ?? join(DATA_DIR, "backups"), options.seed));
  app.all("/api/*", (c) => c.json({ error: "Rota não encontrada." }, 404));

  return app;
}
