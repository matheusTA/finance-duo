import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Money, MoneyInput } from "@/components/money";
import { QueryState } from "@/components/query-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { monthLabel, parseMonthKey, todayIso } from "@/lib/dates";
import { http } from "@/lib/http";
import { keys, MONTH_DATA, useApiMutation, useRules } from "@/lib/queries";
import type { RuleSet } from "@/lib/types";

const cents = z.number({ message: "Informe o valor." }).int().min(0);
const pct = z.number({ message: "Informe a porcentagem." }).int().min(0).max(100);

const ruleSchema = z.object({
  investmentBase: cents,
  surplusThreshold: cents,
  investmentPctAboveThreshold: pct,
  shareFloor: cents,
  extraIncomeInvestmentPct: pct,
  reserveTargetMonths: z.number({ message: "Informe os meses." }).int().min(0).max(24),
  effectiveMonth: z.string().regex(/^\d{4}-\d{2}$/, "Escolha o mês."),
});
type RuleValues = z.infer<typeof ruleSchema>;

export function RulesTab() {
  const rules = useRules();
  const latest = rules.data?.[0];
  if (!latest) return <QueryState isLoading={rules.isLoading} error={rules.error} />;

  return (
    <div className="space-y-5">
      <RuleForm key={latest.id} base={latest} />
      <Card>
        <CardHeader>
          <CardTitle>Versões</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vale a partir de</TableHead>
                <TableHead className="text-right">Investimento base</TableHead>
                <TableHead className="text-right">Sobra de referência</TableHead>
                <TableHead className="text-right">% do excedente</TableHead>
                <TableHead className="text-right">Mínimo por parte</TableHead>
                <TableHead className="text-right">% renda extra</TableHead>
                <TableHead className="text-right">Meta reserva</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rules.data?.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{monthLabel(parseMonthKey(r.effectiveFrom.slice(0, 7)) ?? { year: 0, month: 1 })}</TableCell>
                  <TableCell className="text-right">
                    <Money cents={r.investmentBase} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Money cents={r.surplusThreshold} />
                  </TableCell>
                  <TableCell className="text-right">{r.investmentPctAboveThreshold}%</TableCell>
                  <TableCell className="text-right">
                    <Money cents={r.shareFloor} />
                  </TableCell>
                  <TableCell className="text-right">{r.extraIncomeInvestmentPct}%</TableCell>
                  <TableCell className="text-right">{r.reserveTargetMonths} meses</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function RuleForm({ base }: { base: RuleSet }) {
  const form = useForm<RuleValues>({
    resolver: zodResolver(ruleSchema),
    defaultValues: {
      investmentBase: base.investmentBase,
      surplusThreshold: base.surplusThreshold,
      investmentPctAboveThreshold: base.investmentPctAboveThreshold,
      shareFloor: base.shareFloor,
      extraIncomeInvestmentPct: base.extraIncomeInvestmentPct,
      reserveTargetMonths: base.reserveTargetMonths,
      effectiveMonth: todayIso().slice(0, 7),
    },
  });
  const save = useApiMutation(
    ({ effectiveMonth, ...values }: RuleValues) => http.post("/rules", { ...values, effectiveFrom: `${effectiveMonth}-01` }),
    { invalidate: [keys.rules, ...MONTH_DATA], success: "Nova versão salva. Meses abertos a partir da data passam a usá-la." },
  );

  const moneyField = (name: "investmentBase" | "surplusThreshold" | "shareFloor", label: string) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field, fieldState }) => (
        <Field orientation="horizontal" data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={name} className="flex-1">
            {label}
          </FieldLabel>
          <div>
            <MoneyInput
              id={name}
              className="w-36"
              value={field.value ?? null}
              onValueChange={(v) => field.onChange(v ?? undefined)}
              onBlur={field.onBlur}
            />
            <FieldError errors={[fieldState.error]} />
          </div>
        </Field>
      )}
    />
  );

  const numberField = (
    name: "investmentPctAboveThreshold" | "extraIncomeInvestmentPct" | "reserveTargetMonths",
    label: string,
    suffix: string,
  ) => (
    <Field orientation="horizontal" data-invalid={!!form.formState.errors[name]}>
      <FieldLabel htmlFor={name} className="flex-1">
        {label}
      </FieldLabel>
      <div>
        <div className="flex items-center gap-2">
          <Input id={name} type="number" className="w-24 text-right" {...form.register(name, { valueAsNumber: true })} />
          <span className="w-10 text-sm text-muted-foreground">{suffix}</span>
        </div>
        <FieldError errors={[form.formState.errors[name]]} />
      </div>
    </Field>
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Regras de distribuição</CardTitle>
        <CardDescription>
          Salvar cria uma nova versão. Meses fechados continuam com a regra da época; meses abertos a partir da data
          escolhida passam a usar a nova.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="max-w-xl" onSubmit={form.handleSubmit((data) => save.mutate(data))}>
          <FieldGroup>
            {moneyField("investmentBase", "Investimento base")}
            {moneyField("surplusThreshold", "Sobra de referência")}
            {numberField("investmentPctAboveThreshold", "Parte do que passar da referência que vai para investimento", "%")}
            {moneyField("shareFloor", "Mínimo garantido em cada parte")}
            {numberField("extraIncomeInvestmentPct", "Parte da renda extra que vai para investimento", "%")}
            {numberField("reserveTargetMonths", "Meta da reserva (meses de contas fixas)", "meses")}
            <Field orientation="horizontal" data-invalid={!!form.formState.errors.effectiveMonth}>
              <FieldLabel htmlFor="effectiveMonth" className="flex-1">
                Vale a partir de
              </FieldLabel>
              <div>
                <Input id="effectiveMonth" type="month" className="w-44" {...form.register("effectiveMonth")} />
                <FieldError errors={[form.formState.errors.effectiveMonth]} />
              </div>
            </Field>
            <div>
              <Button type="submit" disabled={save.isPending}>
                Salvar nova versão
              </Button>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
