import Link from "next/link";
import { db } from "@/lib/db";
import { formatINR } from "@/lib/money";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { deleteProduct } from "@/actions/admin";

export const metadata = { title: "Products" };

export default async function AdminProducts({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const products = await db.product.findMany({
    where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q, mode: "insensitive" } }] } : {},
    include: { images: { orderBy: { sortOrder: "asc" }, take: 1 }, category: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl md:text-3xl font-semibold">Products</h1>
        <Link href="/admin/products/new" className="btn-primary h-10">+ Add product</Link>
      </div>
      <form>
        <input name="q" defaultValue={q} placeholder="Search products…" className="input" />
      </form>
      <ul className="card divide-y divide-line">
        {products.length === 0 && <li className="p-6 text-center text-muted text-sm">No products found.</li>}
        {products.map((p) => (
          <li key={p.id} className="flex items-center gap-3 p-3">
            <div className="size-14 shrink-0 rounded-lg overflow-hidden bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.images[0] && <img src={p.images[0].url} alt="" className="size-full object-cover" />}
            </div>
            <div className="flex-1 min-w-0">
              <Link href={`/admin/products/${p.id}`} className="font-medium text-sm line-clamp-1 hover:text-brand">{p.name}</Link>
              <p className="text-xs text-muted mt-0.5">
                {p.category.name} · {formatINR(p.price)} ·{" "}
                <span className={p.stock <= 5 ? "text-brand font-semibold" : ""}>{p.stock} in stock</span>
                {!p.active && <span className="ml-1.5 chip h-5 text-[10px]">Hidden</span>}
                {p.featured && <span className="ml-1.5 chip h-5 text-[10px] bg-accent/20 border-accent/40">Featured</span>}
              </p>
            </div>
            <Link href={`/admin/products/${p.id}`} className="btn-outline h-9 px-3">Edit</Link>
            <DeleteButton action={deleteProduct.bind(null, p.id)} confirmText={`Delete “${p.name}”? Products with orders are hidden instead.`} />
          </li>
        ))}
      </ul>
    </div>
  );
}
