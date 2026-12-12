import type { Metadata } from "next";
import Link from "next/link";
import { policy } from "@/data/business";
import { formatINR } from "@/lib/money";
import { PolicyPage } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Returns, cancellations and refunds" };

/** Cancellation and refund policy (Razorpay requires one; P5.1, D-081). Cancellation rules follow lib/order-state.ts. */
export default function ReturnsPage() {
  return (
    <PolicyPage title="Returns, cancellations and refunds" intro={<>Changed your mind, or something isn&apos;t right? Here&apos;s how it works.</>}>
      <section>
        <h2>Cancelling an order</h2>
        <ul>
          <li><b>Not paid yet:</b> cancel it yourself from the order page under <Link href="/orders">My orders</Link>. Unpaid orders are also cancelled automatically after {policy.unpaidHoldMinutes} minutes, and their items go back on sale.</li>
          <li><b>Paid, not shipped yet:</b> <Link href="/contact">contact us</Link> with the order number. We cancel it and refund the full amount, delivery charge included.</li>
          <li><b>Already shipped:</b> it can&apos;t be cancelled any more, but you can refuse the delivery or return it as below.</li>
        </ul>
      </section>

      <section>
        <h2>Returns: {policy.returnDays} days</h2>
        <ul>
          <li>You can return an item within {policy.returnDays} days of delivery if it&apos;s unused, in its original condition, with its tags and packaging.</li>
          <li>Not returnable once used: bottles, flasks and other drinkware (for hygiene).</li>
          <li>To start a return, <Link href="/contact">contact us</Link> with your order number and what you&apos;d like to return. We arrange a pickup where our courier serves your PIN code; otherwise we&apos;ll tell you where to send it.</li>
          <li>Return shipping is free if the item was damaged, defective or not what you ordered. Otherwise {formatINR(policy.returnShippingFee)} is taken off the refund.</li>
          <li>We don&apos;t do direct exchanges: return the item and place a new order for the one you want.</li>
        </ul>
      </section>

      <section>
        <h2>Damaged, defective or wrong item</h2>
        <p>
          Tell us within {policy.damagedReportHours} hours of delivery, with photos of the item and the parcel. We&apos;ll send a replacement or
          refund you in full, including the delivery charge, whichever you prefer.
        </p>
      </section>

      <section>
        <h2>Refunds</h2>
        <ul>
          <li>We refund within 2 working days of the returned item reaching us and passing a quick check, or at once for a cancellation.</li>
          <li>Online payments are refunded to the same UPI account, card or bank account. Your bank usually shows it within {policy.refundDays}.</li>
          <li>Cash on delivery orders are refunded to a UPI ID or bank account you give us.</li>
          <li>The order page shows each refund and its progress.</li>
        </ul>
      </section>
    </PolicyPage>
  );
}
