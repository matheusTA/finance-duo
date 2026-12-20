import { resolve } from "node:path";

/** Repository root (apps/api/src -> ../../..). */
export const ROOT_DIR = resolve(import.meta.dir, "../../..");
export const DATA_DIR = resolve(ROOT_DIR, "data");
export const DB_FILE = resolve(DATA_DIR, "finance.db");
export const MIGRATIONS_DIR = resolve(ROOT_DIR, "apps/api/drizzle");
export const WEB_DIST_DIR = resolve(ROOT_DIR, "apps/web/dist");
