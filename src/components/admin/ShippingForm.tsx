"use client";

import { useActionState } from "react";
import { updateShipping, type FormState } from "@/actions/admin";

const COURIERS = ["DTDC", "India Post", "Delhivery", "Blue Dart", "Professional Couriers", "Shree Maruti", "Ekart", "Hand delivery"];

export function ShippingForm({ orderId, status, courier, trackingNumber }: { orderId: string; status: string; courier: string | null; trackingNumber: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(updateShipping.bind(null, orderId), {});
  const canShip = status === "PAID";
  return (
    <form action={action} className="space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="courier">Courier</label>
          <input id="courier" name="courier" list="couriers" defaultValue={courier ?? ""} placeholder="e.g. DTDC" className="input" />
          <datalist id="couriers">{COURIERS.map((c) => <option key={c} value={c} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="trackingNumber">Tracking number</label>
          <input id="trackingNumber" name="trackingNumber" defaultValue={trackingNumber ?? ""} placeholder="AWB number" className="input" autoComplete="off" />
        </div>
      </div>
      {canShip && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="markShipped" defaultChecked className="size-4 accent-navy" /> Also mark the order as shipped
        </label>
      )}
      {state.error && <p className="text-sm text-red-700" role="alert">{state.error}</p>}
      {state.ok && !pending && <p className="text-sm text-success" role="status">Saved.</p>}
      <button disabled={pending} className={canShip ? "btn-accent h-11" : "btn-primary h-11"}>
        {pending ? "Saving…" : canShip ? "Save & ship" : "Save tracking"}
      </button>
    </form>
  );
}
