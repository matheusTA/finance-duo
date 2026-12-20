import { useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ConfirmAction } from "@/components/confirm-button";
import { Money } from "@/components/money";
import { Notice } from "@/components/notice";
import { QueryState } from "@/components/query-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { addMonths, currentYearMonth, monthKey, monthLabel, parseMonthKey, shortMonthLabel } from "@/lib/dates";
import { http } from "@/lib/http";
import { keys, MONTH_DATA, useApiMutation, useMonths, useMonthView } from "@/lib/queries";
import type { AccountRole, InvestmentDestination, MonthRow, MonthView } from "@/lib/types";
import { DistributionForm, DistributionSteps } from "./month/distribution";
import { ExpensesCard } from "./month/expenses";
import { IncomesCard } from "./month/incomes";
import { GoalsNotice, ReserveNotice } from "./month/reserve-notice";

export function MonthPage() {
  const { key = "" } = useParams();
  const ym = parseMonthKey(key) ?? currentYearMonth();
  const months = useMonths();
  const found = months.data?.find((m) => m.year === ym.year && m.month === ym.month);
  const open = useApiMutation(() => http.post("/months", ym), { invalidate: MONTH_DATA, success: "Mês aberto." });
  const previous = addMonths(ym, -1);
  const next = addMonths(ym, 1);

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link to={`/mes/${monthKey(previous)}`}>
            <ChevronLeft /> {shortMonthLabel(previous)}
          </Link>
        </Button>
        <h1 className="text-2xl font-semibold">{monthLabel(ym)}</h1>
        <Button variant="ghost" size="sm" asChild>
          <Link to={`/mes/${monthKey(next)}`}>
            {shortMonthLabel(next)} <ChevronRight />
          </Link>
        </Button>
      </div>
      <QueryState isLoading={months.isLoading} error={months.error} />
      {months.data && !found && (
        <Card>
          <CardContent className="flex items-center justify-between gap-4">
            <p className="text-muted-foreground">
              Este mês ainda não foi aberto. Ao abrir, as rendas e as contas fixas são preenchidas com os valores
              padrão (a luz pela média dos últimos 3 meses) e os ajustes do mês anterior entram automaticamente.
            </p>
            <Button onClick={() => open.mutate()} disabled={open.isPending}>
              Abrir {monthLabel(ym).toLowerCase()}
            </Button>
          </CardContent>
        </Card>
      )}
      {found && <MonthContent id={found.id} />}
    </div>
  );
}

