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

// Order statuses live in the state machine; re-exported here for existing imports.
import { ORDER_STATUS_LABEL as LABELS, ORDER_STATUSES as STATUSES, REVENUE_STATUSES as REVENUE } from "./order-state";
/** Loosely typed so lookups with a plain DB string compile; falls back to the raw value at call sites. */
export const ORDER_STATUS_LABEL: Record<string, string> = LABELS;
// Mutable copies: Prisma's `in` filter doesn't accept readonly arrays.
export const REVENUE_STATUSES: string[] = [...REVENUE];
export const ORDER_STATUSES: string[] = [...STATUSES];
