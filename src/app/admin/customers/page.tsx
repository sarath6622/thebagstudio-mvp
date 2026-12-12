import Link from "next/link";
import { ExportLink } from "@/components/admin/StepUp";
import { ChevronRight, Download } from "lucide-react";
import { formatINR } from "@/lib/money";
import { listParams } from "@/lib/admin-data";
import { customerRows } from "@/lib/admin-customers";
import { PageHeader, TableCard, Table, EmptyRow, Pill, StatCard } from "@/components/admin/table/ui";
import { SearchFilter, SelectFilter, ClearFilters, TabFilter, SortTh, Pagination, Toolbar } from "@/components/admin/table/filters";
import { requireAdmin } from "@/lib/auth";
import { phoneLabel } from "@/lib/phone";

export const metadata = { title: "Customers" };

const SORTS = ["joined", "name", "orders", "spent", "last"] as const;
const day = (d: Date) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default async function AdminCustomers({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const sp = await searchParams;
  const { page, size, skip, sort, dir } = listParams(sp, SORTS, "joined");
  const { rows: unsegmented, cities, all } = await customerRows({ ...sp, segment: undefined });
  const rows = unsegmented.filter((r) =>
    sp.segment === "buyers" ? r.orders > 0 : sp.segment === "repeat" ? r.orders >= 2 : sp.segment === "none" ? r.orders === 0 : true,
  );
  const key: Record<(typeof SORTS)[number], (r: (typeof rows)[number]) => number | string> = {
    joined: (r) => r.joined.getTime(), name: (r) => (r.name ?? "").toLowerCase(), orders: (r) => r.orders, spent: (r) => r.spent, last: (r) => r.lastOrder?.getTime() ?? 0,
  };
  rows.sort((a, b) => { const x = key[sort](a), y = key[sort](b); return (x < y ? -1 : x > y ? 1 : 0) * (dir === "asc" ? 1 : -1); });
  const page_ = rows.slice(skip, skip + size);
  const buyers = all.filter((r) => r.orders > 0);
  const repeat = all.filter((r) => r.orders >= 2);
  const lifetime = buyers.reduce((s, r) => s + r.spent, 0);
  const exportQs = new URLSearchParams(Object.entries(sp).filter(([k, v]) => v && ["q", "segment", "city"].includes(k)) as [string, string][]);

  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone who has logged in to the store"
        actions={<ExportLink href={`/admin/customers/export?${exportQs}`} className="btn-outline h-10 px-3 text-sm"><Download className="size-4" /> Export CSV</ExportLink>}
      />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <StatCard label="Customers" value={all.length} />
        <StatCard label="Have ordered" value={buyers.length} sub={all.length ? `${Math.round((buyers.length / all.length) * 100)}% of customers` : undefined} />
        <StatCard label="Repeat buyers" value={repeat.length} sub={buyers.length ? `${Math.round((repeat.length / buyers.length) * 100)}% of buyers` : undefined} />
        <StatCard label="Average spend per buyer" value={buyers.length ? formatINR(Math.round(lifetime / buyers.length / 100) * 100) : "—"} />
      </div>
      <TableCard>
        <TabFilter
          param="segment"
          tabs={[
            { value: "", label: "All", count: unsegmented.length },
            { value: "buyers", label: "Buyers", count: unsegmented.filter((r) => r.orders > 0).length },
            { value: "repeat", label: "Repeat (2+ orders)", count: unsegmented.filter((r) => r.orders >= 2).length },
            { value: "none", label: "No orders yet", count: unsegmented.filter((r) => r.orders === 0).length },
          ]}
        />
        <Toolbar>
          <SearchFilter placeholder="Search name or phone" />
          <SelectFilter param="city" label="City" options={[{ value: "", label: "All cities" }, ...cities.map((c) => ({ value: c, label: c }))]} />
          <ClearFilters params={["q", "city"]} />
        </Toolbar>
        <Table>
          <thead>
            <tr>
              <SortTh col="name" defaultDir="asc">Customer</SortTh>
              <th className="text-left">Phone</th>
              <th className="text-left">City</th>
              <SortTh col="orders" align="right">Orders</SortTh>
              <SortTh col="spent" align="right">Total spent</SortTh>
              <th className="text-right">Avg. order</th>
              <SortTh col="last">Last order</SortTh>
              <SortTh col="joined">Joined</SortTh>
              <th className="w-8"><span className="sr-only">Open</span></th>
            </tr>
          </thead>
          <tbody>
            {page_.length === 0 && <EmptyRow cols={9}>No customers match these filters.</EmptyRow>}
            {page_.map((r) => (
              <tr key={r.id}>
                <td className="min-w-48">
                  <Link href={`/admin/customers/${r.id}`} className="flex items-center gap-2.5 group">
                    <span className="grid place-items-center size-8 shrink-0 rounded-full bg-navy/10 text-navy text-xs font-bold">{(r.name ?? "?").slice(0, 1).toUpperCase()}</span>
                    <span className="font-medium group-hover:underline">{r.name ?? <span className="text-muted">No name</span>}</span>
                    {r.orders >= 2 && <Pill tone="gold">Repeat</Pill>}
                  </Link>
                </td>
                <td className="whitespace-nowrap tabular-nums">{phoneLabel(r.phone)}</td>
                <td>{r.city ?? <span className="text-muted">—</span>}</td>
                <td className="text-right tabular-nums">{r.orders}{r.allOrders > r.orders && <span className="text-xs text-muted"> / {r.allOrders}</span>}</td>
                <td className="text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(r.spent)}</td>
                <td className="text-right tabular-nums whitespace-nowrap">{r.avg ? formatINR(Math.round(r.avg / 100) * 100) : "—"}</td>
                <td className="whitespace-nowrap">{r.lastOrder ? day(r.lastOrder) : <span className="text-muted">—</span>}</td>
                <td className="whitespace-nowrap text-muted">{day(r.joined)}</td>
                <td><Link href={`/admin/customers/${r.id}`} className="grid place-items-center size-8 rounded-lg hover:bg-sand" aria-label={`Open ${r.name ?? r.phone}`}><ChevronRight className="size-4" /></Link></td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination page={page} pageSize={size} total={rows.length} />
      </TableCard>
      <p className="mt-3 text-xs text-muted">Orders and spend count confirmed, shipped and delivered orders. “3 / 4” means 3 paid out of 4 placed.</p>
    </>
  );
}
