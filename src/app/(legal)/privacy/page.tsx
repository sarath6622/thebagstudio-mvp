import type { Metadata } from "next";
import Link from "next/link";
import { business, policy } from "@/data/business";
import { Detail, PolicyPage } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Privacy notice" };

/**
 * Privacy notice (DPDP Act 2023 + DPDP Rules 2025; P5.1, D-081). Written to rule 3's checklist: each item of
 * personal data and what it's for, how to withdraw consent, how to use your rights, how to complain to the Data
 * Protection Board. A draft for the owner (ideally with a lawyer) to confirm before launch.
 * Keep it true: if the code starts collecting or sharing something new, add it here and bump POLICY_VERSION.
 */
export default function PrivacyPage() {
  const g = business.grievanceOfficer;
  return (
    <PolicyPage
      title="Privacy notice"
      intro={
        <>
          This notice explains what personal data {business.brand} collects, why, who it&apos;s shared with, how long it&apos;s kept and
          how you can see, correct or delete it. You&apos;re shown it before you log in; logging in, or placing an order, means you agree to it.
        </>
      }
    >
      <section>
        <h2>Who is responsible for your data</h2>
        <p>
          <Detail value={business.legalName} /> (trading as {business.brand}), <Detail value={business.address} />. Under India&apos;s Digital
          Personal Data Protection Act, 2023, we are the &ldquo;Data Fiduciary&rdquo; for the data described here.
        </p>
        <p>Questions about your data: <Link href="#grievance">our Grievance Officer</Link>, below.</p>
      </section>

      <section>
        <h2>What we collect, and what for</h2>
        <table>
          <thead>
            <tr><th>Data</th><th>Why we need it</th></tr>
          </thead>
          <tbody>
            <tr><td>Mobile number</td><td>To log you in with a one-time code (there are no passwords), and to contact you about your orders.</td></tr>
            <tr><td>Your name</td><td>To greet you in the shop, and on your reviews (first name only is shown).</td></tr>
            <tr><td>Delivery name, phone and address</td><td>To deliver your order, and on the order&apos;s invoice. We save your latest address to fill in checkout next time.</td></tr>
            <tr><td>Orders and payments: items, amounts, payment method, payment and refund references</td><td>To take payment, deliver, handle cancellations, returns and refunds, and keep the accounts that tax law requires. Card numbers, UPI PINs and bank logins go to the payment gateway only; we never see them.</td></tr>
            <tr><td>Your cart</td><td>So it&apos;s still there when you come back.</td></tr>
            <tr><td>Reviews and review photos you post</td><td>To show other shoppers, with your first name. Only customers who bought the product can review it.</td></tr>
            <tr><td>Sign-in records: IP address, browser and device type, and when you signed in and were last active</td><td>To keep your account safe, show you your signed-in devices, and stop abuse such as fake sign-ups and bots.</td></tr>
            <tr><td>Searches you make in the shop: the words, how many products were found and which one you opened</td><td>To show your recent searches, suggest popular searches to everyone (only once people on several different networks searched the same thing, never linked to you) and improve search. Searches that look like phone numbers or PIN codes aren&apos;t recorded.</td></tr>
            <tr><td>Products you open</td><td>To show &ldquo;Recently viewed&rdquo; and to put the kinds of products you look at first in search results. You can clear both on your account page.</td></tr>
            <tr><td>A random device identifier, in a cookie</td><td>To link your recent searches and viewed products to your device while you&apos;re not logged in, and to count searches by people rather than page refreshes. It contains no personal details.</td></tr>
            <tr><td>Technical error reports</td><td>To find and fix problems on the site. Phone numbers, addresses and similar details are removed before a report is sent.</td></tr>
          </tbody>
        </table>
        <p>We don&apos;t sell your data, show you advertising, or use it for marketing messages.</p>
      </section>

      <section>
        <h2>Why we&apos;re allowed to use it</h2>
        <p>
          Your consent, which you give by logging in or placing an order after seeing this notice, and the uses the law allows without separate
          consent: data you give us to place an order, used for that order (section 7(a) of the Act), and keeping records the law requires.
        </p>
      </section>

      <section>
        <h2>Who we share it with</h2>
        <p>Only the companies that help us run the shop, each for its own part, and the authorities when the law requires it:</p>
        <ul>
          <li><b>Razorpay</b>: payments and refunds (amount, order, and the details you enter on its payment page).</li>
          <li><b>Courier partners</b>: delivery (name, phone and address on the order).</li>
          <li><b>SMS provider</b> (MSG91): sends your login codes (your mobile number and the code).</li>
          <li><b>Cloudflare Turnstile</b>: checks that a login is made by a person, not a bot.</li>
          <li><b>Vercel</b> (hosting and photo storage), <b>Neon</b> (database) and <b>Sentry</b> (error reports): the services the shop runs on.</li>
          <li><b>India Post</b>: only the PIN code you type, to fill in your city and state.</li>
        </ul>
        <p>Some of these companies store or process data outside India (for example in Singapore or the United States), as the Act allows.</p>
      </section>

      <section>
        <h2>How long we keep it</h2>
        <ul>
          <li><b>Orders, payments and refunds</b>, with their delivery details: {policy.retention.orderYears} years, because tax law (GST) requires these records. This applies even if you delete your account.</li>
          <li><b>Login codes and sign-in records</b>: one year after they end, as the DPDP Rules require for records of processing. Then they&apos;re deleted automatically.</li>
          <li><b>Your account, saved address, cart and reviews</b>: until you delete your account (or ask us to).</li>
          <li><b>Searches and products you viewed</b>: {policy.retention.historyDays} days, then deleted automatically. You can clear them sooner on your account page; deleting your account deletes your viewed products and unlinks your searches from you.</li>
          <li><b>Error reports</b>: up to 90 days with our error-tracking provider.</li>
        </ul>
      </section>

      <section>
        <h2>Your rights, and how to use them</h2>
        <ul>
          <li><b>See your data:</b> <Link href="/account">Your account</Link> → <b>Download my data</b> gives you a copy of everything above that we hold about you.</li>
          <li><b>Correct it:</b> change your name on <Link href="/account">your account</Link> page and your address at checkout; for anything else, contact our Grievance Officer.</li>
          <li><b>Delete it / withdraw consent:</b> <Link href="/account">Your account</Link> → <b>Delete my account</b>. We erase your name, phone number, saved address, cart, reviews and photos, and sign-in records at once. Orders are kept for the period above, as the law requires. Withdrawing consent doesn&apos;t affect what was done before, and without an account you can&apos;t log in or order.</li>
          <li><b>Nominate someone</b> to act for you if you die or can&apos;t act yourself: tell our Grievance Officer who.</li>
          <li><b>Complain:</b> to our Grievance Officer first. We&apos;ll reply as soon as we can, and within 90 days at the most. If you&apos;re not satisfied, you can complain to the Data Protection Board of India.</li>
        </ul>
      </section>

      <section>
        <h2>Children</h2>
        <p>The shop is for adults (18 and over). If you&apos;re under 18, please ask a parent or guardian to order for you.</p>
      </section>

      <section>
        <h2>How we protect it</h2>
        <p>
          Everything travels encrypted (HTTPS). Login codes and sign-in tokens are stored only in a scrambled (hashed) form. Staff access needs
          a second step (an authenticator app), and every change staff make is logged. If a breach ever affects your data, we&apos;ll tell you
          and the Data Protection Board without delay, with what happened and what you can do.
        </p>
      </section>

      <section>
        <h2>Changes to this notice</h2>
        <p>When we change it, the date at the top changes and you&apos;ll see the new notice the next time you log in.</p>
      </section>

      <section id="grievance" className="scroll-mt-24">
        <h2>Grievance Officer</h2>
        <p>
          <Detail value={g.name} />, {g.designation}
          <br />
          Email: <Detail value={g.email} />
          {g.phone && <><br />Phone: {g.phone}</>}
          <br />
          <Detail value={business.legalName} />, <Detail value={business.address} />
        </p>
        <p>Write to this address for any question, correction, deletion or complaint about your personal data, or a suspected misuse of it.</p>
      </section>
    </PolicyPage>
  );
}
