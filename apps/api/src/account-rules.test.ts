import { describe, expect, test } from "bun:test";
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
  const accountNamed = async (name: string) =>
    (await call("GET", "/api/accounts")).data.find((a: any) => a.name === name);
  return { call, accountNamed };
}

/** Opens January 2027 and returns the error shown on the month screen (null when the accounts are fine). */
async function monthSetupError(call: ReturnType<typeof setup>["call"]) {
  const months = (await call("GET", "/api/months")).data;
  const id = months[0]?.id ?? (await call("POST", "/api/months", { year: 2027, month: 1 })).data.id;
  return (await call("GET", `/api/months/${id}`)).data.setupError as string | null;
}

describe("personal accounts belong to a person (one active each)", () => {
  test("a personal account needs a person", async () => {
    const { call } = setup();
    const res = await call("POST", "/api/accounts", { name: "Sem dono", type: "personal" });
    expect(res.status).toBe(400);
    expect(res.data.error).toContain("Escolha a pessoa");
  });

  test("a person cannot have two active personal accounts", async () => {
    const { call, accountNamed } = setup();
    const people = (await call("GET", "/api/people")).data;
    const ana = people.find((p: any) => p.name === "Ana");
    const second = await call("POST", "/api/accounts", { name: "Pessoal Ana 2", type: "personal", personId: ana.id });
    expect(second.status).toBe(409);
    expect(second.data.error).toContain("já tem uma conta pessoal ativa (Pessoal Ana)");

    // Moving Bruno's account to Ana is refused too.
    const bruno = await accountNamed("Pessoal Bruno");
    expect((await call("PATCH", `/api/accounts/${bruno.id}`, { personId: ana.id })).status).toBe(409);

    // To switch: inactivate the old one, then create the new one.
    const old = await accountNamed("Pessoal Ana");
    expect((await call("PATCH", `/api/accounts/${old.id}`, { active: false })).status).toBe(200);
    const created = await call("POST", "/api/accounts", { name: "Pessoal Ana 2", type: "personal", personId: ana.id });
    expect(created.status).toBe(201);
    // Activating the old one again is refused while the new one is active.
    expect((await call("PATCH", `/api/accounts/${old.id}`, { active: true })).status).toBe(409);
  });

  test("shares 1 and 2 follow the people, not the account order", async () => {
    const { call, accountNamed } = setup();
    const people = (await call("GET", "/api/people")).data;
    const ana = people.find((p: any) => p.name === "Ana");
    // Ana switches to a new account created after Bruno's: it is still share 1.
    const old = await accountNamed("Pessoal Ana");
    await call("PATCH", `/api/accounts/${old.id}`, { active: false });
    await call("POST", "/api/accounts", { name: "Pessoal Ana novo", type: "personal", personId: ana.id });
    expect(await monthSetupError(call)).toBeNull();
    const view = (await call("GET", `/api/months/${(await call("GET", "/api/months")).data[0].id}`)).data;
    expect(view.roleNames.personal_1).toBe("Pessoal Ana novo");
    expect(view.roleNames.personal_2).toBe("Pessoal Bruno");
  });

  test("the month warns when an active person has no active personal account", async () => {
    const { call, accountNamed } = setup();
    const bruno = await accountNamed("Pessoal Bruno");
    await call("PATCH", `/api/accounts/${bruno.id}`, { active: false });
    const error = await monthSetupError(call);
    expect(error).toContain("Bruno não tem conta pessoal ativa");
  });
});

describe("one active joint, reserve and long-term account", () => {
  for (const [type, current] of [
    ["joint", "Conjunto"],
    ["emergency_reserve", "Reserva de emergência"],
  ] as const) {
    test(`a second active ${type} account is refused; switching works`, async () => {
      const { call, accountNamed } = setup();
      const second = await call("POST", "/api/accounts", { name: "Nova", type });
      expect(second.status).toBe(409);
      expect(second.data.error).toContain(`(${current})`);
      expect(second.data.error).toContain("inative a antiga");
      // An inactive one can be registered, then swapped in.
      const created = (await call("POST", "/api/accounts", { name: "Nova", type, active: false })).data;
      expect((await call("PATCH", `/api/accounts/${created.id}`, { active: true })).status).toBe(409);
      const old = await accountNamed(current);
      await call("PATCH", `/api/accounts/${old.id}`, { active: false });
      expect((await call("PATCH", `/api/accounts/${created.id}`, { active: true })).status).toBe(200);
      expect(await monthSetupError(call)).toBeNull();
    });
  }

  test("a second long-term account is refused; it is renamed instead", async () => {
    const { call } = setup();
    const res = await call("POST", "/api/accounts", { name: "Longo prazo 2", type: "long_term" });
    expect(res.status).toBe(409);
    expect(res.data.error).toContain("edite o nome dela em Caixinhas");
  });

  test("changing an account to a single-account type follows the same rule", async () => {
    const { call, accountNamed } = setup();
    const bruno = await accountNamed("Pessoal Bruno");
    expect((await call("PATCH", `/api/accounts/${bruno.id}`, { type: "joint", personId: null })).status).toBe(409);
  });
});
