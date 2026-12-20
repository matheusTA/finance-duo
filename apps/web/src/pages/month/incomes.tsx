import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { FormDialog, useFormDialog } from "@/components/form-dialog";
import { Money } from "@/components/money";
import { MoneyField, RowActions, useRowEditor } from "@/components/row-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, todayIso } from "@/lib/dates";
import { http } from "@/lib/http";
import { MONTH_DATA, useApiMutation } from "@/lib/queries";
import type { Income, MonthView } from "@/lib/types";

export function IncomesCard({ view, closed }: { view: MonthView; closed: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Rendas</CardTitle>
        {!closed && (
          <CardAction>
            <AddIncomeDialog view={view} />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Pessoa</TableHead>
              <TableHead>Descrição</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead>Recebida em</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {view.incomes.map((i) => (
              <IncomeRow key={i.id} income={i} closed={closed} />
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

const incomeRowSchema = z.object({
  amount: z.number({ message: "Informe o valor." }).int().min(0),
  /** Empty = not received yet. */
  receivedOn: z.string(),
});
type IncomeRowValues = z.infer<typeof incomeRowSchema>;

function IncomeRow({ income, closed }: { income: Income; closed: boolean }) {
  const update = useApiMutation(
    (data: { amount?: number; receivedOn?: string | null }) => http.patch(`/incomes/${income.id}`, data),
    { invalidate: MONTH_DATA, success: "Renda salva." },
  );
  const remove = useApiMutation(() => http.delete(`/incomes/${income.id}`), {
    invalidate: MONTH_DATA,
    success: "Renda excluída.",
  });
  const form = useForm<IncomeRowValues>({ resolver: zodResolver(incomeRowSchema) });
  // A date is suggested (today) when editing an income not received yet; clear it to keep it pending.
  const values = { amount: income.amount, receivedOn: income.receivedOn ?? todayIso() };
  const editor = useRowEditor(form, values, (data) =>
    update.mutateAsync({ amount: data.amount, receivedOn: data.receivedOn || null }),
  );

  return (
    <TableRow onKeyDown={editor.onKeyDown}>
      <TableCell>{income.personName}</TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          {income.categoryName ?? income.description}
          {income.type === "extra" && <Badge variant="outline">Extra</Badge>}
        </div>
      </TableCell>
      <TableCell className="text-right">
        {editor.editing ? (
          <MoneyField control={form.control} name="amount" label="Valor da renda" className="ml-auto w-32" />
        ) : (
          <Money cents={income.amount} />
        )}
      </TableCell>
      <TableCell>
        {editor.editing ? (
          <Input type="date" className="w-40" aria-label="Data de recebimento" {...form.register("receivedOn")} />
        ) : income.receivedOn ? (
          formatDate(income.receivedOn)
        ) : closed ? (
          <span className="text-muted-foreground">não recebida</span>
        ) : (
          <Button variant="outline" size="sm" onClick={() => update.mutate({ receivedOn: todayIso() })}>
            Recebi hoje
          </Button>
        )}
      </TableCell>
      <TableCell>
        {!closed && (
          <RowActions editor={editor} onRemove={() => remove.mutate()} removeTitle="Excluir esta renda deste mês?" />
        )}
      </TableCell>
    </TableRow>
  );
}

const incomeSchema = z.object({
  type: z.enum(["extra", "salary"]),
  personId: z.string().min(1, "Escolha a pessoa."),
  description: z.string().trim().min(1, "Descreva a renda."),
  amount: z.number({ message: "Informe o valor." }).int().positive("Informe o valor."),
  receivedOn: z.string(),
});
type IncomeValues = z.infer<typeof incomeSchema>;

function AddIncomeDialog({ view }: { view: MonthView }) {
  const defaults: Partial<IncomeValues> = {
    type: "extra",
    personId: String(view.people[0]?.id ?? ""),
    description: "",
    receivedOn: todayIso(),
  };
  const form = useForm<IncomeValues>({ resolver: zodResolver(incomeSchema), defaultValues: defaults });
  const add = useApiMutation(
    (data: IncomeValues) =>
      http.post(`/months/${view.month.id}/incomes`, {
        ...data,
        personId: Number(data.personId),
        receivedOn: data.receivedOn || null,
      }),
    { invalidate: MONTH_DATA, success: "Renda adicionada." },
  );
  const dialog = useFormDialog(() => form.reset(defaults));

  return (
    <FormDialog
      triggerLabel="Adicionar renda"
      title="Adicionar renda"
      {...dialog}
      pending={add.isPending}
      onSubmit={form.handleSubmit((data) => add.mutate(data, { onSuccess: dialog.close }))}
    >
      <Controller
        control={form.control}
        name="type"
        render={({ field }) => (
          <Field>
            <FieldLabel>Tipo</FieldLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="extra">Renda extra (PLR, IR, 13º, férias)</SelectItem>
                <SelectItem value="salary">Salário</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="personId"
        render={({ field, fieldState }) => (
          <Field data-invalid={fieldState.invalid}>
            <FieldLabel>Pessoa</FieldLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Escolha" />
              </SelectTrigger>
              <SelectContent>
                {view.people.map((p) => (
                  <SelectItem key={p.id} value={String(p.id)}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError errors={[fieldState.error]} />
          </Field>
        )}
      />
      <Field data-invalid={!!form.formState.errors.description}>
        <FieldLabel htmlFor="income-description">Descrição</FieldLabel>
        <Input id="income-description" placeholder="Ex.: PLR, 13º" {...form.register("description")} />
        <FieldError errors={[form.formState.errors.description]} />
      </Field>
      <MoneyField control={form.control} name="amount" label="Valor" showLabel />
      <Field>
        <FieldLabel htmlFor="income-received">Recebida em (vazio = ainda não recebida)</FieldLabel>
        <Input id="income-received" type="date" {...form.register("receivedOn")} />
      </Field>
    </FormDialog>
  );
}
