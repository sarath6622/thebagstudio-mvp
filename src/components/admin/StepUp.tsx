"use client";

import { useEffect, useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { confirmStepUp, ensureStepUp } from "@/actions/admin-auth";

/**
 * Re-entering the authenticator code before a risky action (D-060). Server actions answer `{ needsCode: true }`
 * when the code wasn't entered in the last 5 minutes; `withStepUp` then opens this dialog and, once the code
 * is accepted, runs the action again. One <StepUpDialog/> is mounted in the admin layout.
 */

let openDialog: (() => Promise<boolean>) | null = null;

/** Ask for the code. Resolves true once accepted, false if the admin cancels. */
export function requestCode(): Promise<boolean> {
  return openDialog ? openDialog() : Promise.resolve(false);
}

/** Run a server action; if it needs the code, ask for it and run it once more. */
export async function withStepUp<T>(run: () => Promise<T>): Promise<T> {
  const res = await run();
  if (res && typeof res === "object" && "needsCode" in res && res.needsCode) {
    if (await requestCode()) return run();
    return { ...res, error: "Not done: the authenticator code wasn't entered." };
  }
  return res;
}

/** For downloads (CSV): make sure the code is fresh, then go to the URL. */
export async function openWithStepUp(url: string) {
  const res = await withStepUp(() => ensureStepUp());
  if (res.ok) window.location.href = url;
}

export function StepUpDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    openDialog = () =>
      new Promise<boolean>((resolve) => {
        resolver.current?.(false);
        resolver.current = resolve;
        setCode("");
        setError("");
        ref.current?.showModal();
      });
    return () => {
      openDialog = null;
    };
  }, []);

  const close = (ok: boolean) => {
    ref.current?.close();
    resolver.current?.(ok);
    resolver.current = null;
  };

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close(false);
      }}
      className="m-auto w-[min(92vw,380px)] rounded-2xl p-0 backdrop:bg-black/50"
      aria-labelledby="stepup-title"
    >
      <form
        className="p-6 space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setPending(true);
          setError("");
          const res = await confirmStepUp(code).catch(() => ({ error: "Something went wrong. Try again." }) as const);
          setPending(false);
          if ("ok" in res && res.ok) {
            if (res.message) alert(res.message);
            close(true);
          } else setError(res.error ?? "That code didn't work.");
        }}
      >
        <div className="flex items-start gap-3">
          <ShieldCheck className="size-6 shrink-0 text-navy" />
          <div>
            <h2 id="stepup-title" className="font-semibold text-lg">Confirm it&apos;s you</h2>
            <p className="text-sm text-muted mt-0.5">Enter the code from your authenticator app. You won&apos;t be asked again for 5 minutes.</p>
          </div>
        </div>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          autoCapitalize="none"
          maxLength={12}
          placeholder="123456"
          aria-label="Authenticator code"
          className="input h-12 text-center text-xl font-semibold tracking-[.3em] pl-[.3em]"
          required
        />
        {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={() => close(false)} className="h-10 px-4 text-sm text-muted">Cancel</button>
          <button className="btn-primary h-10 px-4 text-sm" disabled={pending || code.trim().length < 6}>{pending ? "Checking…" : "Confirm"}</button>
        </div>
      </form>
    </dialog>
  );
}

/** "Export CSV" link that asks for the code first if needed. */
export function ExportLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        void openWithStepUp(href);
      }}
    >
      {children}
    </a>
  );
}
