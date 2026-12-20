import type { Context } from "hono";
import { z } from "zod";
import { HttpError } from "../errors";

export const cents = z.number().int();
export const positiveCents = z.number().int().min(0);
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use AAAA-MM-DD).");
export const id = z.coerce.number().int().positive();

/** Parses the JSON body with a zod schema; invalid input becomes a 400. */
export async function parseBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  const body = await c.req.json().catch(() => {
    throw new HttpError(400, "Corpo da requisição inválido.");
  });
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
  }
  return parsed.data;
}

export function paramId(c: Context, name = "id"): number {
  const parsed = id.safeParse(c.req.param(name));
  if (!parsed.success) throw new HttpError(400, "Identificador inválido.");
  return parsed.data;
}
