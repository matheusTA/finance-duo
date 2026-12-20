import { Link } from "react-router";
import { Money } from "@/components/money";
import { Notice } from "@/components/notice";
import { formatDate } from "@/lib/dates";
import type { MonthView } from "@/lib/types";

function BalancesLink() {
  return (
    <Link className="underline" to="/cadastros/saldos">
      Cadastros → Saldos
    </Link>
  );
}

/** Reserve target, balance used and warnings about a missing or outdated balance. */
export function ReserveNotice({ view }: { view: MonthView }) {
  const { reserve, calculation: c, roleNames } = view;
  const reserveName = roleNames?.emergency_reserve ?? "reserva";
  if (reserve.lastBalance === null) {
    return (
      <Notice tone="warning">
        Saldo da {reserveName} ainda não informado: o cálculo considera R$ 0,00. Informe em <BalancesLink />.
      </Notice>
    );
  }
  if (reserve.transfersSinceBalance !== 0) {
    return (
      <Notice tone="warning">
        Desde o último saldo informado ({formatDate(reserve.lastBalanceDate)}) foram transferidos{" "}
        <Money cents={reserve.transfersSinceBalance} /> para a {reserveName} em outros meses. Atualize o saldo em{" "}
        <BalancesLink /> antes de confirmar, para a divisão entre reserva e longo prazo ficar certa.
      </Notice>
    );
  }
  const gap = Math.max(0, c.reserveTarget - reserve.balanceForCalculation);
  return (
    <Notice tone="info">
      Meta da reserva: <Money cents={c.reserveTarget} /> ({view.rules.reserveTargetMonths} meses de contas fixas). Saldo
      considerado: <Money cents={reserve.balanceForCalculation} /> (informado em {formatDate(reserve.lastBalanceDate)}).{" "}
      {gap > 0 ? (
        <>
          Faltam <Money cents={gap} />.
        </>
      ) : (
        "Meta atingida: o investimento vai para as caixinhas e o longo prazo."
      )}
    </Notice>
  );
}

/** Goals whose balance is missing or outdated (their monthly need would be off). */
export function GoalsNotice({ view }: { view: MonthView }) {
  if (view.month.status !== "open") return null;
  const missing = view.goals.filter((g) => g.lastBalance === null);
  const outdated = view.goals.filter((g) => g.lastBalance !== null && g.transfersSinceBalance !== 0);
  if (missing.length === 0 && outdated.length === 0) return null;
  const names = (list: typeof view.goals) => list.map((g) => g.name).join(", ");
  return (
    <Notice tone="warning">
      {missing.length > 0 && <>Saldo não informado (o cálculo considera R$ 0,00): {names(missing)}. </>}
      {outdated.length > 0 && <>Receberam transferências depois do último saldo informado: {names(outdated)}. </>}
      Atualize em <BalancesLink /> antes de confirmar, para o quanto cada caixinha precisa ficar certo.
    </Notice>
  );
}
