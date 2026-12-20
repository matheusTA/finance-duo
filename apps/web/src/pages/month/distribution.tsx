import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ConfirmAction } from "@/components/confirm-button";
import { Money } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, todayIso } from "@/lib/dates";
import { http } from "@/lib/http";
import { MONTH_DATA, useApiMutation } from "@/lib/queries";
import type { MonthView } from "@/lib/types";

export const SOURCE_LABEL = { surplus: "Sobra", extra: "Renda extra" };

const distributionSchema = z.object({
  date: z.string().min(1, "Informe a data."),
  note: z.string().trim(),
});
type DistributionValues = z.infer<typeof distributionSchema>;

/** Pending transfers and the form to confirm them as a distribution step. */
export function DistributionForm({ view, closed }: { view: MonthView; closed: boolean }) {
  const form = useForm<DistributionValues>({
    resolver: zodResolver(distributionSchema),
    defaultValues: { date: todayIso(), note: "" },
  });
  const confirm = useApiMutation(
    (data: DistributionValues) =>
      http.post(`/months/${view.month.id}/distributions`, { date: data.date, note: data.note || null }),
    { invalidate: MONTH_DATA, success: "Transferências confirmadas." },
  );

  return (
    <form
      className="space-y-3"
      onSubmit={form.handleSubmit((data) =>
        confirm.mutate(data, { onSuccess: () => form.reset({ ...data, note: "" }) }),
      )}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Conta</TableHead>
            <TableHead>Origem</TableHead>
            <TableHead className="text-right">Transferir</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {view.pending.map((l) => (
            <TableRow key={`${l.account}-${l.source}`}>
              <TableCell>{l.accountName}</TableCell>
              <TableCell className="text-muted-foreground">{SOURCE_LABEL[l.source]}</TableCell>
              <TableCell className="text-right font-medium">
                <Money cents={l.amount} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-start gap-2">
        <Field className="w-40" data-invalid={!!form.formState.errors.date}>
          <Input type="date" aria-label="Data das transferências" {...form.register("date")} />
          <FieldError errors={[form.formState.errors.date]} />
        </Field>
        <Input className="flex-1" placeholder="Observação (opcional)" {...form.register("note")} />
        <Button type="submit" disabled={closed || confirm.isPending}>
          Confirmar transferências
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Faça as transferências no banco e confirme aqui. Quando entrar outra renda, o sistema mostra só a diferença.
      </p>
    </form>
  );
}

/** Distribution steps already confirmed this month. */
export function DistributionSteps({ view, closed }: { view: MonthView; closed: boolean }) {
  const remove = useApiMutation((distributionId: number) => http.delete(`/distributions/${distributionId}`), {
    invalidate: MONTH_DATA,
    success: "Distribuição removida.",
  });
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium text-muted-foreground">Já confirmadas</h3>
      {view.distributions.map((d) => (
        <div key={d.id} className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
          <div className="flex items-center justify-between">
            <span className="font-medium">
              {formatDate(d.date)}
              {d.note ? ` · ${d.note}` : ""}
            </span>
            {!closed && (
              <ConfirmAction
                title="Remover esta distribuição?"
                description="Use só se ela foi confirmada por engano. Os valores voltam a aparecer como a transferir."
                confirmLabel="Remover"
                destructive
                onConfirm={() => remove.mutate(d.id)}
              >
                <Button variant="ghost" size="sm" className="text-destructive">
                  Remover
                </Button>
              </ConfirmAction>
            )}
          </div>
          <ul className="mt-1 space-y-0.5">
            {d.items.map((it) => (
              <li key={it.id} className="flex justify-between text-muted-foreground">
                <span>
                  {it.accountName} <span className="text-xs">({SOURCE_LABEL[it.source]})</span>
                </span>
                <Money cents={it.amount} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
