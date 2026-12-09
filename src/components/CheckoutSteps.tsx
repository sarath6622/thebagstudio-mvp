import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = ["Cart", "Address", "Payment"];

/** Cart → Address → Payment progress, so shoppers always know how far they are from done. */
export function CheckoutSteps({ step }: { step: 1 | 2 | 3 }) {
  return (
    <ol className="flex items-center gap-2 text-xs font-semibold" aria-label="Checkout progress">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const done = n < step;
        const current = n === step;
        return (
          <li key={label} className="flex items-center gap-2 flex-1 last:flex-none" aria-current={current ? "step" : undefined}>
            <span
              className={cn(
                "grid place-items-center size-6 rounded-full shrink-0",
                done ? "bg-success text-white" : current ? "bg-navy text-white" : "bg-sand text-muted",
              )}
            >
              {done ? <Check className="size-3.5" strokeWidth={3} /> : n}
            </span>
            <span className={current ? "text-navy" : "text-muted"}>{label}</span>
            {n < STEPS.length && <span className={cn("h-px flex-1", done ? "bg-success" : "bg-line")} />}
          </li>
        );
      })}
    </ol>
  );
}
