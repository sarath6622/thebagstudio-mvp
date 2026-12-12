import type { Metadata } from "next";
import Link from "next/link";
import { Mail, Phone, MapPin, Clock } from "lucide-react";
import { business } from "@/data/business";
import { Detail, PolicyPage } from "@/components/PolicyPage";

export const metadata: Metadata = { title: "Contact us" };

/**
 * Contact us (Razorpay requires it; the Consumer Protection (E-Commerce) Rules 2020 require the legal name,
 * address, customer care and grievance officer to be shown; P5.1, D-081).
 */
export default function ContactPage() {
  const g = business.grievanceOfficer;
  const tel = business.phone?.replace(/[^\d+]/g, "");
  return (
    <PolicyPage title="Contact us" intro={<>Questions about an order, a return or a product? We&apos;re happy to help. Please have your order number handy (it starts with TBS-).</>}>
      <section>
        <h2>Customer care</h2>
        <ul className="!list-none !pl-0 space-y-3">
          <li className="flex gap-3"><Phone className="size-5 shrink-0 text-navy" /> {tel ? <a href={`tel:${tel}`}>{business.phone}</a> : <Detail value={null} />}</li>
          <li className="flex gap-3"><Mail className="size-5 shrink-0 text-navy" /> {business.email ? <a href={`mailto:${business.email}`}>{business.email}</a> : <Detail value={null} />}</li>
          <li className="flex gap-3"><Clock className="size-5 shrink-0 text-navy" /> {business.hours}</li>
          <li className="flex gap-3"><MapPin className="size-5 shrink-0 text-navy" /> <span><Detail value={business.legalName} /> ({business.brand})<br /><Detail value={business.address} /></span></li>
        </ul>
        {business.gstin && <p className="text-sm text-muted">GSTIN {business.gstin}</p>}
      </section>

      <section id="grievance" className="scroll-mt-24">
        <h2>Grievance Officer</h2>
        <p>If we haven&apos;t sorted out a problem, or it&apos;s about your personal data, write to our Grievance Officer:</p>
        <p>
          <Detail value={g.name} />, {g.designation}
          <br />
          {g.email ? <a href={`mailto:${g.email}`}>{g.email}</a> : <>Email: <Detail value={null} /></>}
          {g.phone && <><br />{g.phone}</>}
        </p>
        <p>We acknowledge every complaint within 48 hours and aim to resolve it within a month.</p>
      </section>

      <section>
        <h2>Your data</h2>
        <p>
          You can download or delete your data yourself on <Link href="/account">your account</Link> page. The <Link href="/privacy">privacy notice</Link> explains what we keep and why.
        </p>
      </section>
    </PolicyPage>
  );
}
