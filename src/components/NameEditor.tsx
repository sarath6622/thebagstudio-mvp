"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { saveName } from "@/actions/auth";

export function NameEditor({ name }: { name: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(name);
  const [pending, start] = useTransition();
  if (!editing)
    return (
      <button onClick={() => setEditing(true)} className="flex items-center gap-2 font-semibold text-lg">
        {name || "Add your name"} <Pencil className="size-3.5 text-muted" />
      </button>
    );
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          await saveName(value);
          setEditing(false);
        });
      }}
    >
      <input autoFocus className="input h-9" value={value} onChange={(e) => setValue(e.target.value)} />
      <button disabled={pending} className="btn-primary h-9 px-3">Save</button>
    </form>
  );
}
