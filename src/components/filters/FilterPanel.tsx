"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { Facets } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { Stars } from "../Stars";
import { useFilters } from "./useFilters";

type Cat = { id: string; name: string; slug: string; children: { id: string; name: string; slug: string }[] };

const PRICE_BUCKETS = [
  { label: "Under ₹500", min: "", max: "500" },
  { label: "₹500 – ₹1,000", min: "500", max: "1000" },
  { label: "₹1,000 – ₹2,000", min: "1000", max: "2000" },
  { label: "₹2,000 – ₹5,000", min: "2000", max: "5000" },
  { label: "Over ₹5,000", min: "5000", max: "" },
];

const SWATCH: Record<string, string> = {
  Black: "#1d1a16", Brown: "#7a4a2a", Tan: "#c39563", Navy: "#1f2f57", Olive: "#6b6b3a", Grey: "#8b8b8b",
  Red: "#b3322b", Green: "#2f7a4f", Blue: "#2f6fb3", White: "#ffffff", Pink: "#e58fa8", Beige: "#e7d7bd",
  Silver: "#c0c0c0", Teal: "#2a8c8c", Yellow: "#f2c53d", Orange: "#e8742a", Purple: "#7b4fa8",
};

export function FilterPanel({ facets, categories }: { facets: Facets; categories: Cat[] }) {
  const { sp, getList, update, toggle } = useFilters();
  const category = sp.get("category") ?? "";
  const minPrice = sp.get("minPrice") ?? "";
  const maxPrice = sp.get("maxPrice") ?? "";
  const rating = sp.get("rating") ?? "";
  const [min, setMin] = useState(minPrice);
  const [max, setMax] = useState(maxPrice);

  return (
    <div className="space-y-1 text-sm">
      <Section title="Category">
        <ul className="space-y-0.5">
          <li>
            <Option active={!category} onClick={() => update({ category: null })}>All products</Option>
          </li>
          {categories.map((c) => (
            <li key={c.id}>
              <Option active={category === c.slug} onClick={() => update({ category: c.slug })} bold>
                {c.name}
              </Option>
              <ul className="pl-3">
                {c.children.map((s) => (
                  <li key={s.id}>
                    <Option active={category === s.slug} onClick={() => update({ category: s.slug })}>
                      {s.name}
                    </Option>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Customer reviews">
        {[4, 3, 2].map((r) => (
          <button
            key={r}
            onClick={() => update({ rating: rating === String(r) ? null : String(r) })}
            className={cn("flex items-center gap-2 py-1.5 w-full text-left", rating === String(r) && "font-semibold text-brand")}
          >
            <Stars value={r} size={15} /> <span>& up</span>
          </button>
        ))}
      </Section>

      <Section title="Price">
        <ul className="space-y-0.5">
          {PRICE_BUCKETS.map((b) => {
            const active = minPrice === b.min && maxPrice === b.max;
            return (
              <li key={b.label}>
                <Option
                  active={active}
                  onClick={() => {
                    setMin(active ? "" : b.min);
                    setMax(active ? "" : b.max);
                    update(active ? { minPrice: null, maxPrice: null } : { minPrice: b.min || null, maxPrice: b.max || null });
                  }}
                >
                  {b.label}
                </Option>
              </li>
            );
          })}
        </ul>
        <form
          className="flex items-center gap-2 mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            update({ minPrice: min || null, maxPrice: max || null });
          }}
        >
          <input className="input h-9 text-sm" inputMode="numeric" placeholder="₹ Min" value={min} onChange={(e) => setMin(e.target.value.replace(/\D/g, ""))} />
          <input className="input h-9 text-sm" inputMode="numeric" placeholder="₹ Max" value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} />
          <button className="btn-outline h-9 px-3">Go</button>
        </form>
      </Section>

      {facets.brands.length > 1 && (
        <CheckList title="Brand" items={facets.brands} selected={getList("brand")} onToggle={(v) => toggle("brand", v)} />
      )}

      {facets.colors.length > 0 && (
        <Section title="Colour">
          <div className="flex flex-wrap gap-2">
            {facets.colors.map((c) => {
              const on = getList("color").includes(c.value);
              return (
                <button
                  key={c.value}
                  onClick={() => toggle("color", c.value)}
                  title={`${c.value} (${c.count})`}
                  className={cn("flex items-center gap-1.5 rounded-full border pl-1 pr-2.5 h-8", on ? "border-ink ring-1 ring-ink" : "border-line bg-white")}
                >
                  <span className="size-5 rounded-full border border-black/10" style={{ background: SWATCH[c.value] ?? "#ccc" }} />
                  <span className="text-xs">{c.value}</span>
                </button>
              );
            })}
          </div>
        </Section>
      )}

      {facets.materials.length > 0 && (
        <CheckList title="Material" items={facets.materials} selected={getList("material")} onToggle={(v) => toggle("material", v)} />
      )}
      {facets.capacities.length > 0 && (
        <CheckList title="Capacity" items={facets.capacities} selected={getList("capacity")} onToggle={(v) => toggle("capacity", v)} />
      )}

      <Section title="Availability">
        <label className="flex items-center gap-2.5 py-1.5 cursor-pointer">
          <Box on={sp.get("inStock") === "1"} />
          <input
            type="checkbox"
            className="sr-only"
            checked={sp.get("inStock") === "1"}
            onChange={(e) => update({ inStock: e.target.checked ? "1" : null })}
          />
          Exclude out of stock
        </label>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="border-b border-line py-3">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between font-semibold py-1">
        {title}
        <ChevronDown className={cn("size-4 transition", !open && "-rotate-90")} />
      </button>
      {open && <div className="mt-2">{children}</div>}
    </div>
  );
}

function Option({ active, onClick, children, bold }: { active: boolean; onClick: () => void; children: React.ReactNode; bold?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cn("py-1.5 text-left w-full hover:text-brand", bold && "font-medium", active && "text-brand font-semibold")}
    >
      {children}
    </button>
  );
}

function Box({ on }: { on: boolean }) {
  return (
    <span className={cn("grid place-items-center size-5 rounded-md border shrink-0", on ? "bg-ink border-ink text-cream" : "border-line bg-white")}>
      {on && <Check className="size-3.5" strokeWidth={3} />}
    </span>
  );
}

function CheckList({
  title, items, selected, onToggle,
}: { title: string; items: { value: string; count: number }[]; selected: string[]; onToggle: (v: string) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 6);
  return (
    <Section title={title}>
      {shown.map((i) => {
        const on = selected.includes(i.value);
        return (
          <label key={i.value} className="flex items-center gap-2.5 py-1.5 cursor-pointer">
            <Box on={on} />
            <input type="checkbox" className="sr-only" checked={on} onChange={() => onToggle(i.value)} />
            <span className="flex-1">{i.value}</span>
            <span className="text-muted text-xs">{i.count}</span>
          </label>
        );
      })}
      {items.length > 6 && (
        <button className="text-brand text-xs font-medium mt-1" onClick={() => setAll(!all)}>
          {all ? "See less" : `See all ${items.length}`}
        </button>
      )}
    </Section>
  );
}
