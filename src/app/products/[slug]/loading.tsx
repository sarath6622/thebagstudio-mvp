import { LoadingLabel, Sk } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl md:px-6 md:py-6">
      <LoadingLabel />
      <div className="grid lg:grid-cols-[7fr_5fr] gap-6 lg:gap-10">
        <Sk className="aspect-square rounded-none md:rounded-2xl" />
        <div className="px-4 md:px-0 space-y-3">
          <Sk className="h-4 w-28" />
          <Sk className="h-8 w-11/12" />
          <Sk className="h-8 w-2/3" />
          <Sk className="h-5 w-40" />
          <Sk className="h-10 w-48 mt-4" />
          <Sk className="h-12 w-full mt-6" />
        </div>
      </div>
    </div>
  );
}
