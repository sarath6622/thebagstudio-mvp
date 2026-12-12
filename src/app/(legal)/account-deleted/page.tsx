import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { policy } from "@/data/business";

export const metadata: Metadata = { title: "Account deleted", robots: { index: false } };

/** Where "Delete my account" lands (P5.1, D-081). */
export default function AccountDeletedPage() {
  return (
    <div className="card p-6 text-center space-y-3 max-w-lg mx-auto">
      <CheckCircle2 className="size-10 text-success mx-auto" />
      <h1 className="font-display text-2xl font-bold">Your account has been deleted</h1>
      <p className="text-ink/85">
        We&apos;ve erased your name, phone number, saved address, cart, reviews and photos, and signed you out everywhere. Records of past orders
        are kept for {policy.retention.orderYears} years because tax law requires them.
      </p>
      <p className="text-sm text-muted">You&apos;re welcome back any time: logging in with your number starts a new account.</p>
      <Link href="/" className="btn-primary h-11 px-6 inline-flex">Back to the shop</Link>
    </div>
  );
}
