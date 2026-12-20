import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDatabase } from "./db/client";
import { category, person } from "./db/schema";
import { EXAMPLE_SEED, loadSeedData, seedInitialData } from "./services/seed";

const dir = mkdtempSync(join(tmpdir(), "finance-seed-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test("without seed.json the fictitious example is used", () => {
  expect(loadSeedData(dir)).toBe(EXAMPLE_SEED);
});

test("seed.json in the data folder replaces the example", () => {
  const custom = {
    people: [
      { name: "Carla", salary: 7_000 },
      { name: "Davi", salary: 6_000 },
    ],
    fixedExpenses: [{ name: "Aluguel", amount: 2_000 }, { name: "Luz", amount: 200, threeMonthAverage: true }],
  };
  writeFileSync(join(dir, "seed.json"), JSON.stringify(custom));
  const data = loadSeedData(dir);
  expect(data).toEqual(custom);

  const db = createDatabase(":memory:");
  seedInitialData(db, data);
  expect(db.select().from(person).all().map((p) => p.name)).toEqual(["Carla", "Davi"]);
  const categories = db.select().from(category).all();
  expect(categories.map((c) => [c.name, c.defaultAmount, c.estimationMode])).toEqual([
    ["Salário Carla", 700_000, "fixed"],
    ["Salário Davi", 600_000, "fixed"],
    ["Aluguel", 200_000, "fixed"],
    ["Luz", 20_000, "three_month_average"],
  ]);
});

test("an invalid seed.json is reported", () => {
  writeFileSync(join(dir, "seed.json"), JSON.stringify({ people: [{ name: "Só uma", salary: 1 }], fixedExpenses: [] }));
  expect(() => loadSeedData(dir)).toThrow("seed.json inválido");
});
