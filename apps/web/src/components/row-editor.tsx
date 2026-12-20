import { Pencil, Trash2 } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { type Control, Controller, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { ConfirmAction } from "@/components/confirm-button";
import { MoneyInput } from "@/components/money";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";

/**
 * Edit mode for one table row: nothing is saved until "Salvar". Cancel (or
 * Esc) puts back the values the row had; Enter saves.
 */
export function useRowEditor<T extends FieldValues>(
  form: UseFormReturn<T>,
  values: T,
  save: (data: T) => Promise<unknown>,
) {
  const [editing, setEditing] = useState(false);
  const start = () => {
    form.reset(values);
    setEditing(true);
  };
  const cancel = () => {
    form.reset(values);
    setEditing(false);
  };
  const submit = form.handleSubmit(async (data) => {
    try {
      await save(data);
      setEditing(false);
    } catch {
      // The error is already shown as a toast; stay in edit mode.
    }
  });
  const onKeyDown = (e: KeyboardEvent) => {
    if (!editing) return;
    if (e.key === "Escape") cancel();
    if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      void submit();
    }
  };
  return { editing, start, cancel, submit, onKeyDown, saving: form.formState.isSubmitting };
}

/** Buttons at the end of an editable row: Editar / Remover, or Salvar / Cancelar while editing. */
export function RowActions({
  editor,
  onRemove,
  removeTitle,
  removeDescription,
  canEdit = true,
}: {
  editor: ReturnType<typeof useRowEditor<any>>;
  onRemove?: () => void;
  removeTitle?: string;
  removeDescription?: ReactNode;
  canEdit?: boolean;
}) {
  if (editor.editing) {
    return (
      <div className="flex justify-end gap-1">
        <Button size="sm" onClick={() => void editor.submit()} disabled={editor.saving}>
          Salvar
        </Button>
        <Button size="sm" variant="ghost" onClick={editor.cancel}>
          Cancelar
        </Button>
      </div>
    );
  }
  return (
    <div className="flex justify-end gap-0.5">
      {canEdit && (
        <Button variant="ghost" size="icon-sm" title="Editar" aria-label="Editar" onClick={editor.start}>
          <Pencil />
        </Button>
      )}
      {onRemove && (
        <ConfirmAction
          title={removeTitle ?? "Remover?"}
          description={removeDescription}
          confirmLabel="Remover"
          destructive
          onConfirm={onRemove}
        >
          <Button variant="ghost" size="icon-sm" title="Remover" aria-label="Remover">
            <Trash2 />
          </Button>
        </ConfirmAction>
      )}
    </div>
  );
}

/** Money input bound to a react-hook-form field (value in cents). */
export function MoneyField<T extends FieldValues>({
  control,
  name,
  label,
  className,
  nullable = false,
  placeholder,
  showLabel = false,
}: {
  control: Control<T>;
  name: Path<T>;
  label: string;
  className?: string;
  nullable?: boolean;
  placeholder?: string;
  /** Shows the label above the field (forms); tables only use it as aria-label. */
  showLabel?: boolean;
}) {
  const id = `money-${name}`;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field className={className} data-invalid={fieldState.invalid}>
          {showLabel && <FieldLabel htmlFor={id}>{label}</FieldLabel>}
          <MoneyInput
            id={showLabel ? id : undefined}
            aria-label={label}
            aria-invalid={fieldState.invalid}
            placeholder={placeholder ?? "0,00"}
            value={field.value ?? null}
            onValueChange={(v) => field.onChange(v ?? (nullable ? null : undefined))}
            onBlur={field.onBlur}
          />
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}
