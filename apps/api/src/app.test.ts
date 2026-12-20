import { beforeAll, describe, expect, test } from "bun:test";
import { createApp } from "./app";
import { createDatabase } from "./db/client";
import { seedInitialData } from "./services/seed";

// One throwaway database for the whole file; tests run in order and build on each other.
const db = createDatabase(":memory:");
seedInitialData(db);
const app = createApp(db);

async function call<T = any>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await app.request(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {}
  return { status: res.status, data };
}

const get = <T = any>(path: string) => call<T>("GET", path);
const post = <T = any>(path: string, body: unknown) => call<T>("POST", path, body);
const patch = <T = any>(path: string, body: unknown) => call<T>("PATCH", path, body);

let january: number;
let february: number;
let anaIncome: number;
let brunoIncome: number;
let januaryLight: number;
let reserveAccount: number;

describe("stage 3: seed and settings", () => {
  test("seeds people, accounts, rules and categories once", async () => {
    seedInitialData(db); // second run must not duplicate anything
    expect((await get("/api/people")).data.map((p: any) => p.name)).toEqual(["Ana", "Bruno"]);
    const accounts = (await get("/api/accounts")).data;
    expect(accounts.map((a: any) => a.type)).toEqual([
      "personal",
      "personal",
      "joint",
      "emergency_reserve",
      "long_term",
    ]);
    reserveAccount = accounts[3].id;
    const rules = (await get("/api/rules")).data;
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({ effectiveFrom: "2027-01-01", investmentBase: 200_000, shareFloor: 150_000 });
    const categories = (await get("/api/categories")).data;
    expect(categories.filter((c: any) => c.group === "income")).toHaveLength(2);
    expect(categories.filter((c: any) => c.group === "fixed_expense")).toHaveLength(11);
    expect(categories.find((c: any) => c.name === "Luz").estimationMode).toBe("three_month_average");
  });

  test("creates, edits and deactivates a category", async () => {
    const created = await post("/api/categories", { name: "IPVA", group: "fixed_expense", defaultAmount: 50_000 });
    expect(created.status).toBe(201);
    const edited = await patch(`/api/categories/${created.data.id}`, { defaultAmount: 45_000, active: false });
    expect(edited.data).toMatchObject({ defaultAmount: 45_000, active: false });
  });

  test("creates and edits people and accounts", async () => {
    const p = await post("/api/people", { name: "Teste" });
    expect(p.status).toBe(201);
    expect((await patch(`/api/people/${p.data.id}`, { active: false })).data.active).toBe(false);
    const a = await post("/api/accounts", { name: "Outra", type: "joint", active: false });
    expect((await patch(`/api/accounts/${a.data.id}`, { name: "Outra conjunta" })).data.name).toBe("Outra conjunta");
  });

  test("rejects invalid input with a message", async () => {
    const res = await post("/api/categories", { name: "", group: "other", defaultAmount: 1.5 });
    expect(res.status).toBe(400);
    expect(typeof res.data.error).toBe("string");
  });

  test("records the real reserve balance", async () => {
    const res = await post(`/api/accounts/${reserveAccount}/balances`, { date: "2027-01-04", balance: 1_600_000 });
    expect(res.status).toBe(201);
    const account = (await get("/api/accounts")).data.find((a: any) => a.id === reserveAccount);
    expect(account).toMatchObject({ lastBalance: 1_600_000, lastBalanceDate: "2027-01-04" });
  });
});

