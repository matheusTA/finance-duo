import { serveStatic } from "hono/serve-static";
import { dirname, join } from "node:path";
import { createApp } from "./app";
import { createDatabase } from "./db/client";
import { DB_FILE, WEB_DIST_DIR } from "./paths";
import { loadSeedData, seedInitialData } from "./services/seed";

const PORT = Number(process.env.PORT ?? 3210);
const isProduction = process.argv.includes("--production");

const dbFile = process.env.FINANCE_DB_FILE ?? DB_FILE;
const db = createDatabase(dbFile);
// Initial data: data/seed.json (personal, never committed) or the fictitious example.
const seed = loadSeedData(dirname(dbFile));
seedInitialData(db, seed);
// Backups of the reset go next to the database file (data/backups for the real one).
const app = createApp(db, { backupDir: join(dirname(dbFile), "backups"), seed });

if (isProduction) {
  // Serves the built web app (apps/web/dist) from the same process.
  const staticOptions = {
    root: WEB_DIST_DIR,
    join,
    getContent: async (path: string) => {
      const file = Bun.file(path);
      return (await file.exists()) ? new Response(file) : null;
    },
  };
  app.use("/*", serveStatic(staticOptions));
  // Single-page app fallback: unknown non-API routes return index.html.
  app.get("*", serveStatic({ ...staticOptions, path: "index.html" }));
}

Bun.serve({ port: PORT, fetch: app.fetch });

console.log(`Servidor rodando em http://localhost:${PORT}`);
