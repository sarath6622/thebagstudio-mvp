import { CardSk, LoadingLabel, Sk } from "@/components/Skeleton";

/**
 * Home only: hero + category row + product row. It lives in the (home) route group, not at the app root, so it
 * doesn't wrap every route: a root loading boundary makes admin and checkout forms hang on "Saving…" on
 * production builds (React/Next bug fixed in Next 16.3; D-072). Other store routes have their own loading.tsx.
 */
export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl md:px-4 md:pt-6">
      <LoadingLabel />
      <Sk className="h-[22rem] md:h-[26rem] rounded-none md:rounded-3xl" />
      <div className="px-4 md:px-0 mt-10">
        <Sk className="h-7 w-52" />
        <div className="mt-4 flex gap-3 overflow-hidden">
          {Array.from({ length: 6 }, (_, i) => <Sk key={i} className="size-24 md:size-44 shrink-0" />)}
        </div>
        <Sk className="h-7 w-40 mt-10" />
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
          {Array.from({ length: 4 }, (_, i) => <CardSk key={i} />)}
        </div>
      </div>
    </div>
  );
}
