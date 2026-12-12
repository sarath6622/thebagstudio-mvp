"use client";

import { useEffect } from "react";
import Link from "next/link";
import { reportClientError } from "@/lib/report-client-error";
import { TriangleAlert } from "lucide-react";

/**
 * Any page that fails (store or admin) shows this inside the normal layout instead of Next's bare
 * "Application error" (D-071). The error goes to Sentry; the reference is the digest Next gives server
 * errors, which also appears in the server log, so a customer's screenshot can be matched to it.
 */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-md px-4 py-20 text-center">
      <div className="mx-auto grid place-items-center size-16 rounded-full bg-sand">
        <TriangleAlert className="size-7 text-brand" />
      </div>
      <h1 className="font-display text-2xl font-bold mt-4">Something went wrong</h1>
      <p className="text-muted text-sm mt-1">
        Sorry, this page didn&apos;t load. Please try again. If you were paying, check My orders before paying again.
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <button type="button" onClick={reset} className="btn-accent h-12 px-6">Try again</button>
        <Link href="/" className="btn-outline h-12 px-6">Home</Link>
      </div>
      {error.digest && <p className="text-xs text-muted mt-6">Reference: {error.digest}</p>}
    </div>
  );
}
