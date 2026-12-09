"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type ViewerPhoto = { src: string; label?: string; badge?: string; onRemove?: () => void };

/**
 * Full-screen photo viewer: blurred backdrop, enlarged photo, prev/next, thumbnail strip.
 * Keyboard: ← → to move, Esc to close. Click the backdrop to close.
 */
export function ImageViewer({ photos, index, onIndex, onClose }: { photos: ViewerPhoto[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const n = photos.length;
  const photo = photos[Math.min(index, n - 1)];

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      prevFocus?.focus?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight" && n > 1) onIndex((index + 1) % n);
      else if (e.key === "ArrowLeft" && n > 1) onIndex((index - 1 + n) % n);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, n, onIndex, onClose]);

  if (!photo) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} of ${n}`}
      className="fixed inset-0 z-[70] flex flex-col bg-navy/50 backdrop-blur-md animate-[fadeIn_.15s_ease-out]"
      onClick={(e) => {
        // Anything that isn't a photo or a control counts as the backdrop.
        if (!(e.target as HTMLElement).closest("button, img")) onClose();
      }}
    >
      {/* Top bar */}
      <div className="flex items-center gap-3 px-4 md:px-6 h-16 text-white shrink-0">
        <p className="text-sm font-medium tabular-nums">Photo {index + 1} of {n}</p>
        {photo.badge && <span className="rounded-md bg-accent text-navy text-[11px] font-semibold px-2 py-0.5">{photo.badge}</span>}
        {photo.label && <span className="text-sm text-white/70 truncate">{photo.label}</span>}
        <div className="ml-auto flex items-center gap-2">
          {photo.onRemove && (
            <button
              type="button"
              onClick={() => {
                photo.onRemove!();
                if (n <= 1) onClose();
                else if (index >= n - 1) onIndex(index - 1);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white/10 hover:bg-red-500 text-sm font-medium transition"
            >
              <Trash2 className="size-4" /> Remove
            </button>
          )}
          <button ref={closeRef} type="button" onClick={onClose} className="grid place-items-center size-9 rounded-lg bg-white/10 hover:bg-white/20" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
      </div>

      {/* Photo */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-4 md:px-20">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={photo.src}
          src={photo.src}
          alt={`Product photo ${index + 1}`}
          className="max-h-full max-w-full object-contain rounded-2xl bg-white shadow-2xl"
        />
        {n > 1 && (
          <>
            <button type="button" aria-label="Previous photo" onClick={() => onIndex((index - 1 + n) % n)} className="absolute left-3 md:left-6 grid place-items-center size-11 rounded-full bg-white/90 text-navy shadow-lg hover:bg-white">
              <ChevronLeft className="size-5" />
            </button>
            <button type="button" aria-label="Next photo" onClick={() => onIndex((index + 1) % n)} className="absolute right-3 md:right-6 grid place-items-center size-11 rounded-full bg-white/90 text-navy shadow-lg hover:bg-white">
              <ChevronRight className="size-5" />
            </button>
          </>
        )}
      </div>

      {/* Thumbnail strip */}
      {n > 1 && (
        <div className="shrink-0 flex justify-center gap-2 px-4 py-4 overflow-x-auto">
          {photos.map((p, i) => (
            <button
              key={p.src}
              type="button"
              onClick={() => onIndex(i)}
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === index ? "true" : undefined}
              className={cn("size-16 shrink-0 rounded-lg overflow-hidden bg-white border-2 transition", i === index ? "border-accent" : "border-transparent opacity-60 hover:opacity-100")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.src} alt="" className="size-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
