import { zodResolver } from "@hookform/resolvers/zod";
import { Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ConfirmAction } from "@/components/confirm-button";
import { FormDialog, useFormDialog } from "@/components/form-dialog";
import { Money } from "@/components/money";
import { QueryState } from "@/components/query-state";
import { MoneyField } from "@/components/row-editor";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { savingsAccounts } from "@/lib/accounts";
import { formatDate, todayIso } from "@/lib/dates";
import { http } from "@/lib/http";
import { keys, MONTH_DATA, useAccounts, useApiMutation, useBalances } from "@/lib/queries";
import type { Account } from "@/lib/types";

export function BalancesTab() {
  const accounts = useAccounts();
  const savings = savingsAccounts(accounts.data);
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted-foreground">
        Informe o saldo real das contas de investimento (com rendimento), como aparece no banco. A meta da reserva e o
        quanto cada caixinha precisa por mês usam o saldo mais recente.
      </p>
      <QueryState isLoading={accounts.isLoading} error={accounts.error} />
      <div className="grid gap-5 md:grid-cols-2">
        {savings.map((a) => (
          <BalanceCard key={a.id} account={a} />
        ))}
      </div>
    </div>
  );
}

const balanceSchema = z.object({
  date: z.string().min(1, "Informe a data."),
  balance: z.number({ message: "Informe o saldo." }).int(),
});
type BalanceValues = z.infer<typeof balanceSchema>;

function BalanceCard({ account }: { account: Account }) {
  const balances = useBalances(account.id);
  const invalidate = [keys.accounts, keys.balances(account.id), ...MONTH_DATA];
  const form = useForm<BalanceValues>({ resolver: zodResolver(balanceSchema), defaultValues: { date: todayIso() } });
  const add = useApiMutation((data: BalanceValues) => http.post(`/accounts/${account.id}/balances`, data), {
    invalidate,
    success: "Saldo informado.",
  });
  const remove = useApiMutation((id: number) => http.delete(`/balances/${id}`), { invalidate });
  const dialog = useFormDialog(() => form.reset({ date: todayIso() }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{account.name}</CardTitle>
        <CardAction>
          <FormDialog
            triggerLabel="Informar saldo"
            title={`Informar saldo: ${account.name}`}
            description="O saldo real que aparece no banco nesta data, com rendimento."
            submitLabel="Informar"
            {...dialog}
            pending={add.isPending}
            onSubmit={form.handleSubmit((data) => add.mutate(data, { onSuccess: dialog.close }))}
          >
            <MoneyField control={form.control} name="balance" label="Saldo" showLabel />
            <Field data-invalid={!!form.formState.errors.date}>
              <FieldLabel htmlFor={`balance-date-${account.id}`}>Data</FieldLabel>
              <Input id={`balance-date-${account.id}`} type="date" {...form.register("date")} />
              <FieldError errors={[form.formState.errors.date]} />
            </Field>
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-sm text-muted-foreground">Saldo atual</p>
          <p className="text-2xl font-semibold">
            {account.lastBalance === null ? "—" : <Money cents={account.lastBalance} />}
          </p>
          {account.lastBalanceDate && (
            <p className="text-xs text-muted-foreground">em {formatDate(account.lastBalanceDate)}</p>
          )}
        </div>
        {balances.data && balances.data.length > 0 && (
          <ul className="space-y-1 text-sm">
            {balances.data.map((b) => (
              <li key={b.id} className="flex items-center justify-between border-t pt-1">
                <span className="text-muted-foreground">{formatDate(b.date)}</span>
                <span className="flex items-center gap-1">
                  <Money cents={b.balance} />
                  <ConfirmAction
                    title="Remover este saldo?"
                    confirmLabel="Remover"
                    destructive
                    onConfirm={() => remove.mutate(b.id)}
                  >
                    <Button variant="ghost" size="icon-xs" title="Remover" aria-label="Remover saldo">
                      <Trash2 />
                    </Button>
                  </ConfirmAction>
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
