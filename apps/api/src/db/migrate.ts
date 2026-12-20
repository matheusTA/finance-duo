import { DB_FILE } from "../paths";
import { createDatabase } from "./client";

const file = process.env.FINANCE_DB_FILE ?? DB_FILE;
createDatabase(file);
console.log(`Migrations applied to ${file}`);
