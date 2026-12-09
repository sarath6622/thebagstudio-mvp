"use client";

import { useActionState } from "react";
import { saveAdminNote, type FormState } from "@/actions/admin";

export function AdminNoteForm({ orderId, note }: { orderId: string; note: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveAdminNote.bind(null, orderId), {});
  return (
    <form action={action} className="space-y-2">
      <textarea
        name="note"
        defaultValue={note ?? ""}
        rows={3}
        placeholder="e.g. Customer asked for gift wrap"
        className="input h-auto py-2.5"
      />
      <div className="flex items-center gap-3">
        <button disabled={pending} className="btn-outline h-10">{pending ? "Saving…" : "Save note"}</button>
        {state.ok && !pending && <span className="text-sm text-success" role="status">Saved.</span>}
      </div>
    </form>
  );
}
