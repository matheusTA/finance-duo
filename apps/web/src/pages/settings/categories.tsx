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
import { GripVertical } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { ActiveToggle } from "@/components/active-badge";
import { FormDialog, useFormDialog } from "@/components/form-dialog";
import { Money } from "@/components/money";
import { QueryState } from "@/components/query-state";
import { MoneyField, RowActions, useRowEditor } from "@/components/row-editor";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { http } from "@/lib/http";
import { keys, useApiMutation, useCategories, usePeople } from "@/lib/queries";
import type { Category, EstimationMode, Person } from "@/lib/types";
import { cn } from "@/lib/utils";

type Group = Category["group"];
const NO_PERSON = "none";
const ESTIMATION_LABEL: Record<EstimationMode, string> = {
  fixed: "Valor fixo",
  three_month_average: "Média dos últimos 3 meses",
};

/** Person is required for incomes only. */
function categorySchema(group: Group) {
  return z
    .object({
      name: z.string().trim().min(1, "Informe o nome."),
      personId: z.string(),
      estimationMode: z.enum(["fixed", "three_month_average"]),
      defaultAmount: z.number({ message: "Informe o valor." }).int().min(0),
    })
    .refine((v) => group !== "income" || v.personId !== NO_PERSON, {
      path: ["personId"],
      message: "Escolha a pessoa.",
    });
}
type CategoryValues = z.infer<ReturnType<typeof categorySchema>>;

const toPayload = (group: Group, data: CategoryValues) => ({
  name: data.name,
  personId: group === "income" ? Number(data.personId) : null,
  estimationMode: data.estimationMode,
  defaultAmount: data.defaultAmount,
});

export function CategoriesTab({ group }: { group: Group }) {
  const categories = useCategories();
  const people = usePeople();
  const isIncome = group === "income";
  const list = categories.data?.filter((c) => c.group === group) ?? [];
  const total = list.filter((c) => c.active).reduce((sum, c) => sum + c.defaultAmount, 0);

  // Local order so a dropped row stays in place while the new order is saved.
  const [order, setOrder] = useState<number[]>([]);
  const listKey = list.map((c) => c.id).join(",");
  useEffect(() => setOrder(listKey ? listKey.split(",").map(Number) : []), [listKey]);
  const rows = order.map((id) => list.find((c) => c.id === id)).filter((c): c is Category => !!c);

  const reorder = useApiMutation((ids: number[]) => http.put("/categories/order", { ids }), {
    invalidate: [keys.categories],
    success: "Ordem salva.",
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

  const form = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema(group)),
    defaultValues: { name: "", personId: NO_PERSON, estimationMode: "fixed" },
  });
  const add = useApiMutation(
    (data: CategoryValues) =>
      http.post("/categories", { ...toPayload(group, data), group, sortOrder: list.length + 1 }),
    { invalidate: [keys.categories], success: "Adicionado." },
  );
  const dialog = useFormDialog(() => form.reset({ name: "", personId: NO_PERSON, estimationMode: "fixed" }));
  const noun = isIncome ? "renda" : "conta fixa";

  return (
    <Card>
      <CardHeader>
        <CardTitle>{isIncome ? "Rendas padrão (salários)" : "Contas fixas padrão"}</CardTitle>
        <CardDescription>
          {isIncome
            ? "Valores que entram automaticamente ao abrir um mês. Renda extra (PLR, 13º...) é lançada direto no mês."
            : "Contas que entram automaticamente ao abrir um mês. Mudanças aqui valem para os próximos meses abertos."}{" "}
          Arraste pela alça para mudar a ordem.
        </CardDescription>
        <CardAction>
          <FormDialog
            triggerLabel={`Adicionar ${noun}`}
            title={`Adicionar ${noun} padrão`}
            description="Entra nos próximos meses abertos; meses já abertos não mudam."
            {...dialog}
            pending={add.isPending}
            onSubmit={form.handleSubmit((data) => add.mutate(data, { onSuccess: dialog.close }))}
          >
            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor="new-category-name">Nome</FieldLabel>
              <Input id="new-category-name" {...form.register("name")} />
              <FieldError errors={[form.formState.errors.name]} />
            </Field>
            <Field>
              <FieldLabel>{isIncome ? "Pessoa" : "Estimativa"}</FieldLabel>
              <SecondColumnField group={group} form={form} people={people.data} />
            </Field>
            <MoneyField control={form.control} name="defaultAmount" label="Valor padrão" showLabel />
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <QueryState isLoading={categories.isLoading} error={categories.error} />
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
                <TableHead>{isIncome ? "Pessoa" : "Estimativa"}</TableHead>
                <TableHead className="text-right">Valor padrão</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              <SortableContext items={order} strategy={verticalListSortingStrategy}>
                {rows.map((c) => (
                  <CategoryRow key={c.id} category={c} people={people.data} />
                ))}
              </SortableContext>
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell />
                <TableCell>Total (ativos)</TableCell>
                <TableCell />
                <TableCell className="text-right">
                  <Money cents={total} />
                </TableCell>
                <TableCell colSpan={2} />
              </TableRow>
            </TableFooter>
          </Table>
        </DndContext>
      </CardContent>
    </Card>
  );
}

