"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { db } from "@/lib/db";
import { endSession, requireUser } from "@/lib/auth";
import { clientIp } from "@/lib/client-ip";
import { deleteMyAccount, OpenOrderError } from "@/lib/my-data";
import { deleteImages } from "@/lib/uploads";
import { reviewsChanged } from "@/lib/storefront";
import { log } from "@/lib/log";
import { DELETE_CONFIRM_WORD as CONFIRM_WORD } from "@/data/business";

export type DeleteAccountState = { error?: string };

/**
 * "Delete my account" (P5.1, D-081). Only ever the signed-in customer's own account; the rules (open orders,
 * staff) are in lib/my-data.ts. Recorded in the activity log without the phone or name, as proof the request was
 * carried out.
 */
export async function deleteAccount(_: DeleteAccountState, form: FormData): Promise<DeleteAccountState> {
  const user = await requireUser("/account");
  if (String(form.get("confirm") ?? "").trim().toUpperCase() !== CONFIRM_WORD) return { error: `Type ${CONFIRM_WORD} to confirm.` };

  let result: Awaited<ReturnType<typeof deleteMyAccount>>;
  try {
    result = await deleteMyAccount(user.id);
  } catch (e) {
    if (e instanceof OpenOrderError) return { error: "An order was just placed on this account. Finish or cancel it first." };
    throw e;
  }
  if (!result.ok) return { error: result.reason };

  const h = await headers();
  await db.auditLog
    .create({
      data: {
        actorId: user.id,
        actorLabel: "Customer (account deleted)",
        action: "customer.delete_account",
        entity: "customer",
        entityId: user.id,
        summary: `A customer deleted their account (${result.photoUrls.length} review photo${result.photoUrls.length === 1 ? "" : "s"} removed; orders kept for tax records)`,
        ip: clientIp(h),
        userAgent: h.get("user-agent")?.slice(0, 300) ?? null,
      },
    })
    .catch((e) => log.error("audit", "couldn't record an account deletion", { userId: user.id }, e));

  await deleteImages(result.photoUrls);
  reviewsChanged();
  log.info("account", "customer deleted their account", { userId: user.id });
  await endSession(); // the session row is already gone; this clears the cookie
  refresh(); // never revalidatePath("/", "layout") here (D-078)
  redirect("/account-deleted");
}
