import type { Metadata } from "next";
import { releases } from "@/data/releases";

export const metadata: Metadata = { title: "Releases" };

const SECTIONS = [
  { key: "added", label: "Added", dot: "bg-success" },
  { key: "changed", label: "Changed", dot: "bg-accent" },
  { key: "fixed", label: "Fixed", dot: "bg-blue-600" },
  { key: "removed", label: "Removed", dot: "bg-red-600" },
] as const;

export default function ReleasesPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-12">
      <h1 className="font-display text-3xl md:text-4xl font-bold">Releases</h1>
      <p className="text-muted mt-1">What&apos;s new in The Bag Studio, and what changed in each version.</p>

      <ol className="mt-8 relative border-l border-line ml-2 space-y-10">
        {releases.map((r, i) => (
          <li key={r.version} id={`v${r.version}`} className="pl-6 relative scroll-mt-24">
            <span className={`absolute -left-[7px] top-1.5 size-3.5 rounded-full border-2 border-cream ${i === 0 ? "bg-brand" : "bg-line"}`} />
            <div className="flex flex-wrap items-center gap-2">
              <span className="chip h-7 bg-ink text-cream border-ink font-semibold">v{r.version}</span>
              {i === 0 && <span className="chip h-7 bg-accent/20 border-accent/40">Latest</span>}
              <time className="text-sm text-muted" dateTime={r.date}>
                {new Date(r.date + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
              </time>
            </div>
            <h2 className="font-display text-2xl font-bold mt-2">{r.title}</h2>
            {r.summary && <p className="text-sm text-ink/80 mt-1">{r.summary}</p>}
            <div className="mt-4 space-y-4">
              {SECTIONS.map(({ key, label, dot }) => {
                const items = r[key];
                if (!items?.length) return null;
                return (
                  <section key={key} className="card p-4">
                    <h3 className="flex items-center gap-2 text-sm font-semibold">
                      <span className={`size-2 rounded-full ${dot}`} /> {label}
                      <span className="text-muted font-normal">({items.length})</span>
                    </h3>
                    <ul className="mt-2 space-y-1.5 text-sm list-disc pl-5 marker:text-line">
                      {items.map((t) => <li key={t}>{t}</li>)}
                    </ul>
                  </section>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
