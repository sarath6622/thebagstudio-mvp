import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/auth";
import { AUDIT_AREAS } from "@/lib/audit";
import { istDayStart, listParams, todayIST } from "@/lib/admin-data";
import { PageHeader, TableCard, Table, EmptyRow, Pill } from "@/components/admin/table/ui";
import { SearchFilter, SelectFilter, DateRangeFilter, ClearFilters, TabFilter, Pagination, Toolbar } from "@/components/admin/table/filters";

export const metadata = { title: "Activity log" };

const when = (d: Date) =>
  d.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Asia/Kolkata" });
const isYmd = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Where a log line's subject lives in the admin, if it still has a page. */
function entityHref(entity: string, id: string | null) {
  if (!id) return null;
  if (entity === "order") return `/admin/orders/${id}`;
  if (entity === "product") return `/admin/products/${id}`;
  if (entity === "admin") return `/admin/customers/${id}`;
  return null;
}

/**
 * Activity log (D-061, plan P2.3): who did what in the admin. Owner only: it's how the owner checks on the
 * team, including admin sign-ins, wrong codes and data exports. Read-only; nothing in the app edits or
 * deletes entries.
 */
export default async function ActivityPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireOwner(); // layouts don't re-run on client navigation: every admin page checks for itself
  const sp = await searchParams;
  const { page, size, skip } = listParams({ ...sp, size: sp.size ?? "50" }, ["date"] as const, "date");
  const q = sp.q?.trim();
  const base: Prisma.AuditLogWhereInput = {
    ...(q ? { OR: [{ summary: { contains: q, mode: "insensitive" } }, { actorLabel: { contains: q, mode: "insensitive" } }, { action: { contains: q, mode: "insensitive" } }] } : {}),
    ...(sp.who ? { actorId: sp.who } : {}),
    ...(isYmd(sp.from) || isYmd(sp.to)
      ? { at: { ...(isYmd(sp.from) ? { gte: istDayStart(sp.from!) } : {}), ...(isYmd(sp.to) ? { lt: new Date(istDayStart(sp.to!).getTime() + 86_400_000) } : {}) } }
      : {}),
  };
  const area = sp.area && sp.area in AUDIT_AREAS ? sp.area : "";
  // Exports and wrong codes are the entries the owner most needs to notice.
  const views: Record<string, Prisma.AuditLogWhereInput> = {
    "": {},
    sensitive: { OR: [{ entity: "export" }, { action: "auth.code_failed" }, { entity: "admin" }, { action: { startsWith: "refund." } }, { action: { contains: "delete" } }] },
  };
  const view = sp.view && sp.view in views ? sp.view : "";
  const where: Prisma.AuditLogWhereInput = { AND: [base, area ? { entity: area === "payment" ? { in: ["payment", "payments"] } : area } : {}, views[view]] };

  const [rows, total, sensitiveCount, actors] = await Promise.all([
    db.auditLog.findMany({ where, orderBy: { at: "desc" }, take: size, skip }),
    db.auditLog.count({ where }),
    db.auditLog.count({ where: { AND: [base, views.sensitive] } }),
    db.auditLog.groupBy({ by: ["actorId", "actorLabel"], where: { actorId: { not: null } }, orderBy: { actorLabel: "asc" } }),
  ]);
  const actorOptions = [...new Map(actors.map((a) => [a.actorId!, a.actorLabel])).entries()];

  return (
    <>
      <PageHeader
        title="Activity log"
        description="Everything done in the admin: changes, refunds, exports and admin sign-ins, with who did it and when. Entries can't be edited or deleted."
      />
      <TableCard>
        <TabFilter
          param="view"
          tabs={[
            { value: "", label: "Everything" },
            { value: "sensitive", label: "Needs attention", count: sensitiveCount },
          ]}
        />
        <Toolbar>
          <SearchFilter placeholder="Search what happened, an order number, a name" />
          <SelectFilter param="area" label="Area" options={[{ value: "", label: "All areas" }, ...Object.entries(AUDIT_AREAS).map(([value, label]) => ({ value, label }))]} />
          <SelectFilter param="who" label="Admin" options={[{ value: "", label: "Any admin" }, ...actorOptions.map(([value, label]) => ({ value, label }))]} />
          <DateRangeFilter today={todayIST()} />
          <ClearFilters params={["q", "area", "who", "from", "to"]} />
        </Toolbar>
        <Table>
          <thead>
            <tr>
              <th className="text-left">When</th>
              <th className="text-left">Who</th>
              <th className="text-left">What happened</th>
              <th className="text-left">From</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <EmptyRow cols={4}>Nothing logged for these filters yet.</EmptyRow>}
            {rows.map((r) => {
              const href = entityHref(r.entity, r.entityId);
              const hasDetails = r.before != null || r.after != null;
              const flagged = r.action === "auth.code_failed" || r.entity === "export";
              return (
                <tr key={r.id} className="align-top">
                  <td className="whitespace-nowrap text-xs text-muted tabular-nums">{when(r.at)}</td>
                  <td className="whitespace-nowrap text-sm">{r.actorLabel}</td>
                  <td className="min-w-96 max-w-2xl">
                    <p className="text-sm">
                      {flagged && <Pill tone={r.action === "auth.code_failed" ? "bad" : "warn"}>{r.action === "auth.code_failed" ? "Wrong code" : "Export"}</Pill>}{" "}
                      {href ? <Link href={href} className="hover:underline">{r.summary}</Link> : r.summary}
                    </p>
                    <p className="text-[11px] text-muted font-mono mt-0.5">{r.action}</p>
                    {hasDetails && (
                      <details className="mt-1 text-xs">
                        <summary className="cursor-pointer text-muted">Details</summary>
                        <div className="mt-1 grid gap-2 md:grid-cols-2">
                          {r.before != null && (
                            <div>
                              <p className="font-semibold text-muted">Before</p>
                              <pre className="whitespace-pre-wrap break-all rounded-lg bg-cream p-2 max-h-48 overflow-auto">{JSON.stringify(r.before, null, 2)}</pre>
                            </div>
                          )}
                          {r.after != null && (
                            <div>
                              <p className="font-semibold text-muted">After</p>
                              <pre className="whitespace-pre-wrap break-all rounded-lg bg-cream p-2 max-h-48 overflow-auto">{JSON.stringify(r.after, null, 2)}</pre>
                            </div>
                          )}
                        </div>
                      </details>
                    )}
                  </td>
                  <td className="text-xs text-muted whitespace-nowrap" title={r.userAgent ?? undefined}>{r.ip ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        <Pagination page={page} pageSize={size} total={total} />
      </TableCard>
    </>
  );
}
