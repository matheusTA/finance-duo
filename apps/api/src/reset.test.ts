import { afterAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "./app";
import { createDatabase } from "./db/client";
import { seedInitialData } from "./services/seed";

const backupDir = join(mkdtempSync(join(tmpdir(), "finance-reset-")), "backups");
const db = createDatabase(":memory:");
seedInitialData(db);
const app = createApp(db, { backupDir });

afterAll(() => {
  db.$client.close();
  rmSync(join(backupDir, ".."), { recursive: true, force: true });
});

async function call(method: string, path: string, body?: unknown) {
  const res = await app.request(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

describe("database reset (test period)", () => {
  test("requires the word RESETAR", async () => {
    expect((await call("POST", "/api/admin/reset", {})).status).toBe(400);
    expect((await call("POST", "/api/admin/reset", { confirm: "sim" })).status).toBe(400);
    expect(existsSync(backupDir)).toBe(false);
  });

  test("saves a backup with the old data, then goes back to the seed", async () => {
    await call("POST", "/api/people", { name: "Visita" });
    await call("POST", "/api/months", { year: 2026, month: 12 });

    const res = await call("POST", "/api/admin/reset", { confirm: "RESETAR" });
    expect(res.status).toBe(200);
    expect(readdirSync(backupDir)).toHaveLength(1);
    expect(res.data.backupFile).toBe(join(backupDir, readdirSync(backupDir)[0]!));

    // The backup is a real SQLite file with the data from before the reset.
    const backup = new Database(res.data.backupFile, { readonly: true });
    expect(backup.query("select count(*) as n from person").get()).toEqual({ n: 3 });
    expect(backup.query("select count(*) as n from month").get()).toEqual({ n: 1 });
    backup.close();

    // Data is back to the first run, ids included.
    const people = (await call("GET", "/api/people")).data;
    expect(people.map((p: any) => [p.id, p.name])).toEqual([
      [1, "Ana"],
      [2, "Bruno"],
    ]);
    expect((await call("GET", "/api/months")).data).toHaveLength(0);
    expect((await call("GET", "/api/accounts")).data).toHaveLength(5);
    expect((await call("GET", "/api/categories")).data).toHaveLength(13);
    expect((await call("GET", "/api/rules")).data).toHaveLength(1);
  });
});
