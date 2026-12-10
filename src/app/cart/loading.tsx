import { LoadingLabel, Sk } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:py-10">
      <LoadingLabel />
      <Sk className="h-6 w-64 mx-auto" />
      <Sk className="h-8 w-48 mt-5" />
      <div className="mt-5 grid lg:grid-cols-[1fr_340px] gap-5 items-start">
        <div className="space-y-3">
          {Array.from({ length: 2 }, (_, i) => (
            <div key={i} className="card p-3 flex gap-3">
              <Sk className="size-24 shrink-0" />
              <div className="flex-1 space-y-2 py-1">
                <Sk className="h-4 w-4/5" />
                <Sk className="h-4 w-1/3" />
                <Sk className="h-9 w-28 mt-3" />
              </div>
            </div>
          ))}
        </div>
        <Sk className="h-56" />
      </div>
    </div>
  );
}
