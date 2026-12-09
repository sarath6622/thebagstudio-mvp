"use client";

import { useOptimistic, useTransition } from "react";
import { Star } from "lucide-react";
import { setProductFlag } from "@/actions/admin";
import { cn } from "@/lib/utils";

/** Inline switch for "visible in store" and star for "featured" in the products table. */
export function ProductToggle({ id, field, value, name }: { id: string; field: "active" | "featured"; value: boolean; name: string }) {
  const [, start] = useTransition();
  const [on, setOn] = useOptimistic(value);
  const flip = () => start(async () => { setOn(!on); await setProductFlag(id, field, !on); });

  if (field === "featured") {
    return (
      <button onClick={flip} aria-pressed={on} aria-label={`${on ? "Unfeature" : "Feature"} ${name}`} title={on ? "Featured on home page" : "Not featured"} className="grid place-items-center size-8 rounded-lg hover:bg-sand">
        <Star className={cn("size-[18px]", on ? "fill-accent text-accent" : "text-line")} />
      </button>
    );
  }
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={`Show ${name} in store`}
      title={on ? "Visible in store" : "Hidden from store"}
      onClick={flip}
      className={cn("relative inline-flex h-6 w-10 shrink-0 rounded-full transition", on ? "bg-success" : "bg-line")}
    >
      <span className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}
