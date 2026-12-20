import { NumericFormat } from "react-number-format";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatBRL, formatDecimal } from "@/lib/money";

/** Formatted amount: "R$ 1.234,56" (red when negative). `plain` drops the "R$". */
export function Money({ cents, className, plain = false }: { cents: number; className?: string; plain?: boolean }) {
  return (
    <span className={cn("whitespace-nowrap tabular-nums", cents < 0 && "text-destructive", className)}>
      {plain ? formatDecimal(cents) : formatBRL(cents)}
    </span>
  );
}

type MoneyInputProps = {
  /** Value in cents; null = empty. */
  value: number | null;
  onValueChange: (cents: number | null) => void;
  onBlur?: () => void;
  allowNegative?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  id?: string;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
};

/** Money field typed in Brazilian format (1.234,56). Works in react-hook-form via Controller. */
export function MoneyInput({ value, onValueChange, allowNegative = false, className, ...props }: MoneyInputProps) {
  return (
    <NumericFormat
      customInput={Input}
      value={value === null ? "" : value / 100}
      thousandSeparator="."
      decimalSeparator=","
      decimalScale={2}
      fixedDecimalScale
      allowNegative={allowNegative}
      inputMode="decimal"
      className={cn("text-right tabular-nums", className)}
      onValueChange={(v) => onValueChange(v.floatValue === undefined ? null : Math.round(v.floatValue * 100))}
      {...props}
    />
  );
}
