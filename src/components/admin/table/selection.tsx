"use client";

import { createContext, useContext, useEffect, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";

type Ctx = { selected: Set<string>; toggle: (id: string) => void; setAll: (ids: string[], on: boolean) => void; clear: () => void };
const SelectionCtx = createContext<Ctx | null>(null);
const useSel = () => {
  const c = useContext(SelectionCtx);
  if (!c) throw new Error("Selection components must be inside <SelectionProvider>");
  return c;
};

/** Holds the ticked row ids for a table. Cleared whenever the filters/page change. */
export function SelectionProvider({ children }: { children: React.ReactNode }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const sp = useSearchParams().toString();
  useEffect(() => setSelected(new Set()), [sp]);
  const value: Ctx = {
    selected,
    toggle: (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }),
    setAll: (ids, on) => setSelected(on ? new Set(ids) : new Set()),
    clear: () => setSelected(new Set()),
  };
  return <SelectionCtx.Provider value={value}>{children}</SelectionCtx.Provider>;
}

const box = "size-4 rounded border-line accent-navy cursor-pointer align-middle";

export function SelectAll({ ids }: { ids: string[] }) {
  const { selected, setAll } = useSel();
  const all = ids.length > 0 && ids.every((id) => selected.has(id));
  const some = !all && ids.some((id) => selected.has(id));
  return (
    <input
      type="checkbox"
      className={box}
      checked={all}
      ref={(el) => { if (el) el.indeterminate = some; }}
      onChange={(e) => setAll(ids, e.target.checked)}
      aria-label="Select all rows"
    />
  );
}

export function RowCheck({ id, label }: { id: string; label: string }) {
  const { selected, toggle } = useSel();
  return <input type="checkbox" className={box} checked={selected.has(id)} onChange={() => toggle(id)} aria-label={`Select ${label}`} />;
}

export type BulkAction = {
  label: string;
  /** Resolve to `null` when the user backed out (e.g. dismissed a prompt): nothing is shown or cleared. */
  run: (ids: string[]) => Promise<{ ok?: boolean; error?: string; message?: string } | void | null>;
  confirm?: string;
  danger?: boolean;
};

/** Navy bar that slides in above the table when rows are ticked. */
export function BulkBar({ actions, noun = "item" }: { actions: BulkAction[]; noun?: string }) {
  const { selected, clear } = useSel();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (msg) { const t = setTimeout(() => setMsg(null), 4000); return () => clearTimeout(t); } }, [msg]);
  const n = selected.size;
  if (!n && !msg) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 px-3 py-2 bg-navy text-white text-sm" role="region" aria-label="Bulk actions">
      {n > 0 ? (
        <>
          <span className="font-semibold mr-1">{n} {n === 1 ? noun : `${noun}s`} selected</span>
          {actions.map((a) => (
            <button
              key={a.label}
              disabled={pending}
              onClick={() => {
                if (a.confirm && !confirm(a.confirm.replace("{n}", String(n)))) return;
                start(async () => {
                  const res = await a.run([...selected]);
                  if (res === null) return;
                  if (res?.error) alert(res.error);
                  setMsg(res?.message ?? "Done.");
                  clear();
                });
              }}
              className={a.danger ? "h-8 px-3 rounded-lg bg-red-500/90 hover:bg-red-500 font-medium disabled:opacity-50" : "h-8 px-3 rounded-lg bg-white/12 hover:bg-white/20 font-medium disabled:opacity-50"}
            >
              {a.label}
            </button>
          ))}
          <button onClick={clear} className="ml-auto grid place-items-center size-8 rounded-lg hover:bg-white/10" aria-label="Clear selection"><X className="size-4" /></button>
        </>
      ) : (
        <span role="status">{msg}</span>
      )}
    </div>
  );
}
