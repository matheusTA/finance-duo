import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, RotateCcw } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { errorMessage, http } from "@/lib/http";

const CONFIRM_WORD = "RESETAR";

export function SystemTab() {
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Backup</CardTitle>
          <CardDescription>Baixa uma cópia do banco de dados com tudo o que está lançado.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" asChild>
            <a href="/api/backup">
              <Download /> Baixar backup
            </a>
          </Button>
        </CardContent>
      </Card>
      <ResetCard />
    </div>
  );
}

function ResetCard() {
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const reset = useMutation({
    mutationFn: async () => (await http.post<{ backupFile: string }>("/admin/reset", { confirm: word })).data,
    onSuccess: ({ backupFile }) => {
      queryClient.clear();
      setOpen(false);
      navigate("/");
      toast.success("Banco resetado para o início.", {
        description: `Cópia do banco anterior salva em ${backupFile}`,
        duration: 15_000,
      });
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  return (
    <Card className="border-destructive/40">
      <CardHeader>
        <CardTitle className="text-destructive">Resetar banco de dados</CardTitle>
        <CardDescription>
          Para o período de testes: apaga todos os meses, saldos e cadastros e volta ao estado da primeira vez que o app
          abriu (pessoas, contas, rendas, contas fixas e regras padrão). Antes de apagar, uma cópia do banco atual é
          salva automaticamente na pasta <code>data/backups</code>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            setWord("");
          }}
        >
          <DialogTrigger asChild>
            <Button variant="destructive">
              <RotateCcw /> Resetar banco de dados
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Resetar o banco de dados?</DialogTitle>
              <DialogDescription>
                Tudo o que foi lançado some da tela e o app volta ao começo. A cópia salva em data/backups é o único
                jeito de recuperar os dados.
              </DialogDescription>
            </DialogHeader>
            <form
              id="reset-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (word === CONFIRM_WORD) reset.mutate();
              }}
            >
              <Field>
                <FieldLabel htmlFor="reset-word">
                  Digite <strong>{CONFIRM_WORD}</strong> para confirmar
                </FieldLabel>
                <Input
                  id="reset-word"
                  autoComplete="off"
                  value={word}
                  onChange={(e) => setWord(e.target.value)}
                />
              </Field>
            </form>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">Cancelar</Button>
              </DialogClose>
              <Button
                type="submit"
                form="reset-form"
                variant="destructive"
                disabled={word !== CONFIRM_WORD || reset.isPending}
              >
                Resetar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