function MonthContent({ id }: { id: number }) {
  const { data: view, isLoading, error } = useMonthView(id);
  const setStatus = useApiMutation((status: "open" | "closed") => http.patch(`/months/${id}`, { status }), {
    invalidate: MONTH_DATA,
  });
  const queryClient = useQueryClient();
  // Drop the month from the cache first, so its view is not fetched again (404) while unmounting.
  const remove = useApiMutation(() => http.delete(`/months/${id}`), {
    invalidate: [["history"], keys.currentMonth],
    success: "Mês excluído.",
    onSuccess: () => {
      queryClient.setQueryData<MonthRow[]>(keys.months, (rows) => rows?.filter((m) => m.id !== id));
      queryClient.removeQueries({ queryKey: keys.month(id), exact: true });
    },
  });

  if (!view) return <QueryState isLoading={isLoading} error={error} />;

  const closed = view.month.status === "closed";
  const c = view.calculation;
  const name = (role: AccountRole) => view.roleNames?.[role] ?? role;
  const notReceived = view.incomes.filter((i) => i.receivedOn === null);
  const overTransferred = view.pending.some((l) => l.amount < 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Badge variant={closed ? "secondary" : "default"}>{closed ? "Fechado" : "Aberto"}</Badge>
          <span className="text-sm text-muted-foreground">
            {view.distributions.length} distribuição(ões) confirmada(s)
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!closed && (
            <ConfirmAction
              title={`Excluir ${monthLabel(view.month).toLowerCase()}?`}
              description="Apaga o mês inteiro: rendas, contas, ajustes e distribuições confirmadas. Não dá para desfazer. Não mexe nos cadastros nem nos saldos informados. Se o mês seguinte já tiver ajustes vindos deste, exclua o seguinte antes."
              confirmLabel="Excluir mês"
              destructive
              onConfirm={() => remove.mutate()}
            >
              <Button variant="ghost" className="text-destructive hover:text-destructive">
                <Trash2 /> Excluir mês
              </Button>
            </ConfirmAction>
          )}
          {closed ? (
            <Button variant="outline" onClick={() => setStatus.mutate("open")}>
              Reabrir mês
            </Button>
          ) : view.pending.length > 0 ? (
            <ConfirmAction
              title="Fechar o mês?"
              description="Ainda há valores a transferir. Um mês fechado não aceita alterações até ser reaberto."
              confirmLabel="Fechar mês"
              onConfirm={() => setStatus.mutate("closed")}
            >
              <Button variant="outline">Fechar mês</Button>
            </ConfirmAction>
          ) : (
            <Button variant="outline" onClick={() => setStatus.mutate("closed")}>
              Fechar mês
            </Button>
          )}
        </div>
      </div>

      {view.setupError && <Notice tone="error">{view.setupError}</Notice>}

      {/* Tables take the full width; the summary sits below them, beside them only on very wide screens. */}
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_400px] 2xl:items-start">
        <div className="min-w-0 space-y-5">
          <IncomesCard view={view} closed={closed} />
          <ExpensesCard view={view} closed={closed} />
          {view.adjustments.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Ajustes vindos do mês anterior</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1 text-sm">
                  {view.adjustments.map((a) => (
                    <li key={a.id} className="flex justify-between gap-4">
                      <span>
                        {a.description} de {shortMonthLabel({ year: a.sourceYear, month: a.sourceMonth })}: estimado{" "}
                        <Money cents={a.estimatedAmount} />, real <Money cents={a.actualAmount ?? 0} />
                      </span>
                      <span className="font-medium">
                        {a.amount > 0 ? "−" : "+"} <Money cents={Math.abs(a.amount)} />
                      </span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="grid gap-5 lg:grid-cols-2 lg:items-start 2xl:sticky 2xl:top-6 2xl:grid-cols-1">
          <Card>
            <CardHeader>
              <CardTitle>Cálculo do mês</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="space-y-1 text-sm">
                <Row label="Rendas de salário recebidas" cents={c.salaryIncome} />
                <Row label="(−) Contas fixas" cents={-c.fixedExpenses} />
                {c.adjustments !== 0 && <Row label="(−) Ajustes do mês anterior" cents={-c.adjustments} />}
                <Row label="(=) Sobra" cents={c.surplus} strong />
                <Separator className="my-2" />
                <Row label="Investimento" cents={c.investment} strong />
                <DestinationRows view={view} destination={c.surplusDestination} />
                <Row label={name("personal_1")} cents={c.shares.personal1} />
                <Row label={name("personal_2")} cents={c.shares.personal2} />
                <Row label={name("joint")} cents={c.shares.joint} />
                {c.extraIncome > 0 && (
                  <>
                    <Separator className="my-2" />
                    <Row label="Renda extra recebida" cents={c.extraIncome} strong />
                    <Row label={`→ Investimento (${view.rules.extraIncomeInvestmentPct}%)`} cents={c.extraInvestment} />
                    <DestinationRows view={view} destination={c.extraDestination} />
                    <Row label={`→ ${name("personal_1")}`} cents={c.extraShares.personal1} />
                    <Row label={`→ ${name("personal_2")}`} cents={c.extraShares.personal2} />
                    <Row label={`→ ${name("joint")}`} cents={c.extraShares.joint} />
                  </>
                )}
              </dl>
              {notReceived.length > 0 && (
                <Notice tone="info">
                  Ainda não recebida(s): {notReceived.map((i) => i.categoryName ?? i.description).join(", ")}. O
                  cálculo usa só as rendas já recebidas.
                </Notice>
              )}
              {c.deficit > 0 && (
                <Notice tone="warning">
                  As contas passam a renda recebida em <Money cents={c.deficit} />. Nada da sobra é distribuído.
                </Notice>
              )}
              <ReserveNotice view={view} />
              <GoalsNotice view={view} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Transferências</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {view.pending.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nada a transferir agora.</p>
              ) : (
                <DistributionForm view={view} closed={closed} />
              )}
              {overTransferred && (
                <Notice tone="warning">
                  Algumas contas receberam mais do que o mês precisa agora (valores negativos). Ao confirmar, a
                  diferença fica registrada como devolução.
                </Notice>
              )}
              {view.distributions.length > 0 && <DistributionSteps view={view} closed={closed} />}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/**
 * Where an investment went: reserve, each goal in priority order (with what it
 * needed when it got less) and long term. Goals that got nothing and needed
 * nothing are left out.
 */
function DestinationRows({ view, destination }: { view: MonthView; destination: InvestmentDestination }) {
  const name = (role: AccountRole) => view.roleNames?.[role] ?? role;
  const needOf = (goalId: number) => view.calculation.goalNeeds.find((n) => n.goalId === goalId)?.amount ?? 0;
  return (
    <>
      <Row label={`→ ${name("emergency_reserve")}`} cents={destination.emergencyReserve} sub />
      {destination.goals.map((g) => {
        const goal = view.goals.find((x) => x.accountId === g.goalId);
        const need = needOf(g.goalId);
        if (g.amount === 0 && need === 0) return null;
        return (
          <Row
            key={g.goalId}
            label={`→ ${goal?.name ?? "Caixinha"}`}
            hint={g.amount < need && view.month.status === "open" ? <>precisa <Money cents={need} /></> : undefined}
            cents={g.amount}
            sub
          />
        );
      })}
      <Row label={`→ ${name("long_term")}`} cents={destination.longTerm} sub />
    </>
  );
}

function Row({
  label,
  cents,
  strong,
  sub,
  hint,
}: {
  label: string;
  cents: number;
  strong?: boolean;
  sub?: boolean;
  hint?: ReactNode;
}) {
  return (
    <div className={`flex justify-between gap-2 ${strong ? "font-semibold" : ""} ${sub ? "pl-4 text-muted-foreground" : ""}`}>
      <dt>
        {label}
        {hint && <span className="ml-1 text-xs">({hint})</span>}
      </dt>
      <dd>
        <Money cents={cents} />
      </dd>
    </div>
  );
}
