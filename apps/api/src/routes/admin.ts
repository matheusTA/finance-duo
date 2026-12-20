import { Hono } from "hono";
import { z } from "zod";
import type { Db } from "../db/client";
import { resetDatabase } from "../services/reset";
import type { SeedData } from "../services/seed";
import { parseBody } from "./validation";

/** Test-period tools. The reset asks for the word RESETAR so it is never triggered by accident. */
export function adminRoutes(db: Db, backupDir: string, seed?: SeedData) {
  const app = new Hono();
  app.post("/admin/reset", async (c) => {
    await parseBody(c, z.object({ confirm: z.literal("RESETAR", { message: "Digite RESETAR para confirmar." }) }));
    const backupFile = resetDatabase(db, backupDir, seed);
    return c.json({ backupFile });
  });
  return app;
}
