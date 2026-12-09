"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveCategory, type FormState } from "@/actions/admin";
import { compressImage } from "@/lib/compress-image";
import { Select } from "@/components/ui/Select";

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
      className="grid gap-3"
    >
      {category && <input type="hidden" name="id" value={category.id} />}
      <input name="name" required placeholder="Name, e.g. Backpacks" defaultValue={category?.name} className="input" />
      <Select
        size="lg"
        name="parentId"
        aria-label="Parent category"
        defaultValue={category?.parentId ?? ""}
        options={[{ value: "", label: "Top-level category" }, ...parents.map((p) => ({ value: p.id, label: `Inside: ${p.name}` }))]}
      />
      <input name="description" placeholder="Short description (optional)" defaultValue={category?.description ?? ""} className="input" />
      <label className="block"><span className="label">Position in menu (lower first)</span><input name="sortOrder" type="number" defaultValue={category?.sortOrder ?? 0} className="input" /></label>
      <label className="block"><span className="label">Image (optional)</span><input name="image" type="file" accept="image/*" className="input pt-2.5 text-sm" /></label>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="text-sm text-success">Saved.</p>}
      <button disabled={pending} className="btn-primary">{category ? "Save changes" : "Add category"}</button>
    </form>
  );
}
