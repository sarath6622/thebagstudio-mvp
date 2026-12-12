import { LoadingLabel, Sk } from "@/components/Skeleton";

/** What's new: title + a few release cards (D-045). */
export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <LoadingLabel />
      <Sk className="h-8 w-48" />
      <Sk className="h-4 w-72 mt-3" />
      {Array.from({ length: 3 }, (_, i) => <Sk key={i} className="h-40 mt-6 rounded-2xl" />)}
    </div>
  );
}
