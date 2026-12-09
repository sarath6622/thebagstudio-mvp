"use client";

import { useState, useTransition } from "react";
import { updateOrderStatus } from "@/actions/admin";
import { ORDER_STATUS_LABEL } from "@/lib/utils";
import { Select } from "@/components/ui/Select";

export function OrderStatusSelect({ orderId, status }: { orderId: string; status: string }) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(status);
  const locked = status === "CANCELLED";
  return (
    <Select
      value={value}
      disabled={pending || locked}
      onChange={(next) => {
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
      className="font-medium"
      aria-label="Order status"
      title={locked ? "Cancelled orders can't be reopened" : undefined}
      options={Object.entries(ORDER_STATUS_LABEL).map(([k, v]) => ({ value: k, label: v }))}
    />
  );
}
