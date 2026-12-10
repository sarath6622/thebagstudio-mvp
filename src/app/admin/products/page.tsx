import Link from "next/link";
import { ExternalLink, Pencil, Plus, Star } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { formatINR, discountPct } from "@/lib/money";
import { REVENUE_STATUSES } from "@/lib/utils";
import { getCategories } from "@/lib/catalog";
import { listParams } from "@/lib/admin-data";
import { PageHeader, TableCard, Table, EmptyRow, Pill } from "@/components/admin/table/ui";
import { SearchFilter, SelectFilter, ClearFilters, TabFilter, SortTh, Pagination, Toolbar } from "@/components/admin/table/filters";
import { SelectionProvider, SelectAll, RowCheck } from "@/components/admin/table/selection";
import { ProductsBulk } from "@/components/admin/bulk";
import { StockInput } from "@/components/admin/StockInput";
import { ProductToggle } from "@/components/admin/ProductToggle";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { deleteProduct } from "@/actions/admin";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Products" };

const LOW = 5;
const SORTS = ["updated", "name", "price", "stock", "sold", "rating"] as const;
const VIEWS: Record<string, Prisma.ProductWhereInput> = {
  "": {},
  active: { active: true },
  hidden: { active: false },
  low: { active: true, stock: { gt: 0, lte: LOW } },
  out: { active: true, stock: 0 },
};

