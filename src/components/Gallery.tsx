"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Swipeable on mobile (scroll-snap), thumbnails on desktop. */
export function Gallery({ images, alt }: { images: string[]; alt: string }) {
  const [active, setActive] = useState(0);
  const track = useRef<HTMLDivElement>(null);
  const list = images.length ? images : ["/placeholder/tote/cccccc"];

  const go = (i: number) => {
    setActive(i);
    track.current?.scrollTo({ left: i * track.current.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="md:flex md:gap-3 md:sticky md:top-32 md:self-start">
      <div className="hidden md:flex flex-col gap-2 w-16 shrink-0">
        {list.map((src, i) => (
          <button
            key={src + i}
            onMouseEnter={() => go(i)}
            onClick={() => go(i)}
            className={cn("aspect-square rounded-lg overflow-hidden border-2", i === active ? "border-ink" : "border-transparent")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt="" className="size-full object-cover" />
          </button>
        ))}
      </div>
      <div className="relative flex-1 min-w-0">
        <div
          ref={track}
          onScroll={(e) => {
            const el = e.currentTarget;
            setActive(Math.round(el.scrollLeft / el.clientWidth));
          }}
          className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar md:rounded-3xl bg-sand"
        >
          {list.map((src, i) => (
            <div key={src + i} className="snap-center shrink-0 w-full aspect-square">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={`${alt} — image ${i + 1}`} className="size-full object-cover" />
            </div>
          ))}
        </div>
        {list.length > 1 && (
          <div className="md:hidden absolute bottom-3 inset-x-0 flex justify-center gap-1.5">
            {list.map((_, i) => (
              <span key={i} className={cn("h-1.5 rounded-full transition-all", i === active ? "w-5 bg-ink" : "w-1.5 bg-ink/30")} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
