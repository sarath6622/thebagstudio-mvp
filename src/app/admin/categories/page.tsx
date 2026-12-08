import { getCategories } from "@/lib/catalog";
import { db } from "@/lib/db";
import { CategoryForm } from "@/components/admin/CategoryForm";
import { DeleteButton } from "@/components/admin/DeleteButton";
import { deleteCategory } from "@/actions/admin";

export const metadata = { title: "Categories" };

export default async function AdminCategories() {
  const [tree, counts] = await Promise.all([
    getCategories(),
    db.product.groupBy({ by: ["categoryId"], _count: { _all: true } }),
  ]);
  const count = (id: string) => counts.find((c) => c.categoryId === id)?._count._all ?? 0;
  const parents = tree.map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="space-y-5 max-w-3xl">
      <h1 className="font-display text-2xl md:text-3xl font-semibold">Categories</h1>
      <div className="card p-4 md:p-5">
        <h2 className="font-semibold mb-3">Add category</h2>
        <CategoryForm parents={parents} />
      </div>
      <ul className="space-y-3">
        {tree.map((c) => (
          <li key={c.id} className="card">
            <Row c={c} n={count(c.id)} parents={parents} />
            {c.children.length > 0 && (
              <ul className="border-t border-line divide-y divide-line pl-6">
                {c.children.map((s) => (
                  <li key={s.id}><Row c={s} n={count(s.id)} parents={parents} /></li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Row({ c, n, parents }: { c: { id: string; name: string; slug: string; description: string | null; parentId: string | null; sortOrder: number; image: string | null }; n: number; parents: { id: string; name: string }[] }) {
  return (
    <details className="group">
      <summary className="flex items-center gap-3 p-3 cursor-pointer list-none">
        <div className="size-10 rounded-lg overflow-hidden bg-sand shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.image && <img src={c.image} alt="" className="size-full object-cover" />}
        </div>
        <div className="flex-1">
          <p className="font-medium text-sm">{c.name}</p>
          <p className="text-xs text-muted">/{c.slug} · {n} products</p>
        </div>
        <span className="text-xs text-brand group-open:hidden">Edit</span>
        <DeleteButton action={deleteCategory.bind(null, c.id)} confirmText={`Delete category “${c.name}”?`} />
      </summary>
      <div className="p-3 pt-0">
        <CategoryForm parents={parents.filter((p) => p.id !== c.id)} category={c} />
      </div>
    </details>
  );
}
