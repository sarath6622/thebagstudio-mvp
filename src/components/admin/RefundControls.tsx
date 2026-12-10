"use client";

import { useActionState, useState, useTransition } from "react";
import { markRefundPaidBack, refundPayment, retryRefundAction, type FormState } from "@/actions/admin";
import { withStepUp } from "./StepUp";

const rupees = (paise: number) => (paise % 100 ? (paise / 100).toFixed(2) : String(paise / 100));

/**
 * "Refund…" under a payment on the admin order page (D-057). Full or part of what's left, with a reason.
 * Online payments go back through the gateway; cash / hand-confirmed ones are recorded as paid back by the shop.
 */
export function RefundForm({ paymentId, max, manual }: { paymentId: string; max: number; manual: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<FormState, FormData>((prev, fd) => withStepUp(() => refundPayment(paymentId, prev, fd)), {});
  const [amount, setAmount] = useState(rupees(max));

  if (!open) {
    return (
      <>
        {state.ok && (
          <p className={state.warning ? "text-red-700" : "text-success"} role="status">
            {state.warning ?? (manual ? "Refund recorded." : "Refund sent.")}
          </p>
        )}
        {state.error && <p className="text-red-700" role="alert">{state.error}</p>}
        {pending ? (
          <p className="text-muted">Refunding…</p>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="text-xs font-medium text-navy underline underline-offset-2">
            Refund…
          </button>
        )}
      </>
    );
  }
  return (
    <form
      action={(fd) => {
        const n = Number(fd.get("amount"));
        const label = Number.isFinite(n) ? `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : `₹${fd.get("amount")}`;
        if (!confirm(manual ? `Record that you paid ${label} back to the customer?` : `Refund ${label} to the customer's original payment method? This can't be undone.`)) return;
        action(fd);
        setOpen(false);
      }}
      className="space-y-2 rounded-lg border border-line p-3 bg-cream/50"
    >
      <div>
        <label className="label" htmlFor={`amt-${paymentId}`}>Amount (₹, up to {rupees(max)})</label>
        <input id={`amt-${paymentId}`} name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="input" autoComplete="off" required />
      </div>
      <div>
        <label className="label" htmlFor={`why-${paymentId}`}>Reason</label>
        <input id={`why-${paymentId}`} name="reason" placeholder="e.g. Returned, damaged in transit" className="input" maxLength={200} required />
      </div>
      {manual && <p className="text-xs text-muted">This was paid in cash or confirmed by hand. Pay it back yourself; this records that you did.</p>}
      {state.error && <p className="text-sm text-red-700" role="alert">{state.error}</p>}
      <div className="flex gap-2">
        <button disabled={pending} className="btn-primary h-9 px-3 text-sm">{pending ? "Working…" : manual ? "Record refund" : "Refund"}</button>
        <button type="button" onClick={() => setOpen(false)} className="h-9 px-3 text-sm text-muted">Cancel</button>
      </div>
    </form>
  );
}

/** Actions on one refund row: send / retry an unsent or failed one, or record a cash one as paid back. */
export function RefundRowAction({ refundId, kind }: { refundId: string; kind: "send" | "retry" | "paidBack" }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const label = { send: "Send now", retry: "Retry", paidBack: "Mark paid back" }[kind];
  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        disabled={pending}
        className="text-xs font-medium text-navy underline underline-offset-2 disabled:opacity-50"
        onClick={() => {
          let note: string | undefined;
          if (kind === "paidBack") {
            note = prompt("How did you pay it back? e.g. Cash at the shop · UPI ref 1234")?.trim();
            if (!note) return;
          }
          start(async () => {
            setError("");
            const res = kind === "paidBack" ? await markRefundPaidBack(refundId, note!) : await withStepUp(() => retryRefundAction(refundId));
            if (res.error) setError(res.error);
          });
        }}
      >
        {pending ? "Working…" : label}
      </button>
      {error && <span className="text-red-700" role="alert">{error}</span>}
    </span>
  );
}
