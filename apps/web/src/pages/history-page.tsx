import { useState } from "react";
import { Link } from "react-router";
import { Money } from "@/components/money";
import { QueryState } from "@/components/query-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { MONTH_NAMES, monthKey } from "@/lib/dates";
import { useHistory } from "@/lib/queries";
import type { History } from "@/lib/types";

type Column = keyof History["totals"];

export function HistoryPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const { data, isLoading, error } = useHistory(year);
  const years = [...new Set([...(data?.years ?? []), new Date().getFullYear(), year])].sort();
  const [name1, name2, nameJoint] = data?.shareNames ?? ["Parte 1", "Parte 2", "Conjunto"];

  const columns: [Column, string][] = [
    ["salaryIncome", "Rendas"],
    ["extraIncome", "Renda extra"],
    ["fixedExpenses", "Contas fixas"],
    ["adjustments", "Ajustes"],
    ["surplus", "Sobra"],
    ["invested", "Investido"],
    ["personal1", name1],
    ["personal2", name2],
    ["joint", nameJoint],
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Histórico</h1>
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {years.map((y) => (
              <SelectItem key={y} value={String(y)}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <QueryState isLoading={isLoading} error={error} />
      {data && (
        <Card>
          <CardContent className="space-y-3">
            {data.months.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum mês aberto em {year}.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mês</TableHead>
                    {columns.map(([key, label]) => (
                      <TableHead key={key} className="text-right">
                        {label}
                      </TableHead>
                    ))}
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.months.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>
                        <Link className="font-medium text-primary hover:underline" to={`/mes/${monthKey(m)}`}>
                          {MONTH_NAMES[m.month - 1]}
                        </Link>
                      </TableCell>
                      {columns.map(([key]) => (
                        <TableCell key={key} className="text-right">
                          <Money cents={m[key]} plain />
                        </TableCell>
                      ))}
                      <TableCell className="space-x-1">
                        <Badge variant={m.status === "closed" ? "secondary" : "default"}>
                          {m.status === "closed" ? "Fechado" : "Aberto"}
                        </Badge>
                        {m.pending !== 0 && <Badge variant="outline">a transferir</Badge>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell>Total {year}</TableCell>
                    {columns.map(([key]) => (
                      <TableCell key={key} className="text-right">
                        <Money cents={data.totals[key]} plain />
                      </TableCell>
                    ))}
                    <TableCell />
                  </TableRow>
                </TableFooter>
              </Table>
            )}
            <p className="text-xs text-muted-foreground">
              Valores em R$. Investido e partes mostram o que foi de fato transferido (distribuições confirmadas).
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
