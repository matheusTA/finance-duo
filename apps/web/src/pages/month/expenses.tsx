import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormDialog, useFormDialog } from "@/components/form-dialog";
import { Money } from "@/components/money";
import { MoneyField, RowActions, useRowEditor } from "@/components/row-editor";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { http } from "@/lib/http";
import { MONTH_DATA, useApiMutation } from "@/lib/queries";
import type { Expense, MonthView } from "@/lib/types";

type ExpensePatch = { estimatedAmount?: number; actualAmount?: number | null; paid?: boolean };

const expenseSchema = z.object({
  description: z.string().trim().min(1, "Descreva a conta."),
  estimatedAmount: z.number({ message: "Informe o valor." }).int().positive("Informe o valor."),
});
type ExpenseValues = z.infer<typeof expenseSchema>;

export function ExpensesCard({ view, closed }: { view: MonthView; closed: boolean }) {
  const form = useForm<ExpenseValues>({ resolver: zodResolver(expenseSchema), defaultValues: { description: "" } });
  const add = useApiMutation((data: ExpenseValues) => http.post(`/months/${view.month.id}/expenses`, data), {
    invalidate: MONTH_DATA,
    success: "Conta adicionada.",
  });
  const hasDistribution = view.distributions.length > 0;
  const dialog = useFormDialog(() => form.reset({ description: "" }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Contas fixas</CardTitle>
        {!closed && (
          <CardAction>
            <FormDialog
              triggerLabel="Adicionar conta"
              title="Adicionar conta só deste mês"
              description="Para uma conta que não se repete (ex.: IPVA). Contas de todo mês ficam em Cadastros → Contas fixas padrão."
              {...dialog}
              pending={add.isPending}
              onSubmit={form.handleSubmit((data) => add.mutate(data, { onSuccess: dialog.close }))}
            >
              <Field data-invalid={!!form.formState.errors.description}>
                <FieldLabel htmlFor="new-expense-description">Descrição</FieldLabel>
                <Input id="new-expense-description" {...form.register("description")} />
                <FieldError errors={[form.formState.errors.description]} />
              </Field>
              <MoneyField control={form.control} name="estimatedAmount" label="Valor" showLabel />
            </FormDialog>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Conta</TableHead>
              <TableHead className="text-right">Estimado</TableHead>
              <TableHead className="text-right">Valor real</TableHead>
              <TableHead className="text-right">Diferença</TableHead>
              <TableHead>Pago</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {view.expenses.map((e) => (
              <ExpenseRow key={e.id} expense={e} closed={closed} />
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>Total</TableCell>
              <TableCell className="text-right">
                <Money cents={view.calculation.fixedExpenses} />
              </TableCell>
              <TableCell colSpan={4} />
            </TableRow>
          </TableFooter>
        </Table>
        <p className="text-xs text-muted-foreground">
          {hasDistribution
            ? "Já houve distribuição neste mês: a diferença entre o valor real e o estimado entra como ajuste no próximo mês."
            : "Ainda não houve distribuição: ao lançar o valor real, ele substitui o estimado."}
        </p>
      </CardContent>
    </Card>
  );
}

const expenseRowSchema = z.object({
  estimatedAmount: z.number({ message: "Informe o valor." }).int().min(0),
  /** Null = the real amount is not known yet. */
  actualAmount: z.number().int().min(0).nullable(),
});
type ExpenseRowValues = z.infer<typeof expenseRowSchema>;

function ExpenseRow({ expense, closed }: { expense: Expense; closed: boolean }) {
  const name = expense.categoryName ?? expense.description;
  const update = useApiMutation((data: ExpensePatch) => http.patch(`/expenses/${expense.id}`, data), {
    invalidate: MONTH_DATA,
    success: "Conta salva.",
  });
  const remove = useApiMutation(() => http.delete(`/expenses/${expense.id}`), {
    invalidate: MONTH_DATA,
    success: "Conta excluída.",
  });
  const form = useForm<ExpenseRowValues>({ resolver: zodResolver(expenseRowSchema) });
  const values = { estimatedAmount: expense.estimatedAmount, actualAmount: expense.actualAmount };
  // Only the changed fields are sent, so a new real amount can still replace the estimate.
  const editor = useRowEditor(form, values, (data) => {
    const patch: ExpensePatch = {};
    if (data.estimatedAmount !== expense.estimatedAmount) patch.estimatedAmount = data.estimatedAmount;
    if (data.actualAmount !== expense.actualAmount) patch.actualAmount = data.actualAmount;
    return Object.keys(patch).length > 0 ? update.mutateAsync(patch) : Promise.resolve();
  });

  return (
    <TableRow onKeyDown={editor.onKeyDown}>
      <TableCell>
        <div className="flex items-center gap-2">
          {name}
          {expense.estimationMode === "three_month_average" && <Badge variant="secondary">média 3 meses</Badge>}
        </div>
      </TableCell>
      <TableCell className="text-right">
        {editor.editing ? (
          <MoneyField control={form.control} name="estimatedAmount" label={`Valor estimado de ${name}`} className="ml-auto w-28" />
        ) : (
          <Money cents={expense.estimatedAmount} />
        )}
      </TableCell>
      <TableCell className="text-right">
        {editor.editing ? (
          <MoneyField
            control={form.control}
            name="actualAmount"
            label={`Valor real de ${name}`}
            className="ml-auto w-28"
            nullable
            placeholder="—"
          />
        ) : expense.actualAmount === null ? (
          <span className="text-muted-foreground/50">—</span>
        ) : (
          <Money cents={expense.actualAmount} />
        )}
      </TableCell>
      <TableCell className="text-right">
        {expense.actualAmount !== null && expense.adjustment !== 0 ? (
          <span title="Entra como ajuste no próximo mês">
            <Money cents={expense.adjustment} /> <span className="text-xs text-muted-foreground">próx. mês</span>
          </span>
        ) : (
          <span className="text-muted-foreground/50">—</span>
        )}
      </TableCell>
      <TableCell>
        <Checkbox
          aria-label={`${name} pago`}
          checked={expense.paid}
          disabled={closed}
          onCheckedChange={(checked) => update.mutate({ paid: checked === true })}
        />
      </TableCell>
      <TableCell>
        {!closed && (
          <RowActions editor={editor} onRemove={() => remove.mutate()} removeTitle={`Excluir ${name} deste mês?`} />
        )}
      </TableCell>
    </TableRow>
  );
}
