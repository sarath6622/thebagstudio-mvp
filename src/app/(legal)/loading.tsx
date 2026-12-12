import { LoadingLabel, Sk } from "@/components/Skeleton";

/** Policy pages: title + paragraphs (D-045). */
export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <LoadingLabel />
      <Sk className="h-8 w-full max-w-md rounded-full" />
      <Sk className="h-9 w-64 mt-8" />
      <Sk className="h-4 w-40 mt-3" />
      {Array.from({ length: 4 }, (_, i) => <Sk key={i} className="h-24 mt-6 rounded-2xl" />)}
    </div>
  );
}
