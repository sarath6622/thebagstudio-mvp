/**
 * Order state machine (D-049). The ONLY place that decides whether an order may move
 * from one status to another, and who may move it. Pure (no DB), so client components
 * can use it to show only the moves that are allowed.
 *
 * Writes go through `transitionOrder()` in `order-transition.ts`, which applies these
 * rules plus a guarded update so two writers can't both win.
 *
 * Refunds are NOT order statuses (D-057): an order can be partly refunded and still delivered, so refund
 * state lives on the Refund rows (src/lib/ledger.ts, src/lib/refunds.ts) and is shown next to the status.
 */

export const ORDER_STATUSES = ["PENDING_PAYMENT", "PAYMENT_FAILED", "PAID", "SHIPPED", "DELIVERED", "CANCELLED", "EXPIRED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Who is making the change. "system" = payment gateway / background jobs. */
export type OrderActor = "customer" | "admin" | "system";

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Awaiting payment",
  PAYMENT_FAILED: "Payment failed",
  PAID: "Confirmed",
  SHIPPED: "Shipped",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  EXPIRED: "Expired",
};

/** Orders in these statuses have been paid (or are COD-confirmed), hold stock and count towards revenue. */
export const REVENUE_STATUSES: readonly OrderStatus[] = ["PAID", "SHIPPED", "DELIVERED"];
/** Not paid yet: the customer can still pay or cancel. */
export const UNPAID_STATUSES: readonly OrderStatus[] = ["PENDING_PAYMENT", "PAYMENT_FAILED"];

/**
 * from → to → who may do it.
 * - Payment results (PAID / PAYMENT_FAILED) come from "system"; the admin can also confirm by hand
 *   (bank transfer, COD phone confirmation).
 * - Forward moves after payment are admin-only. The admin may step back ONE step to correct a
 *   mis-click (SHIPPED → PAID, DELIVERED → SHIPPED); "system" never can, so a late or repeated
 *   payment webhook can't pull a shipped order back.
 * - PAYMENT_FAILED → PAYMENT_FAILED is allowed for "system" so each failed retry is recorded.
 * - CANCELLED is final.
 * - EXPIRED (D-050): an unpaid order whose stock hold ran out; its stock went back on sale. The customer
 *   can try again (stock is taken again → PENDING_PAYMENT), a late payment can still land (system → PAID,
 *   taking stock again), and the admin can confirm or cancel it.
 */
const RULES: Record<OrderStatus, Partial<Record<OrderStatus, readonly OrderActor[]>>> = {
  PENDING_PAYMENT: {
    PAID: ["system", "admin"],
    PAYMENT_FAILED: ["system"],
    CANCELLED: ["customer", "admin"],
    EXPIRED: ["system"],
  },
  PAYMENT_FAILED: {
    PAID: ["system", "admin"],
    PAYMENT_FAILED: ["system"],
    CANCELLED: ["customer", "admin"],
    EXPIRED: ["system"],
  },
  EXPIRED: {
    PENDING_PAYMENT: ["customer"], // "Try again"
    PAID: ["system", "admin"],
    CANCELLED: ["admin"],
  },
  PAID: {
    SHIPPED: ["admin"],
    DELIVERED: ["admin"], // hand delivery / local pickup, no courier step
    CANCELLED: ["admin"],
  },
  SHIPPED: {
    DELIVERED: ["admin"],
    PAID: ["admin"], // undo "shipped"
    CANCELLED: ["admin"], // returned to sender (RTO)
  },
  DELIVERED: {
    SHIPPED: ["admin"], // undo "delivered"
    CANCELLED: ["admin"], // returned after delivery; becomes a refund flow in P1.4
  },
  CANCELLED: {},
};

export function isOrderStatus(s: string): s is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(s);
}

/** Paid (or COD-confirmed) and not cancelled: PAID, SHIPPED or DELIVERED. Takes a plain DB string. */
export function isPaidStatus(s: string): boolean {
  return (REVENUE_STATUSES as readonly string[]).includes(s);
}

export function canTransition(from: string, to: string, actor: OrderActor): boolean {
  if (!isOrderStatus(from) || !isOrderStatus(to)) return false;
  return RULES[from][to]?.includes(actor) ?? false;
}

/** Statuses `actor` may move an order to from `from` (excluding staying put). */
export function nextStatuses(from: string, actor: OrderActor): OrderStatus[] {
  if (!isOrderStatus(from)) return [];
  return ORDER_STATUSES.filter((to) => to !== from && canTransition(from, to, actor));
}

/** Why a move is refused, in words a shop owner understands. */
export function transitionError(from: string, to: string): string {
  if (!isOrderStatus(to)) return "Unknown status.";
  if (from === "CANCELLED") return "Cancelled orders can't be reopened. Ask the customer to order again.";
  if (isOrderStatus(from) && REVENUE_STATUSES.includes(from) && UNPAID_STATUSES.includes(to)) {
    return "A paid order can't go back to unpaid. Cancel it instead.";
  }
  if ((from === "EXPIRED" || (isOrderStatus(from) && UNPAID_STATUSES.includes(from))) && (to === "SHIPPED" || to === "DELIVERED")) {
    return "Confirm the order before marking it shipped or delivered.";
  }
  const label = (s: string) => (isOrderStatus(s) ? ORDER_STATUS_LABEL[s] : s);
  return `An order can't go from “${label(from)}” to “${label(to)}”.`;
}
