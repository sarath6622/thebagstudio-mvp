"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, ImagePlus, Star, X } from "lucide-react";
import { saveProduct, type FormState } from "@/actions/admin";
import { compressImages } from "@/lib/compress-image";
import { formatINR } from "@/lib/money";
import { ImageViewer, type ViewerPhoto } from "./ImageViewer";
import { cn } from "@/lib/utils";
import { Select } from "@/components/ui/Select";
import { GST_RATES } from "@/lib/gst";

type Cat = { id: string; name: string; children: { id: string; name: string }[] };
type Product = {
  id: string; name: string; slug: string; description: string; brand: string; categoryId: string; price: number; mrp: number;
  stock: number; color: string | null; material: string | null; capacity: string | null; featured: boolean; active: boolean;
  hsnCode: string | null; gstRate: number | null;
  images: { id: string; url: string }[];
};
export type ProductStats = { sold: number; revenue: number; orders: number; ratingAvg: number; ratingCount: number; hiddenReviews: number; lastSold: string | null };

const LOW = 5;

/**
 * Product editor, laid out for desktop: a sticky action bar, the content (details, photos, attributes) on the left,
 * and settings (preview, visibility, price, stock, category, sales) on the right. Stacks to one column on phones.
 */
export function ProductForm({ product, categories, suggestions, stats }: {
  product?: Product;
  categories: Cat[];
  suggestions: { colors: string[]; materials: string[]; capacities: string[] };
  stats?: ProductStats;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProduct, {});
  const [removed, setRemoved] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  const [name, setName] = useState(product?.name ?? "");
  const [price, setPrice] = useState(product ? String(product.price / 100) : "");
  const [mrp, setMrp] = useState(product ? String(product.mrp / 100) : "");
  const [stock, setStock] = useState(String(product?.stock ?? 0));
  const [active, setActive] = useState(product?.active ?? true);
  const [featured, setFeatured] = useState(product?.featured ?? false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const kept = product?.images.filter((i) => !removed.includes(i.id)) ?? [];
  const [viewing, setViewing] = useState<number | null>(null);
  const removeKept = (id: string) => { setRemoved((r) => [...r, id]); setDirty(true); };
  const removeNew = (i: number) => setFiles((f) => f.filter((_, j) => j !== i));
  const photos: (ViewerPhoto & { key: string })[] = [
    ...kept.map((img, i) => ({ key: img.id, src: img.url, badge: i === 0 ? "Cover" : undefined, onRemove: () => removeKept(img.id) })),
    ...previews.map((src, i) => ({ key: src, src, badge: kept.length === 0 && i === 0 ? "Cover" : "New, uploads when you save", onRemove: () => removeNew(i) })),
  ];
  const cover = kept[0]?.url ?? previews[0];
  const p = Math.round(Number(price) * 100) || 0;
  const m = Math.round(Number(mrp) * 100) || 0;
  const off = m > p && p > 0 ? Math.round(((m - p) / m) * 100) : 0;
  const stockN = Number(stock) || 0;

  return (
    <form
      action={(fd) => {
        fd.delete("images");
        files.forEach((f) => fd.append("images", f));
        setDirty(false);
        return action(fd);
      }}
      onChange={() => setDirty(true)}
    >
      {product && <input type="hidden" name="id" value={product.id} />}
      {removed.map((id) => <input key={id} type="hidden" name="removeImage" value={id} />)}
      {active && <input type="hidden" name="active" value="on" />}
      {featured && <input type="hidden" name="featured" value="on" />}

      {/* Sticky action bar */}
      <div className="sticky top-14 md:top-0 z-30 -mx-4 md:-mx-8 -mt-5 md:-mt-8 mb-6 px-4 md:px-8 py-3 bg-cream/95 backdrop-blur border-b border-line">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/admin/products" className="grid place-items-center size-9 rounded-lg border border-line bg-white hover:border-navy shrink-0" aria-label="Back to products">
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">{product ? "Edit product" : "New product"}</p>
            <h1 className="font-display text-lg md:text-xl font-bold truncate leading-tight" style={{ textWrap: "nowrap" }}>{name || "Untitled product"}</h1>
          </div>
          <span className={cn("hidden sm:inline-flex items-center rounded-full px-2.5 h-6 text-[11px] font-semibold", active ? "bg-success/15 text-success" : "bg-sand text-muted")}>
            {active ? "Visible in store" : "Hidden"}
          </span>
          {dirty && <span className="hidden md:inline text-xs font-medium text-gold-ink">Unsaved changes</span>}
          {product?.active && (
            <Link href={`/products/${product.slug}`} target="_blank" className="hidden md:inline-flex btn-outline h-10 px-3 text-sm">
              <ExternalLink className="size-4" /> View in store
            </Link>
          )}
          <Link href="/admin/products" className="hidden sm:inline-flex btn-outline h-10 px-4 text-sm">Cancel</Link>
          <button disabled={pending} className="btn-accent h-10 px-5 text-sm">{pending ? "Saving…" : product ? "Save changes" : "Create product"}</button>
        </div>
        {state.error && <p className="mt-2 text-sm text-red-700" role="alert">{state.error}</p>}
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
        {/* Main column */}
        <div className="space-y-5 min-w-0">
          <Card title="Details">
            <F label="Product name">
              <input name="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Daypack 22 — Everyday Laptop Backpack" className="input" />
            </F>
            <div className="grid sm:grid-cols-2 gap-4">
            <F label="Category">
              <Select
                size="lg"
                name="categoryId"
                required
                searchable
                aria-label="Category"
                placeholder="Select a category"
                searchPlaceholder="Search categories…"
                defaultValue={product?.categoryId ?? ""}
                options={categories.flatMap((c) => [
                  { value: c.id, label: `${c.name} (general)`, group: c.name },
                  ...c.children.map((s) => ({ value: s.id, label: s.name, group: c.name })),
                ])}
              />
            </F>
            <F label="Brand"><input name="brand" defaultValue={product?.brand ?? "The Bag Studio"} className="input" /></F>
            </div>
            <F label="Description" hint="Shown on the product page. Mention size, material, compartments, warranty.">
              <textarea name="description" required rows={7} defaultValue={product?.description} className="input h-auto py-2.5 leading-relaxed" />
            </F>
          </Card>

          <div className="grid 2xl:grid-cols-2 gap-5 items-start">
            <Card title="Photos" aside={<span className="text-xs text-muted">{kept.length + files.length} / 8</span>}>
              <div className="grid grid-cols-3 sm:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-4 gap-3">
                {photos.map((ph, i) => (
                  <Thumb key={ph.key} src={ph.src} cover={i === 0} isNew={i >= kept.length} onOpen={() => setViewing(i)} onRemove={ph.onRemove!} />
                ))}
                {kept.length + files.length < 8 && (
                  <label className="aspect-square rounded-xl border-2 border-dashed border-line grid place-items-center cursor-pointer text-muted hover:border-navy hover:text-navy text-xs text-center transition">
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
                        setFiles((prev) => [...prev, ...small].slice(0, 8 - kept.length));
                        setDirty(true);
                      }}
                    />
                  </label>
                )}
              </div>
              <p className="text-xs text-muted">Click a photo to see it larger. JPG, PNG or WebP; big photos are shrunk automatically and location data is removed. The first photo is the cover. New photos upload when you save.</p>
              {viewing !== null && photos.length > 0 && (
                <ImageViewer photos={photos} index={Math.min(viewing, photos.length - 1)} onIndex={setViewing} onClose={() => setViewing(null)} />
              )}
            </Card>

            <Card title="Shop filters" subtitle="Shoppers filter by these. Pick an existing value so products group together.">
              <div className="grid sm:grid-cols-3 2xl:grid-cols-1 gap-4">
                <F label="Colour"><input name="color" list="colors" defaultValue={product?.color ?? ""} placeholder="e.g. Black" className="input" /></F>
                <F label="Material"><input name="material" list="materials" defaultValue={product?.material ?? ""} placeholder="e.g. Canvas" className="input" /></F>
                <F label="Capacity / size"><input name="capacity" list="capacities" defaultValue={product?.capacity ?? ""} placeholder="e.g. 25L or 750ml" className="input" /></F>
              </div>
              <datalist id="colors">{suggestions.colors.map((v) => <option key={v} value={v} />)}</datalist>
              <datalist id="materials">{suggestions.materials.map((v) => <option key={v} value={v} />)}</datalist>
              <datalist id="capacities">{suggestions.capacities.map((v) => <option key={v} value={v} />)}</datalist>
            </Card>
          </div>
        </div>

        {/* Settings column */}
        <aside className="space-y-5">
          <Card title="Store preview">
            <div className="flex gap-3">
              <div className="relative size-24 shrink-0 rounded-xl overflow-hidden bg-sand border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cover && <img src={cover} alt="" className="size-full object-cover" />}
                {off >= 5 && <span className="absolute top-1.5 left-1.5 rounded-md bg-accent text-navy text-[10px] font-bold px-1.5 py-0.5">{off}% OFF</span>}
              </div>
              <div className="min-w-0 text-sm">
                <p className="font-medium line-clamp-2">{name || "Product name"}</p>
                <p className="mt-1">
                  <span className="font-bold text-navy">{p ? formatINR(p) : "₹—"}</span>
                  {off > 0 && <s className="ml-1.5 text-xs text-muted">{formatINR(m)}</s>}
                </p>
                <p className={cn("text-xs mt-1", stockN === 0 ? "text-red-700 font-medium" : stockN <= LOW ? "text-gold-ink font-medium" : "text-muted")}>
                  {stockN === 0 ? "Out of stock" : stockN <= LOW ? `Only ${stockN} left` : "In stock"}
                </p>
              </div>
            </div>
          </Card>

          <Card title="Visibility">
            <Switch label="Visible in store" hint="Turn off to hide it without deleting." on={active} set={(v) => { setActive(v); setDirty(true); }} />
            <Switch label="Featured" hint="Shown in Bestsellers on the home page." on={featured} set={(v) => { setFeatured(v); setDirty(true); }} icon={<Star className={cn("size-4", featured ? "fill-star text-star" : "text-muted")} />} />
          </Card>

          <Card title="Price & stock">
            <div className="grid grid-cols-2 gap-3">
              <F label="Selling price (₹)"><input name="price" type="number" min={0} step="1" required inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} className="input" /></F>
              <F label="MRP (₹)"><input name="mrp" type="number" min={0} step="1" required inputMode="numeric" value={mrp} onChange={(e) => setMrp(e.target.value)} className="input" /></F>
            </div>
            <p className="text-xs text-muted -mt-1">
              {m && p && m < p ? "MRP is lower than the price; it will be saved as the price." : off ? <>Shoppers see <b className="text-ink">{off}% off</b> (they save {formatINR(m - p)}).</> : "Set MRP above the price to show a discount."}
            </p>
            <F label="Stock (units)">
              <input name="stock" type="number" min={0} required inputMode="numeric" value={stock} onChange={(e) => setStock(e.target.value)} className={cn("input", stockN === 0 ? "border-red-300" : stockN <= LOW ? "border-accent" : "")} />
            </F>
          </Card>

          <Card title="GST" subtitle="Printed on the tax invoice. Ask your accountant for both. Prices above include GST.">
            <div className="grid grid-cols-2 gap-3">
              <F label="HSN code">
                <input name="hsnCode" defaultValue={product?.hsnCode ?? ""} inputMode="numeric" pattern="\d{4}(\d{2})?(\d{2})?" maxLength={8} placeholder="e.g. 4202" title="4, 6 or 8 digits" className="input" />
              </F>
              <F label="GST rate">
                <Select
                  size="lg"
                  name="gstRate"
                  aria-label="GST rate"
                  placeholder="Not set"
                  defaultValue={product?.gstRate != null ? String(product.gstRate) : ""}
                  options={GST_RATES.map((r) => ({ value: String(r), label: `${r}%` }))}
                />
              </F>
            </div>
            {(!product?.hsnCode || product.gstRate == null) && (
              <p className="text-xs text-gold-ink -mt-1">Orders with this product can&apos;t be shipped until both are set: the invoice needs them.</p>
            )}
          </Card>

          {stats && product && (
            <Card title="Sales">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <Stat label="Units sold" value={stats.sold} />
                <Stat label="Revenue" value={formatINR(stats.revenue)} />
                <Stat label="Orders" value={stats.orders} />
                <Stat label="Rating" value={stats.ratingCount ? <span className="inline-flex items-center gap-1"><Star className="size-3.5 fill-star text-star" />{stats.ratingAvg.toFixed(1)} <span className="text-xs text-muted font-normal">({stats.ratingCount})</span></span> : "—"} />
              </dl>
              <p className="text-xs text-muted">
                {stats.lastSold ? `Last sold ${stats.lastSold}.` : "Not sold yet."}
                {stats.hiddenReviews > 0 && ` ${stats.hiddenReviews} hidden ${stats.hiddenReviews === 1 ? "review" : "reviews"}.`}{" "}
                <Link href={`/admin/reviews?q=${encodeURIComponent(product.name)}`} className="text-navy font-medium hover:underline">See reviews</Link>
              </p>
            </Card>
          )}
        </aside>
      </div>
    </form>
  );
}

