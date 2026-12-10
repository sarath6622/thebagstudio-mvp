import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { listParams } from "@/lib/admin-data";
import { Stars } from "@/components/Stars";
import { ReviewModeration } from "@/components/admin/ReviewModeration";
import { PageHeader, TableCard, Table, EmptyRow, Pill } from "@/components/admin/table/ui";
import { SearchFilter, SelectFilter, ClearFilters, TabFilter, SortTh, Pagination, Toolbar } from "@/components/admin/table/filters";
import { SelectionProvider, SelectAll, RowCheck } from "@/components/admin/table/selection";
import { ReviewsBulk } from "@/components/admin/bulk";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Reviews" };

const SORTS = ["date", "rating"] as const;
const VIEWS: Record<string, Prisma.ReviewWhereInput> = {
  "": {},
  visible: { hidden: false },
  hidden: { hidden: true },
  photos: { photos: { some: {} } },
  low: { rating: { lte: 2 } },
};

export default async function AdminReviews({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const sp = await searchParams;
  const { page, size, skip, sort, dir } = listParams(sp, SORTS, "date");
  const q = sp.q?.trim();
  const rating = Number(sp.rating);
  const base: Prisma.ReviewWhereInput = {
    ...(q ? { OR: [
      { body: { contains: q, mode: "insensitive" } },
      { title: { contains: q, mode: "insensitive" } },
      { product: { name: { contains: q, mode: "insensitive" } } },
      { user: { name: { contains: q, mode: "insensitive" } } },
    ] } : {}),
    ...(rating >= 1 && rating <= 5 ? { rating } : {}),
  };
  const view = sp.view && sp.view in VIEWS ? sp.view : "";
  const where = { ...base, ...VIEWS[view] };
  const [reviews, total, counts] = await Promise.all([
    db.review.findMany({
      where,
      include: { user: true, product: { select: { name: true, slug: true, id: true } }, photos: true },
      orderBy: sort === "rating" ? [{ rating: dir }, { createdAt: "desc" }] : { createdAt: dir },
      take: size,
      skip,
    }),
    db.review.count({ where }),
    Promise.all(Object.entries(VIEWS).map(([k, w]) => db.review.count({ where: { ...base, ...w } }).then((n) => [k, n] as const))),
  ]);
  const count = Object.fromEntries(counts);

  return (
    <>
      <PageHeader title="Reviews" description="Hide reviews that break the rules; hidden reviews don't count towards a product's rating." />
      <TableCard>
        <TabFilter param="view" tabs={[
          { value: "", label: "All", count: count[""] },
          { value: "visible", label: "Visible", count: count.visible },
          { value: "hidden", label: "Hidden", count: count.hidden },
          { value: "photos", label: "With photos", count: count.photos },
          { value: "low", label: "1–2 stars", count: count.low },
        ]} />
        <Toolbar>
          <SearchFilter placeholder="Search review text, product or customer" />
          <SelectFilter param="rating" label="Rating" options={[{ value: "", label: "Any rating" }, ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? "s" : ""}` }))]} />
          <ClearFilters params={["q", "rating"]} />
        </Toolbar>
        <SelectionProvider>
          <ReviewsBulk />
          <Table>
            <thead>
              <tr>
                <th className="w-10"><SelectAll ids={reviews.map((r) => r.id)} /></th>
                <th className="text-left">Product</th>
                <SortTh col="rating">Rating</SortTh>
                <th className="text-left">Review</th>
                <th className="text-left">Customer</th>
                <SortTh col="date">Date</SortTh>
                <th className="text-left">Status</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {reviews.length === 0 && <EmptyRow cols={8}>No reviews match these filters.</EmptyRow>}
              {reviews.map((r) => (
                <tr key={r.id} className={r.hidden ? "opacity-60" : ""}>
                  <td><RowCheck id={r.id} label={`review by ${r.user.name ?? r.user.phone}`} /></td>
                  <td className="max-w-48"><Link href={`/admin/products/${r.product.id}`} className="font-medium hover:underline line-clamp-2">{r.product.name}</Link></td>
                  <td><Stars value={r.rating} /></td>
                  <td className="min-w-72 max-w-md">
                    {r.title && <p className="font-semibold">{r.title}</p>}
                    <p className="line-clamp-2 text-muted">{r.body}</p>
                    {r.photos.length > 0 && (
                      <div className="flex gap-1.5 mt-1.5">
                        {r.photos.map((p) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <a key={p.id} href={p.url} target="_blank"><img src={p.url} alt="Review photo" className="size-10 rounded-md object-cover border border-line" /></a>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    <Link href={`/admin/customers/${r.userId}`} className="hover:underline">{r.user.name ?? r.user.phone}</Link>
                    {r.verified && <p className="text-xs text-success">Verified buyer</p>}
                  </td>
                  <td className="whitespace-nowrap text-muted">{r.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</td>
                  <td>{r.hidden ? <Pill tone="bad">Hidden</Pill> : <Pill tone="good">Visible</Pill>}</td>
                  <td><ReviewModeration id={r.id} hidden={r.hidden} /></td>
                </tr>
              ))}
            </tbody>
          </Table>
        </SelectionProvider>
        <Pagination page={page} pageSize={size} total={total} />
      </TableCard>
    </>
  );
}
