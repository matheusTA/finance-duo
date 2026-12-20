import { useNavigate, useParams } from "react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BalancesTab } from "./settings/balances";
import { CategoriesTab } from "./settings/categories";
import { GoalsTab } from "./settings/goals";
import { PeopleAndAccountsTab } from "./settings/people-accounts";
import { RulesTab } from "./settings/rules";
import { SystemTab } from "./settings/system";

const TABS = [
  ["pessoas", "Pessoas e contas"],
  ["caixinhas", "Caixinhas"],
  ["saldos", "Saldos"],
  ["rendas", "Rendas padrão"],
  ["contas-fixas", "Contas fixas padrão"],
  ["regras", "Regras"],
  ["sistema", "Sistema"],
] as const;

export function SettingsPage() {
  const { tab = "pessoas" } = useParams();
  const navigate = useNavigate();
  const current = TABS.some(([key]) => key === tab) ? tab : "pessoas";

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">Cadastros</h1>
      <Tabs value={current} onValueChange={(value) => navigate(`/cadastros/${value}`)}>
        <TabsList>
          {TABS.map(([key, label]) => (
            <TabsTrigger key={key} value={key}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="pessoas" className="mt-4">
          <PeopleAndAccountsTab />
        </TabsContent>
        <TabsContent value="caixinhas" className="mt-4">
          <GoalsTab />
        </TabsContent>
        <TabsContent value="saldos" className="mt-4">
          <BalancesTab />
        </TabsContent>
        <TabsContent value="rendas" className="mt-4">
          <CategoriesTab group="income" />
        </TabsContent>
        <TabsContent value="contas-fixas" className="mt-4">
          <CategoriesTab group="fixed_expense" />
        </TabsContent>
        <TabsContent value="regras" className="mt-4">
          <RulesTab />
        </TabsContent>
        <TabsContent value="sistema" className="mt-4">
          <SystemTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
