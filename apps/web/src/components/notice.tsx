import type { ReactNode } from "react";
import { InfoIcon, TriangleAlertIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { cn } from "@/lib/utils";

/** Info / warning / error message box (shadcn Alert with tones). */
export function Notice({ tone, children }: { tone: "info" | "warning" | "error"; children: ReactNode }) {
  return (
    <Alert
      variant={tone === "error" ? "destructive" : "default"}
      className={cn(
        tone === "info" && "border-sky-200 bg-sky-50 text-sky-900",
        tone === "warning" && "border-amber-200 bg-amber-50 text-amber-900",
      )}
    >
      {tone === "info" ? <InfoIcon /> : <TriangleAlertIcon />}
      <AlertDescription className="text-inherit">{children}</AlertDescription>
    </Alert>
  );
}
