"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { withStepUp } from "./StepUp";

export function DeleteButton({ action, confirmText, label }: { action: () => Promise<unknown>; confirmText: string; label?: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() => {
        if (!confirm(confirmText)) return;
        start(async () => {
          const res = (await withStepUp(action)) as { error?: string } | undefined;
          if (res?.error) alert(res.error);
        });
      }}
      className="btn h-8 px-2 rounded-lg text-red-700 hover:bg-red-50"
      aria-label={label ?? "Delete"}
    >
      <Trash2 className="size-4" /> {label}
    </button>
  );
}
