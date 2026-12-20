import { type QueryKey, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage, http } from "./http";
import type {
  Account,
  AccountBalance,
  Category,
  GoalList,
  History,
  MonthRow,
  MonthView,
  Person,
  RuleSet,
} from "./types";

/** Query keys, one per resource. Prefixes are used for invalidation. */
export const keys = {
  people: ["people"] as const,
  accounts: ["accounts"] as const,
  /** Under "accounts" so every account change refreshes it. */
  goals: ["accounts", "goals"] as const,
  balances: (accountId: number) => ["accounts", accountId, "balances"] as const,
  categories: ["categories"] as const,
  rules: ["rules"] as const,
  months: ["months"] as const,
  month: (id: number) => ["months", id] as const,
  currentMonth: ["months", "current"] as const,
  history: (year: number) => ["history", year] as const,
};

const fetcher = <T>(url: string) => async () => (await http.get<T>(url)).data;

export const usePeople = () => useQuery({ queryKey: keys.people, queryFn: fetcher<Person[]>("/people") });
export const useAccounts = () => useQuery({ queryKey: keys.accounts, queryFn: fetcher<Account[]>("/accounts") });
export const useGoals = () => useQuery({ queryKey: keys.goals, queryFn: fetcher<GoalList>("/goals") });
export const useBalances = (accountId: number) =>
  useQuery({ queryKey: keys.balances(accountId), queryFn: fetcher<AccountBalance[]>(`/accounts/${accountId}/balances`) });
export const useCategories = () =>
  useQuery({ queryKey: keys.categories, queryFn: fetcher<Category[]>("/categories") });
export const useRules = () => useQuery({ queryKey: keys.rules, queryFn: fetcher<RuleSet[]>("/rules") });
export const useMonths = () => useQuery({ queryKey: keys.months, queryFn: fetcher<MonthRow[]>("/months") });
export const useMonthView = (id: number | null | undefined) =>
  useQuery({ queryKey: keys.month(id ?? 0), queryFn: fetcher<MonthView>(`/months/${id}`), enabled: !!id });
export const useCurrentMonth = () =>
  useQuery({
    queryKey: keys.currentMonth,
    queryFn: fetcher<{ year: number; month: number; id: number | null }>("/months/current"),
  });
export const useHistory = (year: number) =>
  useQuery({ queryKey: keys.history(year), queryFn: fetcher<History>(`/history?year=${year}`) });

/** Everything that depends on month data (views, lists, history). */
export const MONTH_DATA: QueryKey[] = [keys.months, ["history"]];

/**
 * Mutation that shows the API error as a toast and refreshes the given
 * queries (by key prefix) when it settles.
 */
export function useApiMutation<TVars = void>(
  fn: (vars: TVars) => Promise<unknown>,
  options: { invalidate: QueryKey[]; success?: string; onSuccess?: () => void },
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      options.onSuccess?.();
      if (options.success) toast.success(options.success);
    },
    onError: (error) => toast.error(errorMessage(error)),
    onSettled: () =>
      Promise.all(options.invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}
