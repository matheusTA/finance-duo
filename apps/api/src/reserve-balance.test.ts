import { expect, test } from "bun:test";
import { createApp } from "./app";
import { createDatabase } from "./db/client";
import { seedInitialData } from "./services/seed";

test("a reserve balance entered on the same day as a transfer is taken as before it", async () => {
  const db = createDatabase(":memory:");
  seedInitialData(db);
  const app = createApp(db);
  const json = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return res.status === 204 ? null : res.json();
  };

  const accounts = await json("GET", "/api/accounts");
  const reserve = accounts.find((a: any) => a.type === "emergency_reserve");
  await json("POST", `/api/accounts/${reserve.id}/balances`, { date: "2027-01-05", balance: 1_600_000 });

  const month = await json("POST", "/api/months", { year: 2027, month: 1 });
  const view = await json("GET", `/api/months/${month.id}`);
  for (const income of view.incomes) {
    await json("PATCH", `/api/incomes/${income.id}`, { receivedOn: "2027-01-05" });
  }
  await json("POST", `/api/months/${month.id}/distributions`, { date: "2027-01-05" });

  const after = await json("GET", `/api/months/${month.id}`);
  expect(after.reserve.balanceForCalculation).toBe(1_600_000);
  expect(after.calculation.surplusDestination).toEqual({ emergencyReserve: 200_000, goals: [], longTerm: 50_000 });
  expect(after.pending).toEqual([]);
  expect(after.reserve.transfersSinceBalance).toBe(0);

  // Next month: the balance is older than January's transfer to the reserve → warn.
  const february = await json("POST", "/api/months", { year: 2027, month: 2 });
  const feb = await json("GET", `/api/months/${february.id}`);
  expect(feb.reserve.transfersSinceBalance).toBe(200_000);

  // Entering the new balance clears the warning.
  await json("POST", `/api/accounts/${reserve.id}/balances`, { date: "2027-01-31", balance: 1_800_000 });
  const updated = await json("GET", `/api/months/${february.id}`);
  expect(updated.reserve.transfersSinceBalance).toBe(0);
});
