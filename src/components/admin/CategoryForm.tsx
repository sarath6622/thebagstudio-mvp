"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveCategory, type FormState } from "@/actions/admin";
import { compressImage } from "@/lib/compress-image";

type Category = { id: string; name: string; description: string | null; parentId: string | null; sortOrder: number };

export function CategoryForm({ parents, category }: { parents: { id: string; name: string }[]; category?: Category }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveCategory, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && !category) ref.current?.reset();
  }, [state, category]);
  return (
    <form
      ref={ref}
      action={async (fd) => {
        const img = fd.get("image");
        if (img instanceof File && img.size > 0) fd.set("image", await compressImage(img));
        return action(fd);
      }}
      className="grid sm:grid-cols-2 gap-3"
    >
      {category && <input type="hidden" name="id" value={category.id} />}
      <input name="name" required placeholder="Name, e.g. Backpacks" defaultValue={category?.name} className="input" />
      <select name="parentId" defaultValue={category?.parentId ?? ""} className="input">
        <option value="">Top-level category</option>
        {parents.map((p) => <option key={p.id} value={p.id}>Inside: {p.name}</option>)}
      </select>
      <input name="description" placeholder="Short description (optional)" defaultValue={category?.description ?? ""} className="input sm:col-span-2" />
      <input name="sortOrder" type="number" placeholder="Sort order" defaultValue={category?.sortOrder ?? 0} className="input" />
      <input name="image" type="file" accept="image/*" className="input pt-2 text-sm" />
      {state.error && <p className="text-sm text-red-700 sm:col-span-2">{state.error}</p>}
      {state.ok && <p className="text-sm text-success sm:col-span-2">Saved.</p>}
      <button disabled={pending} className="btn-primary sm:col-span-2">{category ? "Save" : "Add category"}</button>
    </form>
  );
}
