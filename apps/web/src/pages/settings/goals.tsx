import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { zodResolver } from "@hookform/resolvers/zod";
import { GripVertical, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import { type UseFormReturn, useForm } from "react-hook-form";
import { Link } from "react-router";
import { z } from "zod";
import { ActiveToggle } from "@/components/active-badge";
import { FormDialog, useFormDialog } from "@/components/form-dialog";
import { Money } from "@/components/money";
import { ProgressBar, progressPct } from "@/components/progress-bar";
import { QueryState } from "@/components/query-state";
import { MoneyField, RowActions, useRowEditor } from "@/components/row-editor";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/dates";
import { http } from "@/lib/http";
import { keys, MONTH_DATA, useApiMutation, useGoals } from "@/lib/queries";
import type { Goal, GoalList } from "@/lib/types";
import { cn } from "@/lib/utils";

const goalSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome."),
  targetAmount: z.number({ message: "Informe o valor da meta." }).int().min(1, "Informe o valor da meta."),
  targetDate: z.string().min(1, "Informe a data limite."),
});
type GoalValues = z.infer<typeof goalSchema>;
const GOAL_DATA = [keys.accounts, ...MONTH_DATA];

/** Cadastros → Caixinhas: goals funded by priority after the emergency reserve. */
export function GoalsTab() {
  const goals = useGoals();
  const list = goals.data?.goals ?? [];

  // Local order so a dropped row stays in place while the new priority is saved.
  const [order, setOrder] = useState<number[]>([]);
  const listKey = list.map((g) => g.id).join(",");
  useEffect(() => setOrder(listKey ? listKey.split(",").map(Number) : []), [listKey]);
  const rows = order.map((id) => list.find((g) => g.id === id)).filter((g): g is Goal => !!g);

  const reorder = useApiMutation((ids: number[]) => http.put("/goals/order", { ids }), {
    invalidate: GOAL_DATA,
    success: "Prioridade salva.",
  });
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const next = arrayMove(order, order.indexOf(Number(active.id)), order.indexOf(Number(over.id)));
    setOrder(next);
    reorder.mutate(next);
  };

  const form = useForm<GoalValues>({ resolver: zodResolver(goalSchema), defaultValues: { name: "", targetDate: "" } });
  const add = useApiMutation((data: GoalValues) => http.post("/accounts", { ...data, type: "goal" }), {
    invalidate: GOAL_DATA,
    success: "Caixinha adicionada.",
  });
  const dialog = useFormDialog(() => form.reset({ name: "", targetDate: "" }));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Caixinhas</CardTitle>
        <CardDescription>
          O investimento do mês enche primeiro a reserva de emergência até a meta. O que sobra vai para as caixinhas, na
          ordem de prioridade: cada uma recebe o que precisa no mês (o que falta ÷ meses até a data). Se o dinheiro
          acabar, as de baixo ficam sem receber naquele mês. O resto vai para o longo prazo. Arraste pela alça para mudar
          a prioridade.
        </CardDescription>
        <CardAction>
          <FormDialog
            triggerLabel="Adicionar caixinha"
            title="Adicionar caixinha"
            description="Entra no fim da lista de prioridade (antes do longo prazo). O saldo é informado em Saldos."
            {...dialog}
            pending={add.isPending}
            onSubmit={form.handleSubmit((data) => add.mutate(data, { onSuccess: dialog.close }))}
          >
            <GoalFields form={form} idPrefix="new-goal" />
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <QueryState isLoading={goals.isLoading} error={goals.error} />
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToVerticalAxis]}
          onDragEnd={onDragEnd}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Nome</TableHead>
                <TableHead>Meta</TableHead>
                <TableHead className="w-64">Saldo</TableHead>
                <TableHead className="text-right">Precisa no mês</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              <SortableContext items={order} strategy={verticalListSortingStrategy}>
                {rows.map((g, index) => (
                  <GoalRow key={g.id} goal={g} position={index + 1} />
                ))}
              </SortableContext>
              {goals.data && <LongTermRow longTerm={goals.data.longTerm} />}
            </TableBody>
          </Table>
        </DndContext>
        {goals.data && list.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhuma caixinha ainda: depois da reserva, todo o investimento vai para o longo prazo.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function GoalFields({ form, idPrefix }: { form: UseFormReturn<GoalValues>; idPrefix: string }) {
  const errors = form.formState.errors;
  return (
    <>
      <Field data-invalid={!!errors.name}>
        <FieldLabel htmlFor={`${idPrefix}-name`}>Nome</FieldLabel>
        <Input id={`${idPrefix}-name`} placeholder="Ex.: Viagem" {...form.register("name")} />
        <FieldError errors={[errors.name]} />
      </Field>
      <MoneyField control={form.control} name="targetAmount" label="Valor da meta" showLabel />
      <Field data-invalid={!!errors.targetDate}>
        <FieldLabel htmlFor={`${idPrefix}-date`}>Data limite</FieldLabel>
        <Input id={`${idPrefix}-date`} type="date" {...form.register("targetDate")} />
        <FieldError errors={[errors.targetDate]} />
      </Field>
    </>
  );
}

/** Balance, progress bar and a warning when the balance is missing or outdated. */
function BalanceCell({
  balance,
  balanceDate,
  transfersSinceBalance,
  target,
}: {
  balance: number | null;
  balanceDate: string | null;
  transfersSinceBalance: number;
  target: number | null;
}) {
  const pct = progressPct(balance, target);
  return (
    <div className="space-y-1">
      {target !== null && <ProgressBar value={pct} />}
      <p className="text-xs text-muted-foreground">
        {balance === null ? (
          <>
            Saldo não informado ·{" "}
            <Link className="underline" to="/cadastros/saldos">
              informar
            </Link>
          </>
        ) : (
          <>
            <Money cents={balance} className="font-medium text-foreground" />
            {target !== null && ` · ${pct}%`} · em {formatDate(balanceDate)}
          </>
        )}
      </p>
      {transfersSinceBalance !== 0 && (
        <p className="text-xs text-amber-700">
          Recebeu <Money cents={transfersSinceBalance} /> depois desse saldo.{" "}
          <Link className="underline" to="/cadastros/saldos">
            Atualizar
          </Link>
        </p>
      )}
    </div>
  );
}

function GoalRow({ goal, position }: { goal: Goal; position: number }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: goal.id,
  });
  const update = useApiMutation((data: Partial<Goal>) => http.patch(`/accounts/${goal.id}`, data), {
    invalidate: GOAL_DATA,
    success: "Caixinha salva.",
  });
  const remove = useApiMutation(() => http.delete(`/accounts/${goal.id}`), {
    invalidate: GOAL_DATA,
    success: "Caixinha removida.",
  });
  const form = useForm<GoalValues>({ resolver: zodResolver(goalSchema) });
  const values: GoalValues = {
    name: goal.name,
    targetAmount: goal.targetAmount ?? 0,
    targetDate: goal.targetDate ?? "",
  };
  const editor = useRowEditor(form, values, (data) => update.mutateAsync(data));
  const errors = form.formState.errors;

  return (
    <TableRow
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && "relative z-10 bg-background shadow-md", !goal.active && "text-muted-foreground")}
      onKeyDown={editor.onKeyDown}
    >
      <TableCell>
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
          title="Arraste para mudar a prioridade"
          aria-label={`Mover ${goal.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      </TableCell>
      <TableCell className="w-52">
        {editor.editing ? (
          <Field data-invalid={!!errors.name}>
            <Input aria-label="Nome" autoFocus {...form.register("name")} />
            <FieldError errors={[errors.name]} />
          </Field>
        ) : (
          <span>
            <span className="mr-2 text-xs text-muted-foreground">{position}º</span>
            {goal.name}
          </span>
        )}
      </TableCell>
      <TableCell>
        {editor.editing ? (
          <div className="flex flex-col gap-2">
            <MoneyField control={form.control} name="targetAmount" label="Valor da meta" className="w-36" />
            <Field data-invalid={!!errors.targetDate}>
              <Input aria-label="Data limite" type="date" className="w-40" {...form.register("targetDate")} />
              <FieldError errors={[errors.targetDate]} />
            </Field>
          </div>
        ) : (
          <div>
            <Money cents={goal.targetAmount ?? 0} />
            <p className="text-xs text-muted-foreground">até {formatDate(goal.targetDate)}</p>
          </div>
        )}
      </TableCell>
      <TableCell className="w-64">
        <BalanceCell
          balance={goal.lastBalance}
          balanceDate={goal.lastBalanceDate}
          transfersSinceBalance={goal.transfersSinceBalance}
          target={goal.targetAmount}
        />
      </TableCell>
      <TableCell className="text-right">
        {goal.monthlyNeed === 0 ? (
          <span className="text-sm text-emerald-700">Meta atingida</span>
        ) : (
          <Money cents={goal.monthlyNeed} />
        )}
      </TableCell>
      <TableCell>
        <ActiveToggle active={goal.active} onChange={(active) => update.mutate({ active })} />
      </TableCell>
      <TableCell>
        <RowActions
          editor={editor}
          onRemove={() => remove.mutate()}
          removeTitle={`Remover ${goal.name}?`}
          removeDescription="Só é possível remover uma caixinha que ainda não recebeu transferências nem tem saldo informado. Caso contrário, use Inativar: ela deixa de receber nos próximos cálculos e o histórico continua igual."
        />
      </TableCell>
    </TableRow>
  );
}

const nameSchema = z.object({ name: z.string().trim().min(1, "Informe o nome.") });
type NameValues = z.infer<typeof nameSchema>;

/**
 * Long term: always last, receives whatever is left after the goals. It is
 * edited only here (name); it cannot be removed or inactivated.
 */
function LongTermRow({ longTerm }: { longTerm: GoalList["longTerm"] }) {
  const update = useApiMutation((data: NameValues) => http.patch(`/accounts/${longTerm?.id}`, data), {
    invalidate: GOAL_DATA,
    success: "Longo prazo salvo.",
  });
  const create = useApiMutation(() => http.post("/accounts", { name: "Longo prazo", type: "long_term" }), {
    invalidate: GOAL_DATA,
    success: "Conta de longo prazo criada.",
  });
  const form = useForm<NameValues>({ resolver: zodResolver(nameSchema) });
  const editor = useRowEditor(form, { name: longTerm?.name ?? "" }, (data) => update.mutateAsync(data));
  return (
    <TableRow className="bg-muted/30" onKeyDown={editor.onKeyDown}>
      <TableCell>
        <Lock className="mx-1 size-4 text-muted-foreground" aria-label="Sempre por último" />
      </TableCell>
      <TableCell>
        {editor.editing ? (
          <Field data-invalid={!!form.formState.errors.name}>
            <Input aria-label="Nome" autoFocus {...form.register("name")} />
            <FieldError errors={[form.formState.errors.name]} />
          </Field>
        ) : (
          (longTerm?.name ?? "Longo prazo")
        )}
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">Sem meta nem data</TableCell>
      <TableCell>
        {longTerm ? (
          <BalanceCell
            balance={longTerm.lastBalance}
            balanceDate={longTerm.lastBalanceDate}
            transfersSinceBalance={longTerm.transfersSinceBalance}
            target={null}
          />
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-sm text-destructive">Nenhuma conta de longo prazo ativa.</span>
            <Button size="sm" variant="outline" onClick={() => create.mutate()} disabled={create.isPending}>
              Criar
            </Button>
          </div>
        )}
      </TableCell>
      <TableCell className="text-right text-sm text-muted-foreground">Recebe o que sobrar</TableCell>
      <TableCell className="text-xs text-muted-foreground">Sempre ativo</TableCell>
      <TableCell>{longTerm && <RowActions editor={editor} />}</TableCell>
    </TableRow>
  );
}
