import { expect, test } from "bun:test";
import { createApp } from "./app";
import { createDatabase } from "./db/client";
import { seedInitialData } from "./services/seed";

function setup() {
  const db = createDatabase(":memory:");
  seedInitialData(db);
  const app = createApp(db);
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await app.request(path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: res.status === 204 ? null : await res.json() };
  };
  return { call };
}

/** January 2027 with every income received (surplus investment 2.500,00) and the reserve already full. */
async function januaryWithReserveFull(call: ReturnType<typeof setup>["call"]) {
  const accounts = (await call("GET", "/api/accounts")).data;
  const reserve = accounts.find((a: any) => a.type === "emergency_reserve");
  await call("POST", `/api/accounts/${reserve.id}/balances`, { date: "2027-01-01", balance: 5_000_000 });
  const month = (await call("POST", "/api/months", { year: 2027, month: 1 })).data;
  const view = (await call("GET", `/api/months/${month.id}`)).data;
  for (const income of view.incomes) await call("PATCH", `/api/incomes/${income.id}`, { receivedOn: "2027-01-05" });
  return month.id as number;
}

test("a goal needs a target amount and date", async () => {
  const { call } = setup();
  const res = await call("POST", "/api/accounts", { name: "Viagem", type: "goal" });
  expect(res.status).toBe(400);
  expect(res.data.error).toContain("valor da meta e data limite");
});

test("goals receive the investment by priority, the rest goes to long term, closed months keep their split", async () => {
  const { call } = setup();
  const trip = (await call("POST", "/api/accounts", { name: "Viagem", type: "goal", targetAmount: 600_000, targetDate: "2027-06-30" })).data;
  const piano = (await call("POST", "/api/accounts", { name: "Piano", type: "goal", targetAmount: 1_000_000, targetDate: "2027-01-31" })).data;
  expect([trip.priority, piano.priority]).toEqual([1, 2]);

  const january = await januaryWithReserveFull(call);
  const view = (await call("GET", `/api/months/${january}`)).data;
  expect(view.calculation.investment).toBe(250_000);
  // Viagem: 6.000,00 in 6 months = 1.000,00; Piano needs 10.000,00 now and gets the rest.
  expect(view.calculation.surplusDestination).toEqual({
    emergencyReserve: 0,
    goals: [
      { goalId: trip.id, amount: 100_000 },
      { goalId: piano.id, amount: 150_000 },
    ],
    longTerm: 0,
  });
  expect(view.goals.map((g: any) => [g.name, g.monthlyNeed])).toEqual([
    ["Viagem", 100_000],
    ["Piano", 1_000_000],
  ]);
  const goalLines = view.pending.filter((l: any) => l.account.startsWith("goal:"));
  expect(goalLines.map((l: any) => [l.accountId, l.accountName, l.amount])).toEqual([
    [trip.id, "Viagem", 100_000],
    [piano.id, "Piano", 150_000],
  ]);

  // Transferring records the goal accounts; nothing is left pending.
  await call("POST", `/api/months/${january}/distributions`, { date: "2027-01-05" });
  const after = (await call("GET", `/api/months/${january}`)).data;
  expect(after.pending).toEqual([]);
  const items = after.distributions[0].items;
  expect(items.find((i: any) => i.accountId === piano.id).amount).toBe(150_000);

  // Changing the priority of an open month only moves the difference.
  await call("PUT", "/api/goals/order", { ids: [piano.id, trip.id] });
  const reordered = (await call("GET", `/api/months/${january}`)).data;
  expect(reordered.pending.map((l: any) => [l.accountName, l.amount])).toEqual([
    ["Piano", 100_000],
    ["Viagem", -100_000],
  ]);

  // A closed month keeps what it did, whatever happens to the goals later.
  await call("PUT", "/api/goals/order", { ids: [trip.id, piano.id] });
  await call("PATCH", `/api/months/${january}`, { status: "closed" });
  await call("POST", "/api/accounts", { name: "Carro", type: "goal", targetAmount: 5_000_000, targetDate: "2027-02-28" });
  await call("PUT", "/api/goals/order", { ids: [piano.id, trip.id] });
  const closed = (await call("GET", `/api/months/${january}`)).data;
  expect(closed.pending).toEqual([]);
  expect(closed.goals.map((g: any) => g.name)).toEqual(["Piano", "Viagem"]);

  const history = (await call("GET", "/api/history?year=2027")).data;
  expect(history.months[0].invested).toBe(250_000);
  expect(history.months[0].pending).toBe(0);
});

test("without goals everything after the reserve goes to long term", async () => {
  const { call } = setup();
  const january = await januaryWithReserveFull(call);
  const view = (await call("GET", `/api/months/${january}`)).data;
  expect(view.calculation.surplusDestination).toEqual({ emergencyReserve: 0, goals: [], longTerm: 250_000 });
  expect(view.goals).toEqual([]);
});

test("goals list shows balance and monthly need; long term cannot go away", async () => {
  const { call } = setup();
  const trip = (await call("POST", "/api/accounts", { name: "Viagem", type: "goal", targetAmount: 600_000, targetDate: "2099-12-31" })).data;
  await call("POST", `/api/accounts/${trip.id}/balances`, { date: "2026-12-01", balance: 600_000 });
  const { goals, longTerm } = (await call("GET", "/api/goals")).data;
  expect(goals[0]).toMatchObject({ name: "Viagem", lastBalance: 600_000, monthlyNeed: 0 });
  expect(longTerm.name).toBe("Longo prazo");

  expect((await call("PATCH", `/api/accounts/${longTerm.id}`, { active: false })).status).toBe(409);
  expect((await call("DELETE", `/api/accounts/${longTerm.id}`)).status).toBe(409);
  // To change banks the long-term account is renamed, not replaced.
  expect((await call("PATCH", `/api/accounts/${longTerm.id}`, { name: "Longo prazo XP" })).status).toBe(200);
});
