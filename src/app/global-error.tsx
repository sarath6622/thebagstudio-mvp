"use client";

import { useEffect } from "react";
import { reportClientError } from "@/lib/report-client-error";

/**
 * Last resort when the root layout itself fails (D-071): no header, fonts or Tailwind classes can be
 * relied on, so it's plain inline styles. The error goes to Sentry.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#fff", color: "#222224" }}>
        <div style={{ maxWidth: 420, margin: "0 auto", padding: "80px 16px", textAlign: "center" }}>
          <h1 style={{ fontSize: 24, margin: 0 }}>Something went wrong</h1>
          <p style={{ color: "#6b6b70", fontSize: 14 }}>Sorry, The Bag Studio didn&apos;t load. Please try again in a minute.</p>
          {/* A plain link (not next/link): a full reload is what fixes a broken root layout. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" style={{ display: "inline-block", marginTop: 16, padding: "12px 24px", background: "#FFE300", color: "#222224", borderRadius: 12, fontWeight: 600, textDecoration: "none" }}>
            Reload
          </a>
          {error.digest && <p style={{ color: "#6b6b70", fontSize: 12, marginTop: 24 }}>Reference: {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
