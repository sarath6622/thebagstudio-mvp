"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Banknote, FlaskConical, ShieldCheck, Smartphone } from "lucide-react";
import { confirmCod, confirmOnlinePayment, reportPaymentFailure } from "@/actions/orders";
import { cn } from "@/lib/utils";
import { CheckoutSteps } from "./CheckoutSteps";

// The parts of Razorpay Checkout (checkout.js) we use. https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/
type RzpSuccess = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RzpFailure = { error?: { description?: string; metadata?: { payment_id?: string } } };
type RzpInstance = { open(): void; on(event: "payment.failed", cb: (r: RzpFailure) => void): void };
declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RzpInstance;
  }
}

const SCRIPT = "https://checkout.razorpay.com/v1/checkout.js";
let loading: Promise<boolean> | null = null;
/** Load checkout.js once; resolves false if it can't load (offline, blocked). A failed load can be retried. */
function loadCheckout() {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve(true);
  loading ??= new Promise<boolean>((resolve) => {
    const s = document.createElement("script");
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => {
      loading = null;
      s.remove();
      resolve(false);
    };
    document.body.appendChild(s);
  });
  return loading;
}

const METHODS = [
  { id: "ONLINE", label: "Pay online", hint: "UPI, cards, net banking, wallets", icon: Smartphone },
  { id: "COD", label: "Cash on delivery", hint: "Pay when it arrives", icon: Banknote },
] as const;

/**
 * Payment page with Razorpay Checkout (D-055). Razorpay's own window takes the payment; its signed result goes
 * to confirmOnlinePayment, which checks the signature and asks Razorpay for the amount before the order is
 * marked paid (D-053). The browser never decides that an order is paid.
 */
export function RazorpayCheckout(props: {
  orderId: string;
  orderNumber: string;
  amount: string;
  failed: boolean;
  keyId: string;
  providerOrderId: string;
  amountPaise: number;
  testMode: boolean;
  site: string;
  prefill: { name: string; contact: string };
}) {
  const { orderId, orderNumber, amount } = props;
  const [method, setMethod] = useState<(typeof METHODS)[number]["id"]>("ONLINE");
  const [error, setError] = useState(props.failed ? "Your last payment attempt failed. Please try again." : "");
  const [open, setOpen] = useState(false); // Razorpay's window is showing
  const [pending, start] = useTransition();
  const router = useRouter();
  const lastFailure = useRef("");

  useEffect(() => {
    loadCheckout(); // warm up so the tap opens instantly
  }, []);

  const done = () => router.replace(`/orders/${orderId}?placed=1`);

  const payOnline = async () => {
    setError("");
    setOpen(true);
    if (!(await loadCheckout()) || !window.Razorpay) {
      setOpen(false);
      setError("Couldn't load the payment window. Check your connection and try again.");
      return;
    }
    const rzp = new window.Razorpay({
      key: props.keyId,
      order_id: props.providerOrderId,
      amount: props.amountPaise,
      currency: "INR",
      name: "The Bag Studio",
      description: `Order ${orderNumber}`,
      prefill: props.prefill,
      notes: { orderNumber, site: props.site },
      theme: { color: "#222224" },
      modal: { confirm_close: true, ondismiss: () => setOpen(false) },
      handler: (r: RzpSuccess) =>
        start(async () => {
          setOpen(false);
          const res = await confirmOnlinePayment(orderId, {
            providerOrderId: r.razorpay_order_id,
            providerPaymentId: r.razorpay_payment_id,
            signature: r.razorpay_signature,
          });
          if (res.ok) done();
          else setError(res.error);
        }),
    });
    // Razorpay keeps its window open so the customer can try again; we only record the failure.
    rzp.on("payment.failed", (r) => {
      const pid = r.error?.metadata?.payment_id;
      if (pid && pid === lastFailure.current) return;
      lastFailure.current = pid ?? "";
      setError(r.error?.description ? `Payment failed: ${r.error.description}` : "Payment failed. Please try again.");
      reportPaymentFailure(orderId, { providerPaymentId: pid }).catch(() => {});
    });
    rzp.open();
  };

  const payCod = () =>
    start(async () => {
      setError("");
      const res = await confirmCod(orderId);
      if (res.ok) done();
      else setError(res.error);
    });

  const busy = pending || open;

  return (
    <div className="mx-auto max-w-md px-4 py-6 md:py-12">
      <div className="mb-4"><CheckoutSteps step={3} /></div>
      {props.testMode && (
        <div className="rounded-xl border border-dashed border-accent bg-accent/10 px-4 py-2.5 text-xs flex items-center gap-2">
          <FlaskConical className="size-4 shrink-0" />
          Razorpay test mode — no real money is charged.
        </div>
      )}
      <div className="card mt-4 overflow-hidden">
        <div className="bg-navy text-white px-5 py-4">
          <p className="text-xs text-white/70">Paying The Bag Studio · Order {orderNumber}</p>
          <p className="font-display text-3xl font-bold mt-1 text-gold-light">{amount}</p>
        </div>
        <div className="p-5 space-y-2">
          <p className="text-sm font-semibold mb-2">Choose how to pay</p>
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
          {error && <p role="alert" className="text-sm text-red-700 pt-2">{error}</p>}
          <button onClick={method === "COD" ? payCod : payOnline} disabled={busy} className="btn-accent w-full h-12 mt-3">
            {pending ? "Confirming…" : open ? "Complete payment in the Razorpay window" : method === "COD" ? "Place order (Cash on delivery)" : `Pay ${amount}`}
          </button>
          <p className="flex items-center justify-center gap-1.5 text-xs text-muted pt-2">
            <ShieldCheck className="size-3.5" /> Payments secured by Razorpay
          </p>
        </div>
      </div>
    </div>
  );
}
