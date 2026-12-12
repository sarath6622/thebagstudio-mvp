import { Sk } from "@/components/Skeleton";

export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:py-10 space-y-4" aria-busy="true">
      <Sk className="h-5 w-40" />
      <Sk className="h-[32rem] w-full rounded-2xl" />
    </div>
  );
}
