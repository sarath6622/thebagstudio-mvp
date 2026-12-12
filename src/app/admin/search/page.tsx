import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { MIN_NETWORKS, isHidden, queryStats, rankPopular, type QueryStat } from "@/lib/search-popularity";
import { PageHeader, TableCard, Table, EmptyRow, Pill, StatCard } from "@/components/admin/table/ui";
import { SelectFilter, TabFilter, Toolbar } from "@/components/admin/table/filters";
import { SearchWords, TermActions } from "@/components/admin/SearchTerms";

export const metadata = { title: "Search" };

const PERIODS = { "7": "Last 7 days", "30": "Last 30 days", "90": "Last 90 days" } as const;
const ROWS = 100;
const pct = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}%` : "—");

/**
 * Search report (D-070): what customers search for, what finds nothing (products to stock, synonyms to
 * add) and what finds products nobody opens. Also where the shop pins, hides and adds search words.
 * Any admin: it contains no personal data (searches are counted, never shown per customer).
 */
export default async function SearchReportPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const sp = await searchParams;
  const days = sp.days && Object.hasOwn(PERIODS, sp.days) ? Number(sp.days) : 30;
  const [stats, terms] = await Promise.all([queryStats(days), db.searchTerm.findMany({ orderBy: { createdAt: "asc" } })]);

  const views: Record<string, { label: string; rows: QueryStat[]; empty: string }> = {
    "": { label: "Top searches", rows: stats, empty: "No searches in this period yet." },
    none: {
      label: "Found nothing",
      rows: stats.filter((s) => s.lastResults === 0),
      empty: "Every search found something. Nice.",
    },
    noclick: {
      label: "Nothing opened",
      rows: stats.filter((s) => s.lastResults > 0 && s.clicks === 0 && s.searches >= 2),
      empty: "Shoppers opened a product from every repeated search.",
    },
  };
  const view = sp.view && Object.hasOwn(views, sp.view) ? sp.view : "";
  const rows = [...views[view].rows].sort((a, b) => b.people - a.people || b.searches - a.searches).slice(0, ROWS);

  const total = stats.reduce((n, s) => n + s.searches, 0);
  const nothing = stats.reduce((n, s) => n + (s.searches - s.found), 0);
  const clicked = stats.reduce((n, s) => n + s.clicks, 0);
  const hidden = terms.filter((t) => t.kind === "hidden");
  const pinned = terms.filter((t) => t.kind === "pinned");
  const { popular } = rankPopular(stats, { pinned: pinned.map((t) => t.term), hidden: hidden.map((t) => t.term) }, days);

  return (
    <>
      <PageHeader
        title="Search"
        description="What customers search for. Searches are counted, never shown per customer, and kept for 90 days."
        actions={<SelectFilter param="days" label="Period" options={Object.entries(PERIODS).map(([value, label]) => ({ value: value === "30" ? "" : value, label }))} />}
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <StatCard label="Searches" value={total.toLocaleString("en-IN")} sub={`${stats.length.toLocaleString("en-IN")} different searches`} />
        <StatCard label="Found nothing" value={pct(nothing, total)} sub={`${nothing.toLocaleString("en-IN")} searches`} tone={total && nothing / total > 0.2 ? "alert" : undefined} />
        <StatCard label="Opened a product" value={pct(clicked, total)} sub="from the results or suggestions" />
        <StatCard
          label="Offered as popular"
          value={popular.length}
          sub={popular.length ? popular.slice(0, 3).join(", ") : `after ${MIN_NETWORKS} different networks search it`}
        />
      </div>

      <TableCard className="mb-6">
        <TabFilter param="view" tabs={Object.entries(views).map(([value, v]) => ({ value, label: v.label, count: value ? v.rows.length : undefined }))} />
        {view === "none" && (
          <Toolbar>
            <p className="text-sm text-muted">Searches whose latest try found no products: add a synonym, rename products, or stock what people want.</p>
          </Toolbar>
        )}
        <Table>
          <thead>
            <tr>
              <th className="text-left">Search</th>
              <th className="text-right">Searches</th>
              <th className="text-right">People</th>
              <th className="text-right">Products found</th>
              <th className="text-right">Opened a product</th>
              <th className="text-right"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <EmptyRow cols={6}>{views[view].empty}</EmptyRow>}
            {rows.map((s) => (
              <tr key={s.query}>
                <td className="min-w-56">
                  <Link href={`/products?${new URLSearchParams({ q: s.query })}`} target="_blank" className="hover:underline">{s.query}</Link>{" "}
                  {popular.includes(s.query) && <Pill tone="good">Popular</Pill>}{" "}
                  {isHidden(s.query, hidden.map((t) => t.term)) && <Pill tone="bad">Hidden</Pill>}
                </td>
                <td className="text-right tabular-nums">{s.searches}</td>
                <td className="text-right tabular-nums">{s.people}</td>
                <td className="text-right tabular-nums">{s.lastResults === 0 ? <Pill tone="warn">None</Pill> : s.lastResults}</td>
                <td className="text-right tabular-nums">{pct(s.clicks, s.searches)}</td>
                <td className="text-right whitespace-nowrap">
                  <TermActions query={s.query} pinnedId={pinned.find((t) => t.term === s.query)?.id} hiddenId={hidden.find((t) => t.term === s.query)?.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        {views[view].rows.length > ROWS && <p className="px-4 py-3 text-xs text-muted border-t border-line">Showing the top {ROWS} by people.</p>}
      </TableCard>

      <h2 className="font-display text-xl font-bold mb-1">Search words</h2>
      <p className="text-sm text-muted mb-3">Changes reach the search box within a few minutes.</p>
      <SearchWords terms={terms.map(({ id, kind, term, value }) => ({ id, kind, term, value }))} />
    </>
  );
}
