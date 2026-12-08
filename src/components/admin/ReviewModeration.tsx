"use client";

import { useTransition } from "react";
import { Eye, EyeOff } from "lucide-react";
import { setReviewHidden, deleteReview } from "@/actions/admin";
import { DeleteButton } from "./DeleteButton";

export function ReviewModeration({ id, hidden }: { id: string; hidden: boolean }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex gap-1">
      <button disabled={pending} onClick={() => start(() => setReviewHidden(id, !hidden))} className="btn-outline h-9 px-3">
        {hidden ? <><Eye className="size-4" /> Show</> : <><EyeOff className="size-4" /> Hide</>}
      </button>
      <DeleteButton action={() => deleteReview(id)} confirmText="Delete this review permanently?" />
    </div>
  );
}
