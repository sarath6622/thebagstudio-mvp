import Link from "next/link";
import { Pencil, Plus, X } from "lucide-react";
import { getCategories } from "@/lib/catalog";
import { db } from "@/lib/db";
import { CategoryForm } from "@/components/admin/CategoryForm";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { deleteCategory } from "@/actions/admin";
import { PageHeader, TableCard, Table, EmptyRow } from "@/components/admin/table/ui";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Categories" };

export default async function AdminCategories({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const { edit } = await searchParams;
  const [tree, counts] = await Promise.all([
    getCategories(),
    db.product.groupBy({ by: ["categoryId"], _count: { _all: true } }),
  ]);
  const count = (id: string) => counts.find((c) => c.categoryId === id)?._count._all ?? 0;
  const parents = tree.map((c) => ({ id: c.id, name: c.name }));
  const rows = tree.flatMap((c) => [{ ...c, depth: 0, parentName: null as string | null }, ...c.children.map((k) => ({ ...k, children: [], depth: 1, parentName: c.name }))]);
  const editing = rows.find((r) => r.id === edit);

  return (
    <>
      <PageHeader title="Categories" description="Categories appear as the shop's menu pills, in this order." />
      <div className="grid xl:grid-cols-[1fr_380px] gap-5 items-start">
        <TableCard>
          <Table>
            <thead>
              <tr>
                <th className="text-left">Category</th>
                <th className="text-left">Link</th>
                <th className="text-right">Products</th>
                <th className="text-right">Order</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <EmptyRow cols={5}>No categories yet.</EmptyRow>}
              {rows.map((c) => (
                <tr key={c.id} data-selected={c.id === edit}>
                  <td>
                    <div className="flex items-center gap-3" style={{ paddingLeft: c.depth * 28 }}>
                      {c.depth > 0 && <span className="text-line">└</span>}
                      <div className="size-9 rounded-lg overflow-hidden bg-sand shrink-0 border border-line">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {c.image && <img src={c.image} alt="" className="size-full object-cover" />}
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium">{c.name}</p>
                        {c.description && <p className="text-xs text-muted line-clamp-1">{c.description}</p>}
                      </div>
                    </div>
                  </td>
                  <td className="text-xs text-muted whitespace-nowrap">/{c.slug}</td>
                  <td className="text-right tabular-nums">
                    <Link href={`/admin/products?category=${c.id}`} className="hover:underline">{count(c.id) + (c.depth === 0 ? c.children.reduce((n, k) => n + count(k.id), 0) : 0)}</Link>
                  </td>
                  <td className="text-right tabular-nums text-muted">{c.sortOrder}</td>
                  <td>
                    <div className="flex items-center justify-end gap-0.5">
                      <Link href={`/admin/categories?edit=${c.id}`} scroll={false} className="grid place-items-center size-8 rounded-lg hover:bg-sand" aria-label={`Edit ${c.name}`}><Pencil className="size-4" /></Link>
                      <DeleteButton action={deleteCategory.bind(null, c.id)} confirmText={`Delete category “${c.name}”?`} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </TableCard>
        <aside className="rounded-2xl border border-line bg-white p-5 xl:sticky xl:top-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold flex items-center gap-2">{editing ? <><Pencil className="size-4" /> Edit “{editing.name}”</> : <><Plus className="size-4" /> Add category</>}</h2>
            {editing && <Link href="/admin/categories" scroll={false} className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><X className="size-4" /> Cancel</Link>}
          </div>
          <CategoryForm key={editing?.id ?? "new"} parents={parents.filter((p) => p.id !== editing?.id)} category={editing} />
        </aside>
      </div>
    </>
  );
}
