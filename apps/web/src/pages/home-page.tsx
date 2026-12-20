import { Link } from "react-router";
import { Money } from "@/components/money";
import { ProgressBar, progressPct } from "@/components/progress-bar";
import { QueryState } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { savingsAccounts } from "@/lib/accounts";
import { formatDate, monthKey, monthLabel } from "@/lib/dates";
import { useAccounts, useCurrentMonth, useMonthView } from "@/lib/queries";

export function HomePage() {
  const current = useCurrentMonth();
  const accounts = useAccounts();
  const view = useMonthView(current.data?.id);
  const savings = savingsAccounts(accounts.data).filter((a) => a.active);

  if (!current.data) return <QueryState isLoading={current.isLoading} error={current.error} />;
  const ym = current.data;
  const pending = view.data?.pending.reduce((sum, l) => sum + l.amount, 0) ?? 0;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">Olá! 👋</h1>
      <Card>
        <CardHeader>
          <CardTitle>{monthLabel(ym)}</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-4">
          {ym.id === null ? (
            <p className="text-muted-foreground">O mês atual ainda não foi aberto.</p>
          ) : (
            <div className="text-sm text-muted-foreground">
              {view.data && (
                <>
                  <p>
                    Sobra até agora: <Money cents={view.data.calculation.surplus} className="font-semibold text-foreground" />
                  </p>
                  <p>
                    {pending !== 0 ? (
                      <>
                        A transferir: <Money cents={pending} className="font-semibold text-foreground" />
                      </>
                    ) : (
                      "Nada a transferir agora."
                    )}
                  </p>
                </>
              )}
            </div>
          )}
          <Button asChild>
            <Link to={`/mes/${monthKey(ym)}`}>{ym.id === null ? `Ir para ${monthLabel(ym).toLowerCase()}` : "Abrir o mês"}</Link>
          </Button>
        </CardContent>
      </Card>
      {savings && savings.length > 0 && (
        <div className="grid gap-5 md:grid-cols-2">
          {savings.map((a) => (
            <Card key={a.id}>
              <CardHeader>
                <CardTitle>{a.name}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-semibold">{a.lastBalance === null ? "—" : <Money cents={a.lastBalance} />}</p>
                {a.type === "goal" && a.targetAmount !== null && (
                  <div className="my-2 space-y-1">
                    <ProgressBar value={progressPct(a.lastBalance, a.targetAmount)} />
                    <p className="text-xs text-muted-foreground">
                      {progressPct(a.lastBalance, a.targetAmount)}% de <Money cents={a.targetAmount} /> até{" "}
                      {formatDate(a.targetDate)}
                    </p>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  {a.lastBalanceDate ? `Saldo informado em ${formatDate(a.lastBalanceDate)}` : "Saldo ainda não informado"}
                  {" · "}
                  <Link className="underline" to="/cadastros/saldos">
                    atualizar
                  </Link>
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
