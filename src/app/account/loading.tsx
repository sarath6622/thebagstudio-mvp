import { LoadingLabel, Sk } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-lg px-4 py-6 md:py-10 space-y-4">
      <LoadingLabel />
      <div className="card p-5 flex items-center gap-4">
        <Sk className="size-14 rounded-full shrink-0" />
        <div className="flex-1 space-y-2">
          <Sk className="h-5 w-1/2" />
          <Sk className="h-4 w-1/3" />
        </div>
      </div>
      <div className="card divide-y divide-line">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex items-center gap-3 px-5 py-4">
            <Sk className="size-5 rounded-md" />
            <Sk className="h-4 flex-1 max-w-40" />
          </div>
        ))}
      </div>
    </div>
  );
}
