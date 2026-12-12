import { POLICIES_UPDATED } from "@/data/business";

/**
 * Shell of a policy page (P5.1): title, "last updated" and readable body text. Sections are <section><h2>…;
 * lists and links inside get their styling from here, so the pages stay plain content.
 */
export function PolicyPage({ title, intro, children }: { title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <article>
      <h1 className="font-display text-3xl md:text-4xl font-bold">{title}</h1>
      <p className="text-sm text-muted mt-1">Last updated {POLICIES_UPDATED}</p>
      {intro && <p className="mt-4 text-ink/85">{intro}</p>}
      <div
        className="mt-6 space-y-4 text-[15px] leading-relaxed text-ink/85
          [&_section]:card [&_section]:p-5 [&_section]:space-y-2.5
          [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink
          [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-1.5
          [&_a]:font-medium [&_a]:text-navy [&_a]:underline [&_a]:underline-offset-2
          [&_table]:w-full [&_table]:text-sm [&_th]:text-left [&_th]:font-semibold [&_th]:py-2 [&_th]:pr-3 [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top [&_tr]:border-b [&_tr]:border-line"
      >
        {children}
      </div>
    </article>
  );
}

/** A business detail that hasn't been given yet: visible, so nobody mistakes the page for finished. */
export function Detail({ value }: { value: string | null | undefined }) {
  if (value) return <>{value}</>;
  return <mark className="rounded bg-accent/25 px-1 text-gold-ink">[to be added]</mark>;
}
