"use client";

import { BulkBar } from "./table/selection";
import { bulkOrderStatus, bulkProducts, bulkReviews } from "@/actions/admin";
import { PAID_NOTE_PROMPT } from "./OrderStatusSelect";
import { openWithStepUp, withStepUp } from "./StepUp";

export function OrdersBulk() {
  return (
    <BulkBar
      noun="order"
      actions={[
        { label: "Print packing slips", run: async (ids) => { window.open(`/admin/orders/print?ids=${ids.join(",")}`, "_blank"); return { message: "Opened packing slips in a new tab." }; } },
        { label: "Export CSV", run: async (ids) => { await openWithStepUp(`/admin/orders/export?ids=${ids.join(",")}`); return { message: "Downloading…" }; } },
        {
          label: "Mark confirmed",
          run: async (ids) => {
            // Unpaid orders need a note saying how they were paid (D-051); already-paid ones ignore it.
            const note = prompt(PAID_NOTE_PROMPT)?.trim();
            if (!note) return null;
            return bulkOrderStatus(ids, "PAID", note);
          },
        },
        { label: "Mark shipped", run: (ids) => bulkOrderStatus(ids, "SHIPPED") },
        { label: "Mark delivered", run: (ids) => bulkOrderStatus(ids, "DELIVERED") },
        { label: "Cancel", run: (ids) => withStepUp(() => bulkOrderStatus(ids, "CANCELLED")), confirm: "Cancel {n} orders? Any stock they hold goes back on sale, and online payments are refunded to the customers.", danger: true },
      ]}
    />
  );
}

export function ProductsBulk() {
  return (
    <BulkBar
      noun="product"
      actions={[
        { label: "Show in store", run: (ids) => bulkProducts(ids, "show") },
        { label: "Hide", run: (ids) => bulkProducts(ids, "hide") },
        { label: "Feature", run: (ids) => bulkProducts(ids, "feature") },
        { label: "Unfeature", run: (ids) => bulkProducts(ids, "unfeature") },
        { label: "Delete", run: (ids) => withStepUp(() => bulkProducts(ids, "delete")), confirm: "Delete {n} products? Products with orders are hidden instead.", danger: true },
      ]}
    />
  );
}

export function ReviewsBulk() {
  return (
    <BulkBar
      noun="review"
      actions={[
        { label: "Show", run: (ids) => bulkReviews(ids, "show") },
        { label: "Hide", run: (ids) => bulkReviews(ids, "hide") },
        { label: "Delete", run: (ids) => withStepUp(() => bulkReviews(ids, "delete")), confirm: "Delete {n} reviews permanently?", danger: true },
      ]}
    />
  );
}
