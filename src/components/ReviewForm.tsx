"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Camera, Star, X } from "lucide-react";
import { submitReview, type ReviewState } from "@/actions/reviews";
import { cn } from "@/lib/utils";
import { compressImages } from "@/lib/compress-image";

type Existing = { rating: number; title: string | null; body: string } | null;

export function ReviewForm({
  productId,
  loggedIn,
  canReview,
  existing,
  slug,
}: {
  productId: string;
  loggedIn: boolean;
  /** Only customers who bought this product may review it. */
  canReview: boolean;
  existing: Existing;
  slug: string;
}) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(submitReview, {});
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [files, setFiles] = useState<File[]>([]);
  const [open, setOpen] = useState(false);
  const [needRating, setNeedRating] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);

  useEffect(() => {
    if (state.ok) {
      setFiles([]);
      setOpen(false);
    }
  }, [state]);

  // Keep the hidden file input in sync with our previews (lets users remove a photo).
  useEffect(() => {
    if (!input.current) return;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    input.current.files = dt.files;
  }, [files]);

  if (!loggedIn)
    return (
      <Link href={`/login?next=/products/${slug}%23reviews`} className="btn-outline w-full mt-4">
        Log in to write a review
      </Link>
    );

  if (!canReview)
    return (
      <p className="mt-4 flex items-start gap-2 rounded-xl bg-cream px-3.5 py-3 text-sm">
        <BadgeCheck className="size-4 shrink-0 mt-0.5 text-success" />
        <span>Only customers who bought this product can review it. Once your order is confirmed, you can share your review here.</span>
      </p>
    );

  if (!open)
    return (
      <>
        {state.ok && <p className="mt-3 text-sm text-success font-medium">Thanks! Your review is live.</p>}
        <button onClick={() => setOpen(true)} className="btn-outline w-full mt-4">
          {existing ? "Edit your review" : "Write a customer review"}
        </button>
      </>
    );

  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!rating) {
          e.preventDefault();
          setNeedRating(true);
        }
      }}
      className="mt-4 space-y-4"
    >
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="rating" value={rating} />
      <div>
        <span className="label">Overall rating</span>
        <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((i) => (
            <button type="button" key={i} onClick={() => {
                setRating(i);
                setNeedRating(false);
              }} onMouseEnter={() => setHover(i)} aria-label={`${i} stars`} className="p-0.5">
              <Star className={cn("size-8 text-accent", (hover || rating) >= i && "fill-accent")} strokeWidth={1.5} />
            </button>
          ))}
        </div>
        {needRating && <p className="text-sm text-red-700 mt-1">Pick a star rating</p>}
      </div>
      <div>
        <label className="label" htmlFor="title">Headline</label>
        <input id="title" name="title" className="input" placeholder="What's most important to know?" defaultValue={existing?.title ?? ""} maxLength={100} />
      </div>
      <div>
        <label className="label" htmlFor="body">Your review</label>
        <textarea
          id="body"
          name="body"
          required
          rows={4}
          defaultValue={existing?.body ?? ""}
          className="input h-auto py-2.5"
          placeholder="How do you use it? What did you like or dislike?"
        />
      </div>
      <div>
        <span className="label">Add photos <span className="text-muted font-normal">(up to 5)</span></span>
        <div className="flex flex-wrap gap-2">
          {files.map((_, i) => (
            <div key={previews[i]} className="relative size-20 rounded-xl overflow-hidden bg-sand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={previews[i]} alt="" className="size-full object-cover" />
              <button
                type="button"
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
                className="absolute top-1 right-1 grid place-items-center size-6 rounded-full bg-black/60 text-white"
                aria-label="Remove photo"
              >
                <X className="size-3.5" />
              </button>
            </div>
          ))}
          {files.length < 5 && (
            <label className="size-20 rounded-xl border-2 border-dashed border-line grid place-items-center cursor-pointer text-muted hover:border-ink">
              <Camera className="size-6" />
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={async (e) => {
                  const picked = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  const small = await compressImages(picked);
                  setFiles((prev) => [...prev, ...small].slice(0, 5));
                }}
              />
            </label>
          )}
        </div>
        <input ref={input} type="file" name="photos" multiple className="hidden" />
        {existing && <p className="text-xs text-muted mt-1.5">Adding new photos replaces your previous ones.</p>}
      </div>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <div className="flex gap-2">
        <button type="button" className="btn-outline px-4" onClick={() => setOpen(false)}>Cancel</button>
        <button disabled={pending} className="btn-primary flex-1 whitespace-nowrap">{pending ? "Submitting…" : "Submit review"}</button>
      </div>
    </form>
  );
}
