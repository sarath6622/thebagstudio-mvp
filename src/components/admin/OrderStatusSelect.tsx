"use client";

import { useState, useTransition } from "react";
import { updateOrderStatus } from "@/actions/admin";
import { ORDER_STATUS_LABEL } from "@/lib/utils";
import { isPaidStatus, nextStatuses } from "@/lib/order-state";
import { Select } from "@/components/ui/Select";
import { withStepUp } from "./StepUp";

export const CANCEL_PROMPT = "Cancel this order? Any stock it holds goes back on sale, and online payments are refunded to the customer.";

export const PAID_NOTE_PROMPT = "How was this paid? This note is saved in the order history.\ne.g. Bank transfer, UTR 412345678901 · Cash at the shop";

export function OrderStatusSelect({ orderId, status }: { orderId: string; status: string }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(status);
  // Only the current status plus the moves the state machine allows an admin from it.
  const allowed = [status, ...nextStatuses(status, "admin")];
  const locked = allowed.length === 1;
  return (
    <Select
      value={value}
      disabled={pending || locked}
      onChange={(next) => {
        if (next === "CANCELLED" && !confirm(CANCEL_PROMPT)) return;
        // Confirming an unpaid order by hand: record how it was paid (D-051).
        let note: string | undefined;
        if (next === "PAID" && !isPaidStatus(status)) {
          note = prompt(PAID_NOTE_PROMPT)?.trim();
          if (!note) return;
        }
        setValue(next);
        start(async () => {
          const res = await withStepUp(() => updateOrderStatus(orderId, next, note));
          if (res.error) {
            alert(res.error);
            setValue(status);
          } else if (res.warning) alert(res.warning);
        });
      }}
      className="font-medium"
      aria-label="Order status"
      title={locked ? "Cancelled orders can't be reopened" : undefined}
      options={allowed.map((k) => ({ value: k, label: ORDER_STATUS_LABEL[k] ?? k }))}
    />
  );
}
