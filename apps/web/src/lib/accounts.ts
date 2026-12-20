import type { Account } from "./types";

/** Reserve, then goals by priority, then long term: the order the investment flows. */
const SAVINGS_ORDER: Partial<Record<Account["type"], number>> = { emergency_reserve: 0, goal: 1, long_term: 2 };

/** Investment accounts (reserve, goals, long term) in the order the money flows. */
export function savingsAccounts(accounts: Account[] | undefined): Account[] {
  return (accounts ?? [])
    .filter((a) => SAVINGS_ORDER[a.type] !== undefined)
    .sort((a, b) => SAVINGS_ORDER[a.type]! - SAVINGS_ORDER[b.type]! || a.priority - b.priority || a.id - b.id);
}
