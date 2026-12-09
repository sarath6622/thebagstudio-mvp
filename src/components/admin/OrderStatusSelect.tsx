"use client";

import { useState, useTransition } from "react";
import { updateOrderStatus } from "@/actions/admin";
import { ORDER_STATUS_LABEL } from "@/lib/utils";

export function OrderStatusSelect({ orderId, status }: { orderId: string; status: string }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(status);
  const locked = status === "CANCELLED";
  return (
    <select
      value={value}
      disabled={pending || locked}
      onChange={(e) => {
        const next = e.target.value;
        if (next === "CANCELLED" && !confirm("Cancel this order? Stock will be returned if it was paid.")) return;
        setValue(next);
        start(async () => {
          const res = await updateOrderStatus(orderId, next);
          if (res.error) {
            alert(res.error);
            setValue(status);
          }
        });
      }}
      className="input h-10 w-auto text-sm font-medium"
      aria-label="Order status"
      title={locked ? "Cancelled orders can't be reopened" : undefined}
    >
      {Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}
