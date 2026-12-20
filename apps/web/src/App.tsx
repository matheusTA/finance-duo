import { Download } from "lucide-react";
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes } from "react-router";
import { Button } from "@/components/ui/button";
import { currentYearMonth, monthKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { HistoryPage } from "@/pages/history-page";
import { HomePage } from "@/pages/home-page";
import { MonthPage } from "@/pages/month-page";
import { SettingsPage } from "@/pages/settings-page";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="mes" element={<Navigate to={`/mes/${monthKey(currentYearMonth())}`} replace />} />
          <Route path="mes/:key" element={<MonthPage />} />
          <Route path="historico" element={<HistoryPage />} />
          <Route path="cadastros/:tab?" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

const NAV = [
  ["/", "Início"],
  ["/mes", "Mês"],
  ["/historico", "Histórico"],
  ["/cadastros", "Cadastros"],
] as const;

function Layout() {
  return (
    <div className="min-h-screen bg-muted/40">
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl 2xl:max-w-384 items-center justify-between px-6 py-3">
          <NavLink to="/" className="text-lg font-semibold text-primary">
            Finanças do casal
          </NavLink>
          <nav className="flex items-center gap-1">
            {NAV.map(([to, label]) => (
              <NavLink
                key={to}
                to={to}
                end={to === "/"}
                className={({ isActive }) =>
                  cn(
                    "rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                    isActive && "bg-primary/10 text-primary",
                  )
                }
              >
                {label}
              </NavLink>
            ))}
            <Button variant="outline" size="sm" className="ml-2" asChild>
              <a href="/api/backup" title="Baixa uma cópia do banco de dados">
                <Download /> Baixar backup
              </a>
            </Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl 2xl:max-w-384 px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
