import { LoadingLabel, Sk } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:py-10">
      <LoadingLabel />
      <Sk className="h-9 w-64" />
      <Sk className="h-4 w-full max-w-xl mt-3" />
      <Sk className="h-4 w-2/3 max-w-md mt-2" />
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3">
        {Array.from({ length: 8 }, (_, i) => <Sk key={i} className="aspect-square rounded-2xl" />)}
      </div>
    </div>
  );
}
