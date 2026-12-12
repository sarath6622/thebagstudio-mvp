import "server-only";
import type { Prisma } from "@prisma/client";
import { headers } from "next/headers";
import { db } from "./db";
import { getUser } from "./auth";
import { clientIp } from "./client-ip";
import { log } from "./log";

/**
 * The admin audit log (D-061, plan P2.3). `audit()` is called after an admin change succeeds, by the action
 * that made it; the signed-in user is the actor. Best effort: a failure to write the log is reported to the
 * server log but never undoes or blocks the change it describes (the change already happened).
 * OrderEvent remains the order's own history; this is the "who did it" record across the whole admin.
 */

export type AuditEntry = {
  action: string;
  entity: string;
  entityId?: string | null;
  summary: string;
  before?: unknown;
  after?: unknown;
};

const json = (v: unknown) => (v === undefined ? undefined : (JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue));

export async function audit(entry: AuditEntry) {
  try {
    const [user, h] = await Promise.all([getUser(), headers()]);
    await db.auditLog.create({
      data: {
        actorId: user?.id ?? null,
        actorLabel: user ? (user.name ? `${user.name} (${user.phone})` : user.phone) : "system",
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        summary: entry.summary.slice(0, 500),
        before: json(entry.before),
        after: json(entry.after),
        ip: clientIp(h),
        userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
      },
    });
  } catch (e) {
    log.error("audit", "couldn't record an activity entry", { action: entry.action, summary: entry.summary }, e);
  }
}

/** Labels for the activity log's "Area" filter. */
export const AUDIT_AREAS: Record<string, string> = {
  order: "Orders",
  payment: "Payments & refunds",
  product: "Products",
  category: "Categories",
  review: "Reviews",
  search: "Search words",
  export: "Exports",
  admin: "Admins",
  auth: "Admin sign-in",
  customer: "Customer accounts",
};
