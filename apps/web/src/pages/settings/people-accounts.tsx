import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { ActiveToggle } from "@/components/active-badge";
import { FormDialog, useFormDialog } from "@/components/form-dialog";
import { QueryState } from "@/components/query-state";
import { RowActions, useRowEditor } from "@/components/row-editor";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { http } from "@/lib/http";
import { keys, MONTH_DATA, useAccounts, useApiMutation, usePeople } from "@/lib/queries";
import type { Account, AccountType, Person } from "@/lib/types";

export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  personal: "Pessoal",
  joint: "Conjunto",
  emergency_reserve: "Reserva de emergência",
  goal: "Caixinha",
  long_term: "Longo prazo",
};

/** Types managed in this card; goals and long term live in the Caixinhas tab. */
const EDITABLE_TYPES = ["personal", "joint", "emergency_reserve"] as const;

const NO_PERSON = "none";
const toPersonId = (value: string) => (value === NO_PERSON || value === "" ? null : Number(value));

export function PeopleAndAccountsTab() {
  return (
    <div className="space-y-5">
      <PeopleCard />
      <AccountsCard />
    </div>
  );
}

// ---------------------------------------------------------------- people

const personSchema = z.object({ name: z.string().trim().min(1, "Informe o nome.") });
type PersonValues = z.infer<typeof personSchema>;
const PEOPLE_DATA = [keys.people, keys.accounts, keys.categories, ...MONTH_DATA];