export default async function AdminProducts({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const sp = await searchParams;
  const { page, size, skip, sort, dir } = listParams(sp, SORTS, "updated");
  const categories = await getCategories();
  const catIds = (slug?: string) => {
    for (const c of categories) {
      if (c.id === slug) return [c.id, ...c.children.map((k) => k.id)];
      const sub = c.children.find((k) => k.id === slug);
      if (sub) return [sub.id];
    }
    return null;
  };
  const q = sp.q?.trim();
  const base: Prisma.ProductWhereInput = {
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }, { brand: { contains: q, mode: "insensitive" } }] } : {}),
    ...(catIds(sp.category) ? { categoryId: { in: catIds(sp.category)! } } : {}),
    ...(sp.featured === "yes" ? { featured: true } : sp.featured === "no" ? { featured: false } : {}),
  };
  const view = sp.view && sp.view in VIEWS ? sp.view : "";

  // The catalog is small (hundreds of products), so sort in memory: that lets us sort by units sold too.
  const [all, viewCounts, sold] = await Promise.all([
    db.product.findMany({ where: { ...base, ...VIEWS[view] }, include: { images: { orderBy: { sortOrder: "asc" }, take: 1 }, category: { include: { parent: true } } } }),
    Promise.all(Object.entries(VIEWS).map(([k, w]) => db.product.count({ where: { ...base, ...w } }).then((n) => [k, n] as const))),
    db.orderItem.groupBy({ by: ["productId"], where: { order: { status: { in: REVENUE_STATUSES } } }, _sum: { quantity: true } }),
  ]);
  const soldOf = new Map(sold.map((s) => [s.productId, s._sum.quantity ?? 0]));
  const key: Record<(typeof SORTS)[number], (p: (typeof all)[number]) => number | string> = {
    updated: (p) => p.updatedAt.getTime(), name: (p) => p.name.toLowerCase(), price: (p) => p.price, stock: (p) => p.stock,
    sold: (p) => soldOf.get(p.id) ?? 0, rating: (p) => p.ratingAvg,
  };
  all.sort((a, b) => { const x = key[sort](a), y = key[sort](b); return (x < y ? -1 : x > y ? 1 : 0) * (dir === "asc" ? 1 : -1); });
  const rows = all.slice(skip, skip + size);
  const count = Object.fromEntries(viewCounts);

  return (
    <>
      <PageHeader
        title="Products"
        description={`${count[""]} products in the catalog`}
        actions={<Link href="/admin/products/new" className="btn-accent h-10 px-4 text-sm"><Plus className="size-4" /> Add product</Link>}
      />
      <TableCard>
        <TabFilter
          param="view"
          tabs={[
            { value: "", label: "All", count: count[""] },
            { value: "active", label: "In store", count: count.active },
            { value: "hidden", label: "Hidden", count: count.hidden },
            { value: "low", label: `Low stock (≤${LOW})`, count: count.low },
            { value: "out", label: "Out of stock", count: count.out },
          ]}
        />
        <Toolbar>
          <SearchFilter placeholder="Search name, brand or slug" />
          <SelectFilter
            param="category"
            label="Category"
            options={[{ value: "", label: "All categories" }, ...categories.flatMap((c) => [{ value: c.id, label: c.name }, ...c.children.map((k) => ({ value: k.id, label: `— ${k.name}` }))])]}
          />
          <SelectFilter param="featured" label="Featured" options={[{ value: "", label: "Featured: any" }, { value: "yes", label: "Featured only" }, { value: "no", label: "Not featured" }]} />
          <ClearFilters params={["q", "category", "featured"]} />
        </Toolbar>
        <SelectionProvider>
          <ProductsBulk />
          <Table>
            <thead>
              <tr>
                <th className="w-10"><SelectAll ids={rows.map((p) => p.id)} /></th>
                <SortTh col="name" defaultDir="asc">Product</SortTh>
                <th className="text-left">Category</th>
                <SortTh col="price" align="right">Price</SortTh>
                <SortTh col="stock" align="right" defaultDir="asc">Stock</SortTh>
                <SortTh col="sold" align="right">Sold</SortTh>
                <SortTh col="rating" align="right">Rating</SortTh>
                <th className="text-center">In store</th>
                <th className="text-center">Featured</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <EmptyRow cols={10}>No products match these filters.</EmptyRow>}
              {rows.map((p) => {
                const off = discountPct(p.price, p.mrp);
                return (
                  <tr key={p.id} className={p.active ? "" : "opacity-60"}>
                    <td><RowCheck id={p.id} label={p.name} /></td>
                    <td className="min-w-60 max-w-80">
                      <div className="flex items-center gap-3">
                        <div className="size-11 shrink-0 rounded-lg overflow-hidden bg-sand border border-line">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {p.images[0] && <img src={p.images[0].url} alt="" className="size-full object-cover" />}
                        </div>
                        <div className="min-w-0">
                          <Link href={`/admin/products/${p.id}`} className="font-medium hover:text-navy hover:underline line-clamp-2 leading-snug">{p.name}</Link>
                          <p className="text-xs text-muted truncate">{[p.brand, p.color, p.capacity].filter(Boolean).join(" · ")}</p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <p>{p.category.name}</p>
                      {p.category.parent && <p className="text-xs text-muted">{p.category.parent.name}</p>}
                    </td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      <p className="font-semibold">{formatINR(p.price)}</p>
                      {off > 0 && <p className="text-xs text-muted"><s>{formatINR(p.mrp)}</s> · {off}% off</p>}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {p.stock === 0 ? <Pill tone="bad">Out</Pill> : p.stock <= LOW ? <Pill tone="warn">Low</Pill> : null}
                        <StockInput key={`${p.id}-${p.stock}`} productId={p.id} stock={p.stock} compact />
                      </div>
                    </td>
                    <td className="text-right tabular-nums">{soldOf.get(p.id) ?? 0}</td>
                    <td className="text-right whitespace-nowrap tabular-nums">
                      {p.ratingCount ? <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-star text-star" />{p.ratingAvg.toFixed(1)} <span className="text-xs text-muted">({p.ratingCount})</span></span> : <span className="text-muted">—</span>}
                    </td>
                    <td className="text-center"><ProductToggle id={p.id} field="active" value={p.active} name={p.name} /></td>
                    <td className="text-center"><ProductToggle id={p.id} field="featured" value={p.featured} name={p.name} /></td>
                    <td>
                      <div className="flex items-center justify-end gap-0.5">
                        <Link href={`/admin/products/${p.id}`} className="grid place-items-center size-8 rounded-lg hover:bg-sand" aria-label={`Edit ${p.name}`} title="Edit"><Pencil className="size-4" /></Link>
                        {p.active && <Link href={`/products/${p.slug}`} target="_blank" className="grid place-items-center size-8 rounded-lg hover:bg-sand" aria-label={`View ${p.name} in store`} title="View in store"><ExternalLink className="size-4" /></Link>}
                        <DeleteButton action={deleteProduct.bind(null, p.id)} confirmText={`Delete “${p.name}”? Products with orders are hidden instead.`} />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </SelectionProvider>
        <Pagination page={page} pageSize={size} total={all.length} />
      </TableCard>
    </>
  );
}
