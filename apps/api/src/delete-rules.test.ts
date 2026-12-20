import { describe, expect, test } from "bun:test";
import { createApp } from "./app";
import { createDatabase } from "./db/client";
import { seedInitialData } from "./services/seed";

const db = createDatabase(":memory:");
seedInitialData(db);
const app = createApp(db);

async function call(method: string, path: string, body?: unknown) {
  const res = await app.request(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

describe("removing settings records", () => {
  test("an unused category, person and account are deleted", async () => {
    const category = await call("POST", "/api/categories", { name: "IPVA", group: "fixed_expense", defaultAmount: 1 });
    expect((await call("DELETE", `/api/categories/${category.data.id}`)).status).toBe(204);

    const person = await call("POST", "/api/people", { name: "Teste" });
    expect((await call("DELETE", `/api/people/${person.data.id}`)).status).toBe(204);

    const account = await call("POST", "/api/accounts", { name: "Extra", type: "joint", active: false });
    expect((await call("DELETE", `/api/accounts/${account.data.id}`)).status).toBe(204);

    expect((await call("DELETE", "/api/categories/9999")).status).toBe(404);
  });

  test("records used by a month are kept, with a message suggesting to inactivate", async () => {
    await call("POST", "/api/months", { year: 2027, month: 1 });
    const categories = (await call("GET", "/api/categories")).data;
    const rent = categories.find((c: any) => c.name === "Aluguel");
    const used = await call("DELETE", `/api/categories/${rent.id}`);
    expect(used.status).toBe(409);
    expect(used.data.error).toContain("Inativar");

    const people = (await call("GET", "/api/people")).data;
    expect((await call("DELETE", `/api/people/${people[0].id}`)).status).toBe(409);
  });

  test("an account with balances is kept", async () => {
    const reserve = (await call("GET", "/api/accounts")).data.find((a: any) => a.type === "emergency_reserve");
    await call("POST", `/api/accounts/${reserve.id}/balances`, { date: "2027-01-01", balance: 100 });
    const res = await call("DELETE", `/api/accounts/${reserve.id}`);
    expect(res.status).toBe(409);
    expect(res.data.error).toContain("saldos");
  });

  test("reorders categories with one call", async () => {
    const fixed = (await call("GET", "/api/categories")).data.filter((c: any) => c.group === "fixed_expense");
    const reversed = fixed.map((c: any) => c.id).reverse();
    expect((await call("PUT", "/api/categories/order", { ids: reversed })).status).toBe(204);
    const after = (await call("GET", "/api/categories")).data.filter((c: any) => c.group === "fixed_expense");
    expect(after.map((c: any) => c.id)).toEqual(reversed);
  });
});

describe("deleting a month", () => {
  test("is refused while the next month has adjustments from it, then works from the last month back", async () => {
    const january = (await call("GET", "/api/months")).data.find((m: any) => m.month === 1);
    const view = (await call("GET", `/api/months/${january.id}`)).data;
    const ana = view.incomes[0];
    await call("PATCH", `/api/incomes/${ana.id}`, { receivedOn: "2027-01-05" });
    expect((await call("POST", `/api/months/${january.id}/distributions`, { date: "2027-01-05" })).status).toBe(201);
    const light = view.expenses.find((e: any) => e.categoryName === "Luz");
    await call("PATCH", `/api/expenses/${light.id}`, { actualAmount: light.estimatedAmount + 1000 });

    const february = (await call("POST", "/api/months", { year: 2027, month: 2 })).data;
    expect((await call("GET", `/api/months/${february.id}`)).data.adjustments).toHaveLength(1);

    const refused = await call("DELETE", `/api/months/${january.id}`);
    expect(refused.status).toBe(409);
    expect(refused.data.error).toContain("mês seguinte");

    expect((await call("DELETE", `/api/months/${february.id}`)).status).toBe(204);
    expect((await call("DELETE", `/api/months/${january.id}`)).status).toBe(204);
    expect((await call("GET", "/api/months")).data).toHaveLength(0);
  });

  test("a closed month must be reopened first", async () => {
    const march = (await call("POST", "/api/months", { year: 2027, month: 3 })).data;
    await call("PATCH", `/api/months/${march.id}`, { status: "closed" });
    expect((await call("DELETE", `/api/months/${march.id}`)).status).toBe(409);
    await call("PATCH", `/api/months/${march.id}`, { status: "open" });
    expect((await call("DELETE", `/api/months/${march.id}`)).status).toBe(204);
  });
});
