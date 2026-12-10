"use client";

import { useState, useTransition } from "react";
import { updateOrderStatus } from "@/actions/admin";
import { ORDER_STATUS_LABEL } from "@/lib/utils";
import { nextStatuses } from "@/lib/order-state";
import { Select } from "@/components/ui/Select";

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
        if (next === "CANCELLED" && !confirm("Cancel this order? Any stock it holds will be put back on sale.")) return;
        setValue(next);
        start(async () => {
          const res = await updateOrderStatus(orderId, next);
          if (res.error) {
            alert(res.error);
            setValue(status);
          }
        });
      }}
      className="font-medium"
      aria-label="Order status"
      title={locked ? "Cancelled orders can't be reopened" : undefined}
      options={allowed.map((k) => ({ value: k, label: ORDER_STATUS_LABEL[k] ?? k }))}
    />
  );
}
