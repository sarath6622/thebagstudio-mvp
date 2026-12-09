"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ImagePlus, X } from "lucide-react";
import { saveProduct, type FormState } from "@/actions/admin";
import { compressImages } from "@/lib/compress-image";

type Cat = { id: string; name: string; children: { id: string; name: string }[] };
type Product = {
  id: string; name: string; description: string; brand: string; categoryId: string; price: number; mrp: number;
  stock: number; color: string | null; material: string | null; capacity: string | null; featured: boolean; active: boolean;
  images: { id: string; url: string }[];
};

export function ProductForm({ product, categories, suggestions }: {
  product?: Product;
  categories: Cat[];
  suggestions: { colors: string[]; materials: string[]; capacities: string[] };
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProduct, {});
  const [removed, setRemoved] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  return (
    <form
      action={(fd) => {
        fd.delete("images");
        files.forEach((f) => fd.append("images", f));
        return action(fd);
      }}
      className="space-y-5"
    >
      {product && <input type="hidden" name="id" value={product.id} />}
      {removed.map((id) => <input key={id} type="hidden" name="removeImage" value={id} />)}

      <section className="card p-4 md:p-5 space-y-4">
        <h2 className="font-semibold">Photos</h2>
        <div className="flex flex-wrap gap-3">
          {product?.images.filter((i) => !removed.includes(i.id)).map((img) => (
            <Thumb key={img.id} src={img.url} onRemove={() => setRemoved([...removed, img.id])} />
          ))}
          {previews.map((src, i) => (
            <Thumb key={src} src={src} onRemove={() => setFiles(files.filter((_, j) => j !== i))} />
          ))}
          <label className="size-24 rounded-xl border-2 border-dashed border-line grid place-items-center cursor-pointer text-muted hover:border-ink text-xs text-center">
            <span><ImagePlus className="size-6 mx-auto mb-1" />Add photos</span>
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={async (e) => {
                const picked = Array.from(e.target.files ?? []);
                e.target.value = "";
                const small = await compressImages(picked);
                setFiles((prev) => [...prev, ...small].slice(0, 8));
              }}
            />
          </label>
        </div>
        <p className="text-xs text-muted">JPG, PNG or WebP, up to 5 MB each. The first photo is the cover.</p>
      </section>

      <section className="card p-4 md:p-5 space-y-4">
        <h2 className="font-semibold">Details</h2>
        <F label="Product name"><input name="name" required defaultValue={product?.name} className="input" /></F>
        <F label="Description">
          <textarea name="description" required rows={5} defaultValue={product?.description} className="input h-auto py-2.5" />
        </F>
        <div className="grid sm:grid-cols-2 gap-4">
          <F label="Category">
            <select name="categoryId" required defaultValue={product?.categoryId ?? ""} className="input">
              <option value="" disabled>Select…</option>
              {categories.map((c) => (
                <optgroup key={c.id} label={c.name}>
                  <option value={c.id}>{c.name} (general)</option>
                  {c.children.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              ))}
            </select>
          </F>
          <F label="Brand"><input name="brand" defaultValue={product?.brand ?? "The Bag Studio"} className="input" /></F>
        </div>
      </section>

      <section className="card p-4 md:p-5 space-y-4">
        <h2 className="font-semibold">Pricing & inventory</h2>
        <div className="grid grid-cols-3 gap-3">
          <F label="Price (₹)"><input name="price" type="number" min={0} step="1" required inputMode="numeric" defaultValue={product ? product.price / 100 : ""} className="input" /></F>
          <F label="MRP (₹)"><input name="mrp" type="number" min={0} step="1" required inputMode="numeric" defaultValue={product ? product.mrp / 100 : ""} className="input" /></F>
          <F label="Stock"><input name="stock" type="number" min={0} required inputMode="numeric" defaultValue={product?.stock ?? 0} className="input" /></F>
        </div>
      </section>

      <section className="card p-4 md:p-5 space-y-4">
        <div>
          <h2 className="font-semibold">Filter attributes</h2>
          <p className="text-xs text-muted">These power the shop filters. Reuse existing values so products group together.</p>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <F label="Colour"><input name="color" list="colors" defaultValue={product?.color ?? ""} placeholder="e.g. Black" className="input" /></F>
          <F label="Material"><input name="material" list="materials" defaultValue={product?.material ?? ""} placeholder="e.g. Canvas" className="input" /></F>
          <F label="Capacity"><input name="capacity" list="capacities" defaultValue={product?.capacity ?? ""} placeholder="e.g. 25L or 750ml" className="input" /></F>
        </div>
        <datalist id="colors">{suggestions.colors.map((v) => <option key={v} value={v} />)}</datalist>
        <datalist id="materials">{suggestions.materials.map((v) => <option key={v} value={v} />)}</datalist>
        <datalist id="capacities">{suggestions.capacities.map((v) => <option key={v} value={v} />)}</datalist>
      </section>

      <section className="card p-4 md:p-5 space-y-3">
        <label className="flex items-center gap-3">
          <input type="checkbox" name="active" defaultChecked={product?.active ?? true} className="size-5 accent-ink" />
          <span><span className="font-medium">Visible in store</span><span className="block text-xs text-muted">Uncheck to hide without deleting.</span></span>
        </label>
        <label className="flex items-center gap-3">
          <input type="checkbox" name="featured" defaultChecked={product?.featured} className="size-5 accent-ink" />
          <span><span className="font-medium">Featured</span><span className="block text-xs text-muted">Shown in Bestsellers on the home page.</span></span>
        </label>
      </section>

      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <div className="flex gap-3 sticky bottom-0 bg-cream py-3 border-t border-line md:static md:border-0 md:bg-transparent">
        <Link href="/admin/products" className="btn-outline flex-1 md:flex-none">Cancel</Link>
        <button disabled={pending} className="btn-primary flex-1 md:flex-none md:px-8">{pending ? "Saving…" : product ? "Save changes" : "Create product"}</button>
      </div>
    </form>
  );
}

function F({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

function Thumb({ src, onRemove }: { src: string; onRemove: () => void }) {
  return (
    <div className="relative size-24 rounded-xl overflow-hidden bg-sand">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" className="size-full object-cover" />
      <button type="button" onClick={onRemove} className="absolute top-1 right-1 grid place-items-center size-6 rounded-full bg-black/60 text-white" aria-label="Remove image">
        <X className="size-3.5" />
      </button>
    </div>
  );
}
