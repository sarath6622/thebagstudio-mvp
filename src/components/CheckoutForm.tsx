"use client";

import { useActionState, useRef, useState } from "react";
import Link from "next/link";
import { Banknote, Check, ChevronDown, Loader2, Lock, MapPin, RotateCcw, ShieldCheck, ShoppingBag, UserRound } from "lucide-react";
import { placeOrder, type CheckoutState } from "@/actions/orders";
import { STATES, type PincodeInfo } from "@/lib/india";
import { cn } from "@/lib/utils";
import { Select } from "@/components/ui/Select";


type Defaults = Record<"name" | "phone" | "line1" | "line2" | "city" | "state" | "pincode", string>;

/**
 * Checkout step 2. One <form> wraps the address sections and both submit buttons:
 * desktop pays from the sticky summary on the right, phones from a fixed bottom bar
 * (the bottom nav is hidden on /checkout). `summary` is server-rendered by the page.
 */
export function CheckoutForm({
  checkoutKey,
  defaults,
  total,
  itemCount,
  summary,
}: {
  /** One-time key for this page (D-054): a repeated submit returns the same order. */
  checkoutKey: string;
  defaults: Defaults;
  total: string;
  itemCount: number;
  summary: React.ReactNode;
}) {
  const [state, action, pending] = useActionState<CheckoutState, FormData>(placeOrder, {});
  const cta = pending ? "Placing order…" : "Continue to payment";

  // PIN code → city + state. City is only overwritten if it's empty or we filled it ourselves.
  const [city, setCity] = useState(defaults.city);
  const [region, setRegion] = useState(defaults.state || "Kerala");
  const [pin, setPin] = useState<{ status: "idle" | "loading" | "found" | "missing"; info?: PincodeInfo }>({ status: "idle" });
  const autoCity = useRef<string | null>(null);
  const latest = useRef("");
  const cityRef = useRef(city);
  cityRef.current = city;

  async function onPin(value: string) {
    latest.current = value;
    if (!/^\d{6}$/.test(value)) return setPin({ status: "idle" });
    setPin({ status: "loading" });
    const info: PincodeInfo | null = await fetch(`/api/pincode/${value}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (latest.current !== value) return; // a newer PIN was typed meanwhile
    if (!info) return setPin({ status: "missing" });
    setPin({ status: "found", info });
    setRegion(info.state);
    const typed = cityRef.current.trim() && cityRef.current !== autoCity.current;
    if (!typed) {
      autoCity.current = info.city;
      setCity(info.city);
    }
  }

  return (
    <form action={action} className="mt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-8 lg:items-start">
      <input type="hidden" name="checkoutKey" value={state.checkoutKey ?? checkoutKey} />
      {/* Phones/tablets: order summary folds away above the form */}
      <details className="lg:hidden card mb-4 group">
        <summary className="flex items-center justify-between gap-3 p-4 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2 text-sm font-medium">
            <ShoppingBag className="size-4 text-navy" />
            Order summary · {itemCount} {itemCount === 1 ? "item" : "items"}
            <ChevronDown className="size-4 text-muted transition group-open:rotate-180" />
          </span>
          <span className="font-semibold tabular-nums">{total}</span>
        </summary>
        <div className="px-4 pb-4 border-t border-line pt-4">{summary}</div>
      </details>

      <div className="space-y-4">
        <Section icon={UserRound} title="Contact" hint="The courier will call this number if they can't find you.">
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Full name" name="name" defaultValue={defaults.name} autoComplete="name" />
            <Field
              label="Mobile number"
              name="phone"
              prefix="+91"
              type="tel"
              defaultValue={defaults.phone}
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={10}
              pattern="[6-9][0-9]{9}"
              title="10-digit mobile number"
              placeholder="98765 43210"
            />
          </div>
        </Section>

        <Section icon={MapPin} title="Delivery address" hint="We'll save it for your next order.">
          <div className="space-y-4">
            <Field
              label="Flat, house no., building, street"
              name="line1"
              defaultValue={defaults.line1}
              autoComplete="address-line1"
              placeholder="e.g. 1C, Heera Cyber Views"
            />
            <Field
              label="Area, landmark"
              optional
              name="line2"
              defaultValue={defaults.line2}
              autoComplete="address-line2"
              placeholder="e.g. Near Edachira junction"
            />
            <div className="grid gap-4 grid-cols-2 md:grid-cols-3">
              <Field
                label="PIN code"
                name="pincode"
                defaultValue={defaults.pincode}
                inputMode="numeric"
                autoComplete="postal-code"
                maxLength={6}
                pattern="[0-9]{6}"
                title="6-digit PIN code"
                onChange={(e) => {
                  e.target.value = e.target.value.replace(/\D/g, "");
                  onPin(e.target.value);
                }}
                suffix={
                  pin.status === "loading" ? (
                    <Loader2 className="size-4 animate-spin text-muted" aria-label="Looking up PIN code" />
                  ) : pin.status === "found" ? (
                    <Check className="size-4 text-success" aria-hidden />
                  ) : null
                }
              />
              <Field label="City" name="city" value={city} onChange={(e) => setCity(e.target.value)} autoComplete="address-level2" />
              <div className="col-span-2 md:col-span-1">
                <label className="label" htmlFor="state">State</label>
                <Select
                  id="state"
                  size="lg"
                  name="state"
                  required
                  value={region}
                  onChange={setRegion}
                  autoComplete="address-level1"
                  placeholder="Select state"
                  searchPlaceholder="Search states…"
                  options={STATES.map((s) => ({ value: s, label: s }))}
                />
              </div>
            </div>
            <p aria-live="polite" className={cn("text-sm -mt-1", pin.status === "missing" ? "text-gold-ink" : "text-muted", pin.status === "idle" || pin.status === "loading" ? "sr-only" : "")}>
              {pin.status === "found" && pin.info && <>PIN code found: {pin.info.city}, {pin.info.state}.</>}
              {pin.status === "missing" && "We couldn't find this PIN code. Please check it, or fill in city and state yourself."}
            </p>
          </div>
        </Section>

        {state.error && (
          <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-800">{state.error}</p>
        )}

        <PolicyNote className="lg:hidden" />
        <Reassurance className="lg:hidden" />
      </div>

      {/* Desktop: summary + the one primary action, sticky beside the form */}
      <aside className="hidden lg:block lg:sticky lg:top-32 space-y-4">
        <div className="card p-5">
          <h2 className="font-semibold">Order summary</h2>
          <div className="mt-4">{summary}</div>
          <button disabled={pending} className="btn-accent w-full h-12 mt-5">
            <Lock className="size-4" /> {cta}
          </button>
          <p className="mt-2.5 text-xs text-muted text-center">Pay by UPI, card, net banking or cash on delivery on the next step.</p>
          <PolicyNote className="mt-2" />
        </div>
        <Reassurance />
      </aside>

      {/* Phones/tablets: fixed pay bar */}
      <div className="lg:hidden h-20" aria-hidden />
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-line shadow-[0_-4px_16px_rgba(14,35,64,.06)] px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-2xl flex items-center gap-4">
          <div className="shrink-0">
            <p className="text-xs text-muted">Total</p>
            <p className="font-bold text-lg leading-tight tabular-nums">{total}</p>
          </div>
          <button disabled={pending} className="btn-accent flex-1 h-12 whitespace-nowrap">
            <Lock className="size-4" /> {cta}
          </button>
        </div>
      </div>
    </form>
  );
}

function Section({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-5 md:p-6">
      <div className="flex items-start gap-3 mb-5">
        <span className="grid place-items-center size-9 shrink-0 rounded-full bg-navy/5 text-navy">
          <Icon className="size-[18px]" />
        </span>
        <div>
          <h2 className="font-semibold leading-tight">{title}</h2>
          <p className="text-sm text-muted mt-0.5">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

/** What placing the order agrees to (P5.1): the terms and the delivery / returns rules. */
function PolicyNote({ className = "" }: { className?: string }) {
  return (
    <p className={cn("text-xs text-muted text-center", className)}>
      By placing this order you agree to our <Link href="/terms" className="underline underline-offset-2">Terms</Link>,{" "}
      <Link href="/shipping" className="underline underline-offset-2">Shipping</Link> and{" "}
      <Link href="/returns" className="underline underline-offset-2">Returns &amp; refunds</Link> policies.
    </p>
  );
}

function Reassurance({ className = "" }: { className?: string }) {
  const items = [
    { icon: ShieldCheck, text: "Secure payment" },
    { icon: Banknote, text: "Cash on delivery" },
    { icon: RotateCcw, text: "7-day easy returns" },
  ];
  return (
    <ul className={`grid grid-cols-3 gap-2 text-center text-xs text-muted ${className}`}>
      {items.map(({ icon: Icon, text }) => (
        <li key={text} className="flex flex-col items-center gap-1.5 rounded-xl bg-white/60 border border-line px-2 py-3">
          <Icon className="size-[18px] text-navy" />
          {text}
        </li>
      ))}
    </ul>
  );
}

function Field({
  label,
  name,
  optional = false,
  prefix,
  suffix,
  ...rest
}: { label: string; name: string; optional?: boolean; prefix?: string; suffix?: React.ReactNode } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "prefix">) {
  return (
    <div>
      <label className="label" htmlFor={name}>
        {label} {optional && <span className="text-muted font-normal">(optional)</span>}
      </label>
      {prefix ? (
        <div className="flex h-12 rounded-xl border border-line bg-white overflow-hidden transition focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/15">
          <span className="grid place-items-center px-3.5 border-r border-line text-sm font-medium text-muted bg-sand/50">{prefix}</span>
          <input id={name} name={name} required={!optional} className="flex-1 min-w-0 px-3.5 text-[16px] outline-none bg-transparent placeholder:text-muted/70" {...rest} />
        </div>
      ) : suffix !== undefined ? (
        <div className="relative">
          <input id={name} name={name} required={!optional} className="input pr-10" {...rest} />
          <span className="absolute inset-y-0 right-3.5 grid place-items-center pointer-events-none">{suffix}</span>
        </div>
      ) : (
        <input id={name} name={name} required={!optional} className="input" {...rest} />
      )}
    </div>
  );
}
