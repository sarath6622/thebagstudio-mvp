"use client";

import { useTransition } from "react";
import { updateOrderStatus } from "@/actions/admin";
import { ORDER_STATUS_LABEL } from "@/lib/utils";

export function OrderStatusSelect({ orderId, status }: { orderId: string; status: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      defaultValue={status}
      disabled={pending}
      onChange={(e) => {
        const next = e.target.value;
        if (next === "CANCELLED" && !confirm("Cancel this order? Stock will be returned if it was paid.")) {
          e.target.value = status;
          return;
        }
        start(() => updateOrderStatus(orderId, next));
      }}
      className="input h-9 w-auto text-sm font-medium"
      aria-label="Order status"
    >
      {Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );
}
