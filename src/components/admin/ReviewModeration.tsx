"use client";

import { useTransition } from "react";
import { Eye, EyeOff } from "lucide-react";
import { setReviewHidden, deleteReview } from "@/actions/admin";
import { DeleteButton } from "./DeleteButton";

export function ReviewModeration({ id, hidden }: { id: string; hidden: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center justify-end gap-0.5">
      <button disabled={pending} onClick={() => start(() => setReviewHidden(id, !hidden))} className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-line bg-white text-xs font-medium hover:border-navy disabled:opacity-50">
        {hidden ? <><Eye className="size-3.5" /> Show</> : <><EyeOff className="size-3.5" /> Hide</>}
      </button>
      <DeleteButton action={() => deleteReview(id)} confirmText="Delete this review permanently?" />
    </div>
  );
}