function PeopleCard() {
  const people = usePeople();
  const form = useForm<PersonValues>({ resolver: zodResolver(personSchema), defaultValues: { name: "" } });
  const add = useApiMutation((data: PersonValues) => http.post("/people", data), {
    invalidate: PEOPLE_DATA,
    success: "Pessoa adicionada.",
  });
  const dialog = useFormDialog(() => form.reset());

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pessoas</CardTitle>
        <CardAction>
          <FormDialog
            triggerLabel="Adicionar pessoa"
            title="Adicionar pessoa"
            {...dialog}
            pending={add.isPending}
            onSubmit={form.handleSubmit((data) => add.mutate(data, { onSuccess: dialog.close }))}
          >
            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor="new-person-name">Nome</FieldLabel>
              <Input id="new-person-name" {...form.register("name")} />
              <FieldError errors={[form.formState.errors.name]} />
            </Field>
          </FormDialog>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-3">
        <QueryState isLoading={people.isLoading} error={people.error} />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {people.data?.map((p) => (
              <PersonRow key={p.id} person={p} />
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function PersonRow({ person }: { person: Person }) {
  const update = useApiMutation((data: Partial<Person>) => http.patch(`/people/${person.id}`, data), {
    invalidate: PEOPLE_DATA,
    success: "Pessoa salva.",
  });
  const remove = useApiMutation(() => http.delete(`/people/${person.id}`), {
    invalidate: PEOPLE_DATA,
    success: "Pessoa removida.",
  });
  const form = useForm<PersonValues>({ resolver: zodResolver(personSchema) });
  const editor = useRowEditor(form, { name: person.name }, (data) => update.mutateAsync(data));

  return (
    <TableRow onKeyDown={editor.onKeyDown}>
      <TableCell className="w-72">
        {editor.editing ? (
          <Field data-invalid={!!form.formState.errors.name}>
            <Input aria-label="Nome" autoFocus {...form.register("name")} />
            <FieldError errors={[form.formState.errors.name]} />
          </Field>
        ) : (
          person.name
        )}
      </TableCell>
      <TableCell>
        <ActiveToggle active={person.active} onChange={(active) => update.mutate({ active })} />
      </TableCell>
      <TableCell>
        <RowActions
          editor={editor}
          onRemove={() => remove.mutate()}
          removeTitle={`Remover ${person.name}?`}
          removeDescription="Só é possível remover quem ainda não tem rendas nos meses abertos. Caso contrário, use Inativar."
        />
      </TableCell>
    </TableRow>
  );
}

// -------------------------------------------------------------- accounts

const accountSchema = z.object({
  name: z.string().trim().min(1, "Informe o nome."),
  type: z.enum(EDITABLE_TYPES),
  personId: z.string(),
}).refine((v) => v.type !== "personal" || (v.personId !== NO_PERSON && v.personId !== ""), {
  path: ["personId"],
  message: "Escolha a pessoa dona da conta.",
});
type AccountValues = z.infer<typeof accountSchema>;
const ACCOUNT_DATA = [keys.accounts, ...MONTH_DATA];

function PersonSelect({
  people,
  value,
  onChange,
}: {
  people: Person[] | undefined;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-40" aria-label="Pessoa">
        <SelectValue placeholder="Pessoa" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NO_PERSON}>—</SelectItem>
        {people?.map((p) => (
          <SelectItem key={p.id} value={String(p.id)}>
            {p.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

type EditableType = (typeof EDITABLE_TYPES)[number];

function TypeSelect({ value, onChange }: { value: EditableType; onChange: (value: EditableType) => void }) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as EditableType)}>
      <SelectTrigger className="w-52" aria-label="Tipo">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {EDITABLE_TYPES.map((type) => (
          <SelectItem key={type} value={type}>
            {ACCOUNT_TYPE_LABEL[type]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function AccountsCard() {
  const accounts = useAccounts();
  const people = usePeople();
  const form = useForm<AccountValues>({
    resolver: zodResolver(accountSchema),
    defaultValues: { name: "", type: "personal", personId: NO_PERSON },
  });
  const add = useApiMutation(
    (data: AccountValues) => http.post("/accounts", { ...data, personId: toPersonId(data.personId) }),
    { invalidate: ACCOUNT_DATA, success: "Conta adicionada." },
  );
  const newType = form.watch("type");
  const dialog = useFormDialog(() => form.reset());

  return (
    <Card>
      <CardHeader>
        <CardTitle>Contas de destino</CardTitle>
        <CardAction>
          <FormDialog
            triggerLabel="Adicionar conta"
            title="Adicionar conta de destino"
            {...dialog}
            pending={add.isPending}
            onSubmit={form.handleSubmit((data) => add.mutate(data, { onSuccess: dialog.close }))}
          >
            <Field data-invalid={!!form.formState.errors.name}>
              <FieldLabel htmlFor="new-account-name">Nome</FieldLabel>
              <Input id="new-account-name" {...form.register("name")} />
              <FieldError errors={[form.formState.errors.name]} />
            </Field>
            <Field>
              <FieldLabel>Tipo</FieldLabel>
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => <TypeSelect value={field.value} onChange={field.onChange} />}
              />
            </Field>
            {newType === "personal" && (
              <Field data-invalid={!!form.formState.errors.personId}>
                <FieldLabel>Pessoa</FieldLabel>
                <Controller
                  control={form.control}
                  name="personId"
                  render={({ field }) => (
                    <PersonSelect people={people.data} value={field.value} onChange={field.onChange} />
                  )}
                />
                <FieldError errors={[form.formState.errors.personId]} />
              </Field>
            )}
          </FormDialog>
        </CardAction>
        <CardDescription>
          Cada pessoa ativa tem uma conta pessoal ativa (a parte dela), e há uma conta conjunta e uma reserva de
          emergência ativas. Para trocar de banco, inative a conta antiga e crie a nova. O longo prazo e as caixinhas
          ficam na aba Caixinhas.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <QueryState isLoading={accounts.isLoading} error={accounts.error} />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Pessoa</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {accounts.data?.filter((a) => a.type !== "goal" && a.type !== "long_term").map((a) => (
              <AccountRow key={a.id} account={a} people={people.data} />
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function AccountRow({ account, people }: { account: Account; people: Person[] | undefined }) {
  const update = useApiMutation((data: Partial<Account>) => http.patch(`/accounts/${account.id}`, data), {
    invalidate: ACCOUNT_DATA,
    success: "Conta salva.",
  });
  const remove = useApiMutation(() => http.delete(`/accounts/${account.id}`), {
    invalidate: ACCOUNT_DATA,
    success: "Conta removida.",
  });
  const form = useForm<AccountValues>({ resolver: zodResolver(accountSchema) });
  const values: AccountValues = {
    name: account.name,
    type: account.type as EditableType,
    personId: account.personId === null ? NO_PERSON : String(account.personId),
  };
  const editor = useRowEditor(form, values, (data) =>
    update.mutateAsync({
      name: data.name,
      type: data.type,
      personId: data.type === "personal" ? toPersonId(data.personId) : null,
    }),
  );
  const type = form.watch("type");
  const personName = people?.find((p) => p.id === account.personId)?.name;

  return (
    <TableRow onKeyDown={editor.onKeyDown}>
      <TableCell className="w-64">
        {editor.editing ? (
          <Field data-invalid={!!form.formState.errors.name}>
            <Input aria-label="Nome da conta" autoFocus {...form.register("name")} />
            <FieldError errors={[form.formState.errors.name]} />
          </Field>
        ) : (
          account.name
        )}
      </TableCell>
      <TableCell>
        {editor.editing ? (
          <Controller
            control={form.control}
            name="type"
            render={({ field }) => <TypeSelect value={field.value} onChange={field.onChange} />}
          />
        ) : (
          ACCOUNT_TYPE_LABEL[account.type]
        )}
      </TableCell>
      <TableCell>
        {editor.editing
          ? type === "personal" && (
              <Field data-invalid={!!form.formState.errors.personId}>
                <Controller
                  control={form.control}
                  name="personId"
                  render={({ field }) => <PersonSelect people={people} value={field.value} onChange={field.onChange} />}
                />
                <FieldError errors={[form.formState.errors.personId]} />
              </Field>
            )
          : account.type === "personal" && (personName ?? "—")}
      </TableCell>
      <TableCell>
        <ActiveToggle active={account.active} onChange={(active) => update.mutate({ active })} />
      </TableCell>
      <TableCell>
        <RowActions
          editor={editor}
          onRemove={() => remove.mutate()}
          removeTitle={`Remover a conta ${account.name}?`}
          removeDescription="Só é possível remover uma conta que ainda não recebeu transferências nem tem saldos informados. Caso contrário, use Inativar."
        />
      </TableCell>
    </TableRow>
  );
}
