import { LoadingLabel, Sk } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-10">
      <LoadingLabel />
      <Sk className="h-8 w-44" />
      <div className="mt-6 space-y-3">
        {Array.from({ length: 3 }, (_, i) => <Sk key={i} className="h-28 rounded-2xl" />)}
      </div>
    </div>
  );
}
