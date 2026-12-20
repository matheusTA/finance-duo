import { Badge } from "@/components/ui/badge";

/** Clickable "Ativo/Inativo" badge that toggles the flag. */
export function ActiveToggle({ active, onChange }: { active: boolean; onChange: (active: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!active)} title={active ? "Desativar" : "Reativar"}>
      <Badge variant={active ? "default" : "outline"}>{active ? "Ativo" : "Inativo"}</Badge>
    </button>
  );
}
