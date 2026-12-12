import type { Metadata } from "next";
import Link from "next/link";
import { policy } from "@/data/business";
import { formatINR } from "@/lib/money";
import { PolicyPage } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Shipping policy" };

/** Shipping policy (P5.1, D-081). The charges come from lib/money.ts, the same numbers checkout uses. */
export default function ShippingPage() {
  return (
    <PolicyPage title="Shipping policy" intro={<>We deliver {policy.shipsTo}.</>}>
      <section>
        <h2>Delivery charges</h2>
        <ul>
          <li><b>Free delivery</b> on orders of {formatINR(policy.freeShippingAbove)} or more.</li>
          <li>Below that, delivery costs {formatINR(policy.shippingFee)} per order. You see the exact charge before you pay.</li>
          <li>Cash on delivery is available, at no extra charge.</li>
        </ul>
      </section>

      <section>
        <h2>How long it takes</h2>
        <ul>
          <li>We pack and hand your order to the courier within {policy.dispatchDays} of it being confirmed.</li>
          <li>Delivery then takes {policy.deliveryDays}.</li>
          <li>Remote areas, holidays and weather can add a few days; we&apos;ll keep you posted if that happens.</li>
        </ul>
      </section>

      <section>
        <h2>Tracking your order</h2>
        <p>
          Once your order ships, its page under <Link href="/orders">My orders</Link> shows the courier and the tracking number.
        </p>
      </section>

      <section>
        <h2>If something goes wrong</h2>
        <ul>
          <li>If the parcel arrives open or damaged, you can refuse it, or accept it and tell us within {policy.damagedReportHours} hours with photos (see <Link href="/returns">returns &amp; refunds</Link>).</li>
          <li>If the courier can&apos;t deliver (wrong address, no one available after several attempts), we&apos;ll contact you. If it comes back to us, we refund a prepaid order in full, or send it again if you prefer.</li>
        </ul>
      </section>
    </PolicyPage>
  );
}
