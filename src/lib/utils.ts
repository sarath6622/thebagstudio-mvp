export { clsx as cn } from "clsx";

export function slugify(s: string) {
  return s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function orderNumber() {
  return "TBS-" + Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 4).toUpperCase();
}

export const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: "Awaiting payment",
  PAYMENT_FAILED: "Payment failed",
  PAID: "Confirmed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
};

/** Orders in these statuses have been paid (or are COD-confirmed) and count towards revenue. */
export const REVENUE_STATUSES = ["PAID", "SHIPPED", "DELIVERED"];
export const ORDER_STATUSES = Object.keys(ORDER_STATUS_LABEL);
