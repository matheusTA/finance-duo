import { Plus } from "lucide-react";
import { type FormEventHandler, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";

/**
 * "+ Adicionar …" button for a card header that opens the form in a dialog,
 * so adding never depends on scrolling to the end of a long table.
 * The dialog focuses the first field; Enter submits. The caller closes it on
 * success (through `onOpenChange`) and keeps it open on errors.
 */
export function FormDialog({
  triggerLabel,
  title,
  description,
  submitLabel = "Adicionar",
  open,
  onOpenChange,
  onSubmit,
  pending = false,
  children,
}: {
  triggerLabel: string;
  title: string;
  description?: ReactNode;
  submitLabel?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  pending?: boolean;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Plus /> {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>{children}</FieldGroup>
          <DialogFooter className="mt-6">
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Open state for a FormDialog; `reset` runs whenever it closes (cancel or success). */
export function useFormDialog(reset: () => void) {
  const [open, setOpen] = useState(false);
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) reset();
  };
  return { open, onOpenChange, close: () => onOpenChange(false) };
}
