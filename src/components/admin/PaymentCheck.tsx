"use client";

import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { resolvePaymentIssue, runPaymentCheck } from "@/actions/admin";

/** "Check now": runs the same payment check as the daily job (D-058). */
export function CheckNowButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  return (
    <div className="flex items-center gap-3">
      {msg && <p className={msg.bad ? "text-sm text-red-700" : "text-sm text-muted"} role="status">{msg.text}</p>}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setMsg(null);
            const res = await runPaymentCheck();
            setMsg(res.error ? { text: res.error, bad: true } : { text: res.summary ?? "Done." });
          })
        }
        className="btn-primary h-10 px-4 text-sm"
      >
        <RefreshCw className={pending ? "size-4 animate-spin" : "size-4"} /> {pending ? "Checking…" : "Check now"}
      </button>
    </div>
  );
}

/** Close an open issue with a note saying what the shop did. */
export function ResolveIssueButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        className="text-xs font-medium text-navy underline underline-offset-2 disabled:opacity-50 whitespace-nowrap"
        onClick={() => {
          const note = prompt("What did you do about it? (saved with the issue)")?.trim();
          if (!note) return;
          start(async () => {
            const res = await resolvePaymentIssue(id, note);
            setError(res.error ?? "");
          });
        }}
      >
        {pending ? "Saving…" : "Mark resolved"}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