/** Person (incomes) or estimation mode (fixed expenses). */
function SecondColumnField({
  group,
  form,
  people,
}: {
  group: Group;
  form: ReturnType<typeof useForm<CategoryValues>>;
  people: Person[] | undefined;
}) {
  if (group === "income") {
    return (
      <Controller
        control={form.control}
        name="personId"
        render={({ field, fieldState }) => (
          <Field className="w-40" data-invalid={fieldState.invalid}>
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger aria-label="Pessoa">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_PERSON}>Pessoa…</SelectItem>
                {people?.map((p) => (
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
    );
  }
  return (
    <Controller
      control={form.control}
      name="estimationMode"
      render={({ field }) => (
        <Select value={field.value} onValueChange={field.onChange}>
          <SelectTrigger className="w-56" aria-label="Estimativa">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(ESTIMATION_LABEL).map(([mode, label]) => (
              <SelectItem key={mode} value={mode}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
}

function CategoryRow({ category, people }: { category: Category; people: Person[] | undefined }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: category.id,
  });
  const update = useApiMutation((data: Partial<Category>) => http.patch(`/categories/${category.id}`, data), {
    invalidate: [keys.categories],
    success: "Salvo.",
  });
  const remove = useApiMutation(() => http.delete(`/categories/${category.id}`), {
    invalidate: [keys.categories],
    success: "Removido.",
  });
  const form = useForm<CategoryValues>({ resolver: zodResolver(categorySchema(category.group)) });
  const values: CategoryValues = {
    name: category.name,
    personId: category.personId === null ? NO_PERSON : String(category.personId),
    estimationMode: category.estimationMode,
    defaultAmount: category.defaultAmount,
  };
  const editor = useRowEditor(form, values, (data) => update.mutateAsync(toPayload(category.group, data)));
  const personName = people?.find((p) => p.id === category.personId)?.name ?? "—";

  return (
    <TableRow
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && "relative z-10 bg-background shadow-md")}
      onKeyDown={editor.onKeyDown}
    >
      <TableCell>
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
          title="Arraste para mudar a ordem"
          aria-label={`Mover ${category.name}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      </TableCell>
      <TableCell className="w-60">
        {editor.editing ? (
          <Field data-invalid={!!form.formState.errors.name}>
            <Input aria-label="Nome" autoFocus {...form.register("name")} />
            <FieldError errors={[form.formState.errors.name]} />
          </Field>
        ) : (
          category.name
        )}
      </TableCell>
      <TableCell>
        {editor.editing ? (
          <SecondColumnField group={category.group} form={form} people={people} />
        ) : category.group === "income" ? (
          personName
        ) : category.estimationMode === "three_month_average" ? (
          <Badge variant="secondary">{ESTIMATION_LABEL.three_month_average}</Badge>
        ) : (
          ESTIMATION_LABEL.fixed
        )}
      </TableCell>
      <TableCell className="text-right">
        {editor.editing ? (
          <MoneyField control={form.control} name="defaultAmount" label="Valor padrão" className="ml-auto w-32" />
        ) : (
          <Money cents={category.defaultAmount} />
        )}
      </TableCell>
      <TableCell>
        <ActiveToggle active={category.active} onChange={(active) => update.mutate({ active })} />
      </TableCell>
      <TableCell>
        <RowActions
          editor={editor}
          onRemove={() => remove.mutate()}
          removeTitle={`Remover ${category.name}?`}
          removeDescription="Só é possível remover o que ainda não entrou em nenhum mês aberto. Caso contrário, use Inativar: deixa de entrar nos próximos meses e o histórico continua igual."
        />
      </TableCell>
    </TableRow>
  );
}
