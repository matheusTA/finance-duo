import { cn } from "@/lib/utils";

/** Horizontal bar for how much of a target was reached (0–100%). */
export function ProgressBar({ value, className }: { value: number; className?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn("h-full rounded-full transition-all", pct >= 100 ? "bg-emerald-600" : "bg-primary")}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Percentage of the target already in the balance, rounded down. */
export function progressPct(balance: number | null, target: number | null): number {
  if (!target || target <= 0) return 0;
  return Math.floor(((balance ?? 0) / target) * 100);
}
