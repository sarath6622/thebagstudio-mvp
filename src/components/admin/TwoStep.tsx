"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, Copy, Download, KeyRound } from "lucide-react";
import { finishEnrolment, verifyAdminCode, type CodeState } from "@/actions/admin-auth";

/** 6-digit code box shared by enrolment, sign-in and the step-up dialog. Accepts a backup code when `allowBackup`. */
export function CodeInput({ allowBackup, autoFocus = true, value, onChange }: { allowBackup?: boolean; autoFocus?: boolean; value?: string; onChange?: (v: string) => void }) {
  return (
    <input
      name="code"
      autoFocus={autoFocus}
      value={value}
      onChange={onChange ? (e) => onChange(e.target.value) : undefined}
      inputMode={allowBackup ? "text" : "numeric"}
      autoComplete="one-time-code"
      autoCapitalize="none"
      spellCheck={false}
      maxLength={allowBackup ? 12 : 6}
      placeholder="123456"
      aria-label="Authenticator code"
      className="input h-14 text-center text-2xl font-semibold tracking-[.3em] pl-[.3em]"
      required
    />
  );
}

/**
 * Leaving the sign-in page always loads the admin fresh (a full page load, not a client-side navigation).
 * In production Next.js prefetches links and briefly keeps their answers in the browser; the answer for
 * /admin from before the code was entered ("go to /login/2fa") would otherwise be reused, and the page
 * would bounce between the two forever ("Application error" on QA, v0.15.0).
 */
const goToAdmin = (next: string) => window.location.replace(next);

/** Shown once: the backup codes, with copy / download, then on to the admin. */
export function BackupCodes({ codes, next }: { codes: string[]; next: string }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const text = `The Bag Studio admin backup codes\nEach works once. Keep them somewhere safe.\n\n${codes.join("\n")}\n`;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold">Save your backup codes</h1>
        <p className="text-sm text-muted mt-1">
          If you lose your phone, each of these lets you in once instead of the app code. This is the only time they&apos;re shown.
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2 rounded-xl border border-line bg-cream/60 p-4 font-mono text-base">
        {codes.map((c) => (
          <li key={c} className="text-center">{c}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <button
          type="button"
          className="btn-outline flex-1 h-11 text-sm"
          onClick={async () => {
            await navigator.clipboard.writeText(text).catch(() => {});
            setCopied(true);
          }}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copied" : "Copy"}
        </button>
        <a className="btn-outline flex-1 h-11 text-sm" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`} download="tbs-backup-codes.txt">
          <Download className="size-4" /> Download
        </a>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-0.5 size-5 accent-navy" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        I&apos;ve saved these somewhere safe (not only on this phone).
      </label>
      {saved ? (
        <a href={next} className="btn-accent w-full h-12">Continue to admin</a>
      ) : (
        <button className="btn-accent w-full h-12" disabled>Continue to admin</button>
      )}
    </div>
  );
}

export function EnrolForm({ qrSvg, secret, next }: { qrSvg: string; secret: string; next: string }) {
  const [state, action, pending] = useActionState<CodeState, FormData>(finishEnrolment, {});
  if (state.backupCodes) return <BackupCodes codes={state.backupCodes} next={next} />;
  return (
    <form action={action} className="space-y-5">
      <div>
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><KeyRound className="size-4" /> Admin sign-in</p>
        <h1 className="font-display text-2xl font-bold mt-1">Set up two-step login</h1>
        <p className="text-sm text-muted mt-1">The admin panel needs a code from an authenticator app as well as your phone. You set this up once.</p>
      </div>
      <ol className="space-y-4 text-sm">
        <li>
          <b>1.</b> Install an authenticator app: Google Authenticator, Microsoft Authenticator or similar.
        </li>
        <li>
          <b>2.</b> In the app, add an account and scan this code:
          <div className="mt-3 mx-auto w-48 rounded-xl bg-white p-2 border border-line" dangerouslySetInnerHTML={{ __html: qrSvg }} />
          <details className="mt-2 text-muted">
            <summary className="cursor-pointer">Can&apos;t scan? Type this key instead</summary>
            <p className="mt-2 font-mono text-base text-ink tracking-wide select-all">{secret}</p>
          </details>
        </li>
        <li>
          <b>3.</b> Enter the 6-digit code the app shows:
        </li>
      </ol>
      <CodeInput />
      {state.error && <p className="text-sm text-red-700" role="alert">{state.error}</p>}
      <button className="btn-accent w-full h-12" disabled={pending}>{pending ? "Checking…" : "Turn on two-step login"}</button>
    </form>
  );
}

export function VerifyForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<CodeState, FormData>(verifyAdminCode, {});
  useEffect(() => {
    if (state.done) goToAdmin(state.done);
  }, [state.done]);
  if (state.backupLeft != null) {
    return (
      <div className="space-y-5">
        <h1 className="font-display text-2xl font-bold">Backup code used</h1>
        <p className="text-sm text-muted">
          {state.backupLeft === 0
            ? "That was your last backup code. Make new ones from Admins & security."
            : `You have ${state.backupLeft} backup ${state.backupLeft === 1 ? "code" : "codes"} left. If your phone is lost, ask the owner to reset your authenticator.`}
        </p>
        <a href={next} className="btn-accent w-full h-12">Continue to admin</a>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="next" value={next} />
      <div>
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><KeyRound className="size-4" /> Admin sign-in</p>
        <h1 className="font-display text-2xl font-bold mt-1">Enter your authenticator code</h1>
        <p className="text-sm text-muted mt-1">Open your authenticator app and enter the 6-digit code for The Bag Studio.</p>
      </div>
      <CodeInput allowBackup />
      {state.error && <p className="text-sm text-red-700" role="alert">{state.error}</p>}
      <button className="btn-accent w-full h-12" disabled={pending || !!state.done}>{pending ? "Checking…" : state.done ? "Opening the admin…" : "Continue"}</button>
      <p className="text-xs text-muted text-center">Lost your phone? Type one of your backup codes instead.</p>
    </form>
  );
}