describe("stage 4: month", () => {
  test("opens a month from the defaults", async () => {
    const res = await post("/api/months", { year: 2027, month: 1 });
    expect(res.status).toBe(201);
    january = res.data.id;
    expect((await post("/api/months", { year: 2027, month: 1 })).status).toBe(409);

    const view = (await get(`/api/months/${january}`)).data;
    expect(view.incomes).toHaveLength(2);
    expect(view.incomes.every((i: any) => i.receivedOn === null)).toBe(true);
    expect(view.expenses).toHaveLength(11); // IPVA is inactive
    expect(view.calculation.fixedExpenses).toBe(600_000);
    expect(view.calculation.deficit).toBe(600_000); // nothing received yet
    anaIncome = view.incomes.find((i: any) => i.personName === "Ana").id;
    brunoIncome = view.incomes.find((i: any) => i.personName === "Bruno").id;
    januaryLight = view.expenses.find((e: any) => e.categoryName === "Luz").id;
  });

  test("step 1: Ana's salary arrives (surplus below 3 × floor, no investment)", async () => {
    await patch(`/api/incomes/${anaIncome}`, { receivedOn: "2027-01-05" });
    const view = (await get(`/api/months/${january}`)).data;
    expect(view.calculation.surplus).toBe(400_000);
    expect(view.calculation.investment).toBe(0);
    expect(view.pending.map((l: any) => [l.accountName, l.amount])).toEqual([
      ["Pessoal Ana", 133_333],
      ["Pessoal Bruno", 133_333],
      ["Conjunto", 133_334],
    ]);
    expect((await post(`/api/months/${january}/distributions`, { date: "2027-01-05" })).status).toBe(201);
    expect((await get(`/api/months/${january}`)).data.pending).toEqual([]);
    expect((await post(`/api/months/${january}/distributions`, { date: "2027-01-05" })).status).toBe(400);
  });

  test("step 2: Bruno's salary arrives, only the difference is pending", async () => {
    await patch(`/api/incomes/${brunoIncome}`, { receivedOn: "2027-01-08" });
    const view = (await get(`/api/months/${january}`)).data;
    expect(view.calculation.surplus).toBe(900_000);
    expect(view.calculation.investment).toBe(250_000);
    expect(view.calculation.reserveTarget).toBe(1_800_000);
    expect(view.calculation.surplusDestination).toEqual({ emergencyReserve: 200_000, goals: [], longTerm: 50_000 });
    expect(view.pending.map((l: any) => [l.account, l.amount])).toEqual([
      ["personal_1", 83_333],
      ["personal_2", 83_333],
      ["joint", 83_334],
      ["emergency_reserve", 200_000],
      ["long_term", 50_000],
    ]);
    expect((await post(`/api/months/${january}/distributions`, { date: "2027-01-08" })).status).toBe(201);
    expect((await get(`/api/months/${january}`)).data.distributions).toHaveLength(2);
  });

  test("a new reserve balance that already includes this month's transfer changes nothing", async () => {
    await post(`/api/accounts/${reserveAccount}/balances`, { date: "2027-01-20", balance: 1_800_000 });
    const view = (await get(`/api/months/${january}`)).data;
    expect(view.reserve.balanceForCalculation).toBe(1_600_000);
    expect(view.pending).toEqual([]);
  });

  test("the electricity bill arrives higher after the distribution", async () => {
    const res = await patch(`/api/expenses/${januaryLight}`, { actualAmount: 32_000 });
    expect(res.data).toMatchObject({ estimatedAmount: 30_000, actualAmount: 32_000 });
    expect((await get(`/api/months/${january}`)).data.pending).toEqual([]);
  });

  test("opening the next month carries the adjustment and estimates the bill by the average", async () => {
    february = (await post("/api/months", { year: 2027, month: 2 })).data.id;
    const view = (await get(`/api/months/${february}`)).data;
    expect(view.adjustments.map((a: any) => [a.description, a.amount])).toEqual([["Luz", 2_000]]);
    expect(view.calculation.adjustments).toBe(2_000);
    expect(view.expenses.find((e: any) => e.categoryName === "Luz").estimatedAmount).toBe(32_000);
  });

  test("correcting the actual amount updates the adjustment", async () => {
    await patch(`/api/expenses/${januaryLight}`, { actualAmount: 29_000 });
    const view = (await get(`/api/months/${february}`)).data;
    expect(view.adjustments[0].amount).toBe(-1_000);
  });

  test("an actual amount entered before any distribution replaces the estimate", async () => {
    const view = (await get(`/api/months/${february}`)).data;
    const internet = view.expenses.find((e: any) => e.categoryName === "Internet");
    const res = await patch(`/api/expenses/${internet.id}`, { actualAmount: 14_000 });
    expect(res.data).toMatchObject({ estimatedAmount: 14_000, actualAmount: 14_000 });
  });

  test("extra income follows its own rule", async () => {
    const people = (await get("/api/people")).data;
    await post(`/api/months/${february}/incomes`, {
      personId: people[0].id,
      description: "PLR",
      amount: 150_000,
      type: "extra",
      receivedOn: "2027-02-10",
    });
    const view = (await get(`/api/months/${february}`)).data;
    expect(view.calculation.extraIncome).toBe(150_000);
    expect(view.calculation.extraInvestment).toBe(75_000);
    expect(view.calculation.extraShares).toEqual({ personal1: 25_000, personal2: 25_000, joint: 25_000 });
    // No salary received yet in February, so the extra investment alone fills the small
    // reserve gap (February bills are a bit higher) and the rest goes to long term.
    const gap = view.calculation.reserveTarget - view.reserve.balanceForCalculation;
    expect(gap).toBe(6_000);
    expect(view.calculation.extraDestination).toEqual({ emergencyReserve: 6_000, goals: [], longTerm: 69_000 });
  });

  test("a closed month cannot be changed until reopened", async () => {
    expect((await patch(`/api/months/${january}`, { status: "closed" })).data.status).toBe("closed");
    expect((await patch(`/api/incomes/${anaIncome}`, { amount: 1 })).status).toBe(409);
    await patch(`/api/months/${january}`, { status: "open" });
    expect((await patch(`/api/incomes/${anaIncome}`, { amount: 1_000_000 })).status).toBe(200);
    await patch(`/api/months/${january}`, { status: "closed" });
  });

  test("a new rule version applies to open months from its date, not to closed ones", async () => {
    const current = (await get("/api/rules")).data[0];
    const { id: _id, ...values } = current;
    await post("/api/rules", { ...values, effectiveFrom: "2027-02-01", investmentBase: 300_000 });
    const feb = (await get(`/api/months/${february}`)).data;
    const jan = (await get(`/api/months/${january}`)).data;
    expect(feb.rules.investmentBase).toBe(300_000);
    expect(jan.rules.investmentBase).toBe(200_000);
  });
});

describe("stage 5 and 6: history and backup", () => {
  test("history lists the months with what was transferred, plus yearly totals", async () => {
    const { data } = await get("/api/history?year=2027");
    expect(data.years).toEqual([2027]);
    expect(data.months.map((m: any) => m.month)).toEqual([1, 2]);
    expect(data.months[0]).toMatchObject({
      status: "closed",
      salaryIncome: 1_500_000,
      surplus: 900_000,
      invested: 250_000,
      personal1: 216_666,
      personal2: 216_666,
      joint: 216_668,
      pending: 0,
    });
    expect(data.totals.salaryIncome).toBe(data.months[0].salaryIncome + data.months[1].salaryIncome);
  });

  test("current month endpoint answers", async () => {
    const { data } = await get("/api/months/current");
    expect(data).toHaveProperty("year");
    expect(data).toHaveProperty("id");
  });

  test("backup downloads a SQLite file", async () => {
    const res = await app.request("/api/backup");
    expect(res.status).toBe(200);
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(new TextDecoder().decode(bytes.slice(0, 15))).toBe("SQLite format 3");
  });

  test("unknown API route → 404 JSON", async () => {
    expect((await get("/api/nope")).status).toBe(404);
  });
});
