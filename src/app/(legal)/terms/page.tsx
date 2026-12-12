import type { Metadata } from "next";
import Link from "next/link";
import { business } from "@/data/business";
import { Detail, PolicyPage } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Terms of use" };

/** Terms of use (P5.1, D-081). A plain-language draft for the owner (ideally with a lawyer) to confirm before launch. */
export default function TermsPage() {
  return (
    <PolicyPage
      title="Terms of use"
      intro={<>These terms apply when you use the {business.brand} website or buy from it. By logging in or placing an order you agree to them.</>}
    >
      <section>
        <h2>About us</h2>
        <p>
          This shop is run by <Detail value={business.legalName} />, <Detail value={business.address} />
          {business.gstin && <> (GSTIN {business.gstin})</>}. You can reach us through our <Link href="/contact">contact page</Link>.
        </p>
      </section>

      <section>
        <h2>Your account</h2>
        <ul>
          <li>You need to be 18 or over and have an Indian mobile number. We log you in with a one-time code sent to that number.</li>
          <li>Keep your phone secure: anyone who can read your codes can use your account. If you lose your phone, use <b>Log out of all devices</b> on your account page.</li>
          <li>You can delete your account at any time from your account page (see the <Link href="/privacy">privacy notice</Link> for what that removes).</li>
        </ul>
      </section>

      <section>
        <h2>Products and prices</h2>
        <ul>
          <li>Prices are in Indian rupees and include GST. Delivery charges, if any, are shown before you pay.</li>
          <li>We describe and photograph products as accurately as we can; colours can look slightly different on different screens.</li>
          <li>If a price or description is clearly wrong, or an item turns out to be out of stock, we may cancel the order and refund you in full.</li>
        </ul>
      </section>

      <section>
        <h2>Orders and payment</h2>
        <ul>
          <li>Your order is confirmed once the payment succeeds, or once you choose cash on delivery. We then send you the order&apos;s details on its order page.</li>
          <li>Online payments are handled by Razorpay (UPI, cards, net banking). We never see your card number or UPI PIN.</li>
          <li>Cancellations, returns and refunds work as described in our <Link href="/returns">returns &amp; refunds policy</Link>; delivery as in our <Link href="/shipping">shipping policy</Link>.</li>
        </ul>
      </section>

      <section>
        <h2>Reviews and photos</h2>
        <ul>
          <li>Only customers who bought a product can review it. Reviews must be honest and about the product; photos must be your own.</li>
          <li>By posting, you let us show your review and photos in the shop, with your first name. We may hide reviews that are abusive, off-topic, or share someone&apos;s personal details.</li>
        </ul>
      </section>

      <section>
        <h2>Fair use</h2>
        <p>Don&apos;t misuse the site: no automated scraping, attempts to break in or disrupt it, fake orders, or using someone else&apos;s phone number.</p>
      </section>

      <section>
        <h2>Our responsibility</h2>
        <p>
          We&apos;re responsible for delivering what you ordered as described, and for the rights you have under the Consumer Protection Act,
          2019, which these terms don&apos;t reduce. Beyond that, to the extent the law allows, our responsibility for an order is limited to
          the amount you paid for it.
        </p>
      </section>

      <section>
        <h2>Complaints and disputes</h2>
        <p>
          Tell us first through the <Link href="/contact">contact page</Link>: our Grievance Officer acknowledges complaints within 48 hours and
          aims to resolve them within a month. These terms are governed by Indian law, and disputes go to the courts where our registered office is.
        </p>
      </section>

      <section>
        <h2>Changes</h2>
        <p>We may update these terms; the date at the top shows the latest version, which applies to orders placed after it.</p>
      </section>
    </PolicyPage>
  );
}
