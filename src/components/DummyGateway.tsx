"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Landmark, Smartphone, Banknote, ShieldCheck, FlaskConical } from "lucide-react";
import { confirmCod, confirmOnlinePayment, reportPaymentFailure } from "@/actions/orders";
import { testGatewayCharge } from "@/actions/test-gateway";
import { cn } from "@/lib/utils";
import { CheckoutSteps } from "./CheckoutSteps";

const METHODS = [
  { id: "UPI", label: "UPI", hint: "GPay, PhonePe, Paytm", icon: Smartphone },
  { id: "CARD", label: "Credit / Debit card", hint: "Visa, Mastercard, RuPay", icon: CreditCard },
  { id: "NETBANKING", label: "Net banking", hint: "All major banks", icon: Landmark },
  { id: "COD", label: "Cash on delivery", hint: "Pay when it arrives", icon: Banknote },
] as const;

/**
 * Test checkout (D-053). Plays the part of Razorpay's checkout: the "gateway" (testGatewayCharge) takes the
 * payment and returns a signed result, which goes through the same verification as a real payment
 * (confirmOnlinePayment). The browser can't mark an order paid on its own. Razorpay Checkout replaces this in P1.1.
 */
export function DummyGateway({ orderId, orderNumber, amount, failed }: { orderId: string; orderNumber: string; amount: string; failed: boolean }) {
  const [method, setMethod] = useState<(typeof METHODS)[number]["id"]>("UPI");
  const [error, setError] = useState(failed ? "Your last payment attempt failed. Please try again." : "");
  const [pending, start] = useTransition();
  const router = useRouter();

  const pay = (outcome: "success" | "failure") =>
    start(async () => {
      setError("");
      let res: { ok: boolean; error?: string };
      if (method === "COD") {
        res = await confirmCod(orderId);
      } else {
        const charged = await testGatewayCharge(orderId, method, outcome);
        if (charged.ok) res = await confirmOnlinePayment(orderId, charged.payload);
        else if ("providerPaymentId" in charged) res = await reportPaymentFailure(orderId, { providerPaymentId: charged.providerPaymentId });
        else res = charged;
      }
      if (res.ok) router.replace(`/orders/${orderId}?placed=1`);
      else setError(res.error ?? "Payment failed");
    });

  return (
    <div className="mx-auto max-w-md px-4 py-6 md:py-12">
      <div className="mb-4"><CheckoutSteps step={3} /></div>
      <div className="rounded-xl border border-dashed border-accent bg-accent/10 px-4 py-2.5 text-xs flex items-center gap-2">
        <FlaskConical className="size-4 shrink-0" />
        Test payment gateway — no real money is charged.
      </div>
      <div className="card mt-4 overflow-hidden">
        <div className="bg-navy text-white px-5 py-4">
          <p className="text-xs text-white/70">Paying The Bag Studio · Order {orderNumber}</p>
          <p className="font-display text-3xl font-bold mt-1 text-gold-light">{amount}</p>
        </div>
        <div className="p-5 space-y-2">
          <p className="text-sm font-semibold mb-2">Choose a payment method</p>
          {METHODS.map((m) => (
            <label
              key={m.id}
              className={cn(
                "flex items-center gap-3 rounded-xl border p-3.5 cursor-pointer transition",
                method === m.id ? "border-ink ring-1 ring-ink bg-sand/40" : "border-line",
              )}
            >
              <input type="radio" name="method" className="sr-only" checked={method === m.id} onChange={() => setMethod(m.id)} />
              <m.icon className="size-5 text-brand" />
              <span className="flex-1">
                <span className="block text-sm font-medium">{m.label}</span>
                <span className="block text-xs text-muted">{m.hint}</span>
              </span>
              <span className={cn("size-4 rounded-full border-2", method === m.id ? "border-ink border-[5px]" : "border-line")} />
            </label>
          ))}
          {error && <p className="text-sm text-red-700 pt-2">{error}</p>}
          <button onClick={() => pay("success")} disabled={pending} className="btn-accent w-full h-12 mt-3">
            {pending ? "Processing…" : method === "COD" ? "Place order (Cash on delivery)" : `Pay ${amount}`}
          </button>
          {method !== "COD" && (
            <button onClick={() => pay("failure")} disabled={pending} className="w-full text-xs text-muted underline pt-1">
              Simulate a failed payment
            </button>
          )}
          <p className="flex items-center justify-center gap-1.5 text-xs text-muted pt-2">
            <ShieldCheck className="size-3.5" /> Secured checkout
          </p>
        </div>
      </div>
    </div>
  );
}
