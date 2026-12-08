"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

type Photo = { url: string; caption?: string };

export function PhotoLightbox({ photos, className, thumbClass }: { photos: Photo[]; className?: string; thumbClass?: string }) {
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i! + 1) % photos.length);
      if (e.key === "ArrowLeft") setOpen((i) => (i! - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, photos.length]);

  return (
    <>
      <div className={className}>
        {photos.map((p, i) => (
          <button key={p.url + i} onClick={() => setOpen(i)} className={`rounded-xl overflow-hidden bg-sand ${thumbClass}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt={p.caption ?? "Customer photo"} loading="lazy" className="size-full object-cover" />
          </button>
        ))}
      </div>
      {open !== null && (
        <div className="fixed inset-0 z-[60] bg-black/90 flex flex-col" onClick={() => setOpen(null)}>
          <div className="flex justify-between items-center p-4 text-white text-sm">
            <span>{photos[open].caption}</span>
            <button aria-label="Close" className="p-2"><X className="size-6" /></button>
          </div>
          <div className="flex-1 flex items-center justify-center px-4 pb-8 relative" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photos[open].url} alt="" className="max-h-full max-w-full object-contain rounded-lg" />
            {photos.length > 1 && (
              <>
                <button aria-label="Previous" onClick={() => setOpen((open - 1 + photos.length) % photos.length)} className="absolute left-2 p-3 rounded-full bg-white/10 text-white">
                  <ChevronLeft className="size-5" />
                </button>
                <button aria-label="Next" onClick={() => setOpen((open + 1) % photos.length)} className="absolute right-2 p-3 rounded-full bg-white/10 text-white">
                  <ChevronRight className="size-5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
