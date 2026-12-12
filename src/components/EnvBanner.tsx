import { FlaskConical } from "lucide-react";
import { envBanner } from "@/lib/app-env";

/**
 * A thin amber bar (status colour: warning, D-039) on every page of staging and preview copies, shop and admin,
 * so nobody mistakes a test copy for the live store (D-076). Renders nothing on production and locally.
 */
export function EnvBanner() {
  const text = envBanner();
  if (!text) return null;
  return (
    <div role="note" className="bg-amber-100 text-amber-950 border-b border-amber-300 text-xs px-4 py-1.5 flex items-center justify-center gap-1.5 text-center">
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      <span>{text}</span>
    </div>
  );
}
