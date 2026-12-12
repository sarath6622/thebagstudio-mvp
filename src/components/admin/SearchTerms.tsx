"use client";

import { useState, useTransition } from "react";
import { EyeOff, Pin, Plus, X } from "lucide-react";
import { removeSearchTerm, saveSearchTerm } from "@/actions/search";
import { cn } from "@/lib/utils";

type Term = { id: string; kind: string; term: string; value: string | null };

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ error?: string }>, onOk?: () => void) =>
    start(async () => {
      const r = await fn();
      setError(r.error ?? null);
      if (!r.error) onOk?.();
    });
  return { pending, error, run };
}

/** Pin / Hide buttons on a row of the search report. */
export function TermActions({ query, pinnedId, hiddenId }: { query: string; pinnedId?: string; hiddenId?: string }) {
  const { pending, error, run } = useAction();
  const btn = "inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-medium disabled:opacity-50";
  return (
    <div className="flex items-center justify-end gap-1.5">
      {error && <span className="text-xs text-red-700">{error}</span>}
      <button
        type="button"
        disabled={pending || !!hiddenId}
        onClick={() => run(() => (pinnedId ? removeSearchTerm(pinnedId) : saveSearchTerm("pinned", query)))}
        className={cn(btn, pinnedId ? "border-navy bg-navy text-white" : "border-line hover:border-navy")}
        title={pinnedId ? "Stop offering this search to everyone" : "Always offer this search when the search box is opened"}
      >
        <Pin className="size-3.5" /> {pinnedId ? "Pinned" : "Pin"}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => (hiddenId ? removeSearchTerm(hiddenId) : saveSearchTerm("hidden", query)))}
        className={cn(btn, hiddenId ? "border-red-700 bg-red-50 text-red-800" : "border-line hover:border-red-700")}
        title={hiddenId ? "Allow this search in suggestions again" : "Never suggest this search to anyone"}
      >
        <EyeOff className="size-3.5" /> {hiddenId ? "Hidden" : "Hide"}
      </button>
    </div>
  );
}

const SECTIONS = [
  {
    kind: "pinned",
    title: "Pinned searches",
    help: "Offered to everyone when they open the search box, before the most popular searches. Useful while the shop is new.",
    placeholder: "e.g. school backpack",
  },
  {
    kind: "hidden",
    title: "Hidden searches",
    help: "Never suggested, however often people search them. A single word also hides searches that contain it.",
    placeholder: "e.g. a word to keep out",
  },
  {
    kind: "synonym",
    title: "Synonyms",
    help: "When customers type the word, also find products with these words. Built-in ones (rucksack, flask, jhola…) already work.",
    placeholder: "Customers type, e.g. pouch",
  },
] as const;

/** The shop's search words: add and remove pinned searches, hidden searches and synonyms. */
export function SearchWords({ terms }: { terms: Term[] }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {SECTIONS.map((s) => (
        <WordList key={s.kind} section={s} terms={terms.filter((t) => t.kind === s.kind)} />
      ))}
    </div>
  );
}

function WordList({ section, terms }: { section: (typeof SECTIONS)[number]; terms: Term[] }) {
  const { pending, error, run } = useAction();
  const [term, setTerm] = useState("");
  const [value, setValue] = useState("");
  const synonym = section.kind === "synonym";

  return (
    <div className="rounded-2xl border border-line bg-white p-4">
      <h2 className="font-semibold">{section.title}</h2>
      <p className="text-xs text-muted mt-1">{section.help}</p>
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {terms.length === 0 && <li className="text-sm text-muted">None yet.</li>}
        {terms.map((t) => (
          <li key={t.id} className="inline-flex items-center gap-1 rounded-full bg-sand pl-3 pr-1 h-8 text-sm">
            <span>
              {t.term}
              {t.value && <span className="text-muted"> → {t.value}</span>}
            </span>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => removeSearchTerm(t.id))}
              className="grid place-items-center size-6 rounded-full hover:bg-white"
              aria-label={`Remove ${t.term}`}
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveSearchTerm(section.kind, term, synonym ? value : undefined), () => {
            setTerm("");
            setValue("");
          });
        }}
      >
        <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder={section.placeholder} aria-label={section.placeholder} className="input h-10 text-sm flex-1 min-w-36" />
        {synonym && (
          <input value={value} onChange={(e) => setValue(e.target.value)} placeholder="Also find, e.g. sling" aria-label="Also find these words" className="input h-10 text-sm flex-1 min-w-36" />
        )}
        <button type="submit" disabled={pending || !term.trim()} className="btn-primary h-10 px-3 text-sm disabled:opacity-50">
          <Plus className="size-4" /> Add
        </button>
      </form>
      {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
