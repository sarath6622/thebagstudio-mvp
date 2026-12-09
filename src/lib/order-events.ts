import "server-only";
import type { Prisma, PrismaClient } from "@prisma/client";
import { ORDER_STATUS_LABEL } from "./utils";

type Client = PrismaClient | Prisma.TransactionClient;

/** Append a line to an order's history (shown on the admin order page). */
export function logOrderEvent(
  client: Client,
  orderId: string,
  e: { message?: string; status?: string; actor: "customer" | "admin" | "system" },
) {
  return client.orderEvent.create({
    data: {
      orderId,
      status: e.status ?? null,
      actor: e.actor,
      message: e.message ?? `Status changed to ${ORDER_STATUS_LABEL[e.status ?? ""] ?? e.status}`,
    },
  });
}
