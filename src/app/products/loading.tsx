import { CardSk, LoadingLabel, Sk } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-4 md:py-8">
      <LoadingLabel />
      <Sk className="h-8 w-44" />
      <Sk className="h-4 w-16 mt-2" />
      <div className="mt-4 flex gap-2">
        <Sk className="h-10 flex-1 md:flex-none md:w-32 rounded-full" />
        <Sk className="h-10 flex-1 md:flex-none md:w-44 rounded-full" />
      </div>
      <div className="mt-5 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 md:gap-4">
        {Array.from({ length: 8 }, (_, i) => <CardSk key={i} />)}
      </div>
    </div>
  );
}
