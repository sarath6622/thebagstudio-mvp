import { PolicyNav } from "@/components/PolicyNav";

/**
 * Policy pages (P5.1, D-081): privacy notice, terms, shipping, returns & refunds, contact. Text comes from
 * data/business.ts so names, numbers and promises are written once. A route group, so these URLs stay short
 * (/privacy, /terms…) and share one skeleton.
 */
export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-12">
      <PolicyNav />
      {children}
    </div>
  );
}