function Card({ title, subtitle, aside, children }: { title: string; subtitle?: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-4 md:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">{title}</h2>
          {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

function F({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted mt-1">{hint}</span>}
    </label>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-cream px-3 py-2.5">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums mt-0.5">{value}</dd>
    </div>
  );
}

function Switch({ label, hint, on, set, icon }: { label: string; hint: string; on: boolean; set: (v: boolean) => void; icon?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm flex items-center gap-1.5">{icon}{label}</p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={() => set(!on)}
        className={cn("relative inline-flex h-6 w-10 shrink-0 rounded-full transition mt-0.5", on ? "bg-success" : "bg-line")}
      >
        <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
      </button>
    </div>
  );
}

function Thumb({ src, onRemove, onOpen, cover, isNew }: { src: string; onRemove: () => void; onOpen: () => void; cover?: boolean; isNew?: boolean }) {
  return (
    <div className="group relative aspect-square rounded-xl overflow-hidden bg-sand border border-line">
      <button type="button" onClick={onOpen} className="block size-full cursor-zoom-in" aria-label="View photo larger">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="size-full object-cover transition group-hover:scale-105" />
      </button>
      {cover && <span className="absolute bottom-1.5 left-1.5 rounded-md bg-navy text-white text-[10px] font-semibold px-1.5 py-0.5">Cover</span>}
      {isNew && <span className="absolute bottom-1.5 right-1.5 rounded-md bg-accent text-navy text-[10px] font-semibold px-1.5 py-0.5">New</span>}
      <button type="button" onClick={onRemove} className="absolute top-1.5 right-1.5 grid place-items-center size-7 rounded-full bg-black/60 text-white hover:bg-black/80" aria-label="Remove photo">
        <X className="size-4" />
      </button>
    </div>
  );
}
