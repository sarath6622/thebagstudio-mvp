"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteAccount, type DeleteAccountState } from "@/actions/account";
import { DELETE_CONFIRM_WORD } from "@/data/business";

/**
 * "Delete my account" (P5.1, D-081): a link that opens a confirm panel; the customer types DELETE.
 * The server checks everything again (open orders, staff accounts) and explains when it can't.
 */
export function DeleteAccount({ orderYears }: { orderYears: number }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<DeleteAccountState, FormData>(deleteAccount, {});
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm font-medium text-red-700 underline underline-offset-2">
        Delete my account
      </button>
    );
  }
  return (
    <form action={action} className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-3">
      <p className="text-sm text-red-900">
        <b>This can&apos;t be undone.</b> We&apos;ll erase your name, phone number, saved address, cart, reviews and photos, and sign you out
        everywhere. Records of past orders are kept for {orderYears} years because tax law requires them.
      </p>
      <label className="block">
        <span className="label">Type {DELETE_CONFIRM_WORD} to confirm</span>
        <input name="confirm" className="input mt-1 uppercase" autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
      </label>
      {state.error && <p role="alert" className="text-sm text-red-800">{state.error}</p>}
      <div className="flex gap-2">
        <button disabled={pending} className="btn h-11 flex-1 bg-red-700 text-white hover:bg-red-800">
          <Trash2 className="size-4" /> {pending ? "Deleting…" : "Delete my account"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="btn-outline h-11 px-4" disabled={pending}>Keep it</button>
      </div>
    </form>
  );
}
