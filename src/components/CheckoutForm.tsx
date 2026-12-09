"use client";

import { useActionState } from "react";
import { Lock } from "lucide-react";
import { placeOrder, type CheckoutState } from "@/actions/orders";

const STATES = [
  "Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Goa","Gujarat","Haryana","Himachal Pradesh","Jharkhand",
  "Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan",
  "Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal","Andaman and Nicobar Islands",
  "Chandigarh","Dadra and Nagar Haveli and Daman and Diu","Delhi","Jammu and Kashmir","Ladakh","Lakshadweep","Puducherry",
];

type Defaults = Record<"name" | "phone" | "line1" | "line2" | "city" | "state" | "pincode", string>;

export function CheckoutForm({ defaults, total }: { defaults: Defaults; total: string }) {
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrder, {});
  return (
    <form action={action} className="card p-5 space-y-4">
      <h2 className="font-semibold">Delivery address</h2>
      <Field label="Full name" name="name" defaultValue={defaults.name} autoComplete="name" />
      <Field label="Mobile number (10 digits)" name="phone" type="tel" defaultValue={defaults.phone} inputMode="numeric" autoComplete="tel-national" maxLength={10} pattern="[0-9]{10}" />
      <Field label="Flat, house no., building, street" name="line1" defaultValue={defaults.line1} autoComplete="address-line1" />
      <Field label="Area, landmark (optional)" name="line2" defaultValue={defaults.line2} autoComplete="address-line2" required={false} />
      <div className="grid grid-cols-2 gap-3">
        <Field label="PIN code" name="pincode" defaultValue={defaults.pincode} inputMode="numeric" autoComplete="postal-code" maxLength={6} pattern="[0-9]{6}" />
        <Field label="City" name="city" defaultValue={defaults.city} autoComplete="address-level2" />
      </div>
      <div>
        <label className="label" htmlFor="state">State</label>
        <select id="state" name="state" defaultValue={defaults.state || "Kerala"} required className="input" autoComplete="address-level1">
          <option value="" disabled>Select state</option>
          {STATES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {state.error && <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-800">{state.error}</p>}
      <button disabled={pending} className="btn-accent w-full h-12">
        <Lock className="size-4" /> {pending ? "Placing order…" : `Continue to payment · ${total}`}
      </button>
    </form>
  );
}

function Field({ label, name, required = true, ...rest }: { label: string; name: string; required?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} required={required} className="input" {...rest} />
    </div>
  );
}
