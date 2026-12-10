"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, UserPlus } from "lucide-react";
import { addAdmin, changeAdminRole, newBackupCodes, resetAdminAuthenticator } from "@/actions/admin-auth";
import { Select } from "@/components/ui/Select";
import { withStepUp } from "./StepUp";

/** Admins & security (D-060). Every change here needs the authenticator code (withStepUp). */

export function AddAdminForm() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("ADMIN");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="grid gap-3 md:grid-cols-[1fr_1fr_160px_auto] md:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setMsg(null);
          const res = await withStepUp(() => addAdmin(phone, name, role));
          if (res.error) return setMsg({ text: res.error, bad: true });
          setMsg({ text: res.message ?? "Added." });
          setPhone("");
          setName("");
          router.refresh();
        });
      }}
    >
      <div>
        <label className="label" htmlFor="admin-phone">Mobile number</label>
        <input id="admin-phone" className="input" inputMode="tel" autoComplete="off" placeholder="10-digit number" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      </div>
      <div>
        <label className="label" htmlFor="admin-name">Name (optional)</label>
        <input id="admin-name" className="input" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
      </div>
      <div>
        <span className="label">Role</span>
        <Select value={role} onChange={setRole} aria-label="Role" options={[{ value: "ADMIN", label: "Admin" }, { value: "OWNER", label: "Owner" }]} />
      </div>
      <button className="btn-primary h-11 px-4 text-sm" disabled={pending}>
        <UserPlus className="size-4" /> {pending ? "Adding…" : "Add admin"}
      </button>
      {msg && <p className={`md:col-span-4 text-sm ${msg.bad ? "text-red-700" : "text-success"}`} role="status">{msg.text}</p>}
    </form>
  );
}

export function AdminRowActions({ userId, role, enrolled }: { userId: string; role: string; enrolled: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [value, setValue] = useState(role);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const run = (fn: () => ReturnType<typeof changeAdminRole>, revert?: () => void) =>
    start(async () => {
      setMsg(null);
      const res = await withStepUp(fn);
      if (res.error) {
        revert?.();
        return setMsg({ text: res.error, bad: true });
      }
      setMsg(res.message ? { text: res.message } : null);
      router.refresh();
    });
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {enrolled && (
          <button
            type="button"
            disabled={pending}
            className="text-xs font-medium text-navy underline underline-offset-2 disabled:opacity-50"
            onClick={() => {
              if (confirm("Reset their authenticator? Use this if they lost their phone. They'll be signed out and set it up again at their next admin visit.")) {
                run(() => resetAdminAuthenticator(userId));
              }
            }}
          >
            Reset authenticator
          </button>
        )}
        <Select
          size="sm"
          value={value}
          disabled={pending}
          aria-label="Role"
          onChange={(next) => {
            if (next === "CUSTOMER" && !confirm("Remove their admin access? It ends straight away on every device.")) return;
            const before = value;
            setValue(next);
            run(() => changeAdminRole(userId, next), () => setValue(before));
          }}
          options={[
            { value: "ADMIN", label: "Admin" },
            { value: "OWNER", label: "Owner" },
            { value: "CUSTOMER", label: "Remove admin" },
          ]}
        />
      </div>
      {msg && <p className={`text-xs ${msg.bad ? "text-red-700" : "text-success"}`} role="status">{msg.text}</p>}
    </div>
  );
}

export function NewBackupCodesButton() {
  const [pending, start] = useTransition();
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  if (codes) {
    return (
      <div className="space-y-2">
        <p className="text-sm font-medium">Your new backup codes (the old ones no longer work). Save them now: they won&apos;t be shown again.</p>
        <ul className="grid grid-cols-2 sm:grid-cols-5 gap-2 rounded-xl border border-line bg-cream/60 p-3 font-mono text-sm">
          {codes.map((c) => <li key={c} className="text-center">{c}</li>)}
        </ul>
        <button type="button" className="text-xs font-medium text-navy underline underline-offset-2" onClick={() => navigator.clipboard.writeText(codes.join("\n")).catch(() => {})}>
          Copy
        </button>
      </div>
    );
  }
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        className="btn-outline h-10 px-3 text-sm"
        onClick={() => {
          if (!confirm("Make 10 new backup codes? Your current ones stop working.")) return;
          start(async () => {
            setError("");
            const res = await withStepUp(() => newBackupCodes());
            if (res.error) setError(res.error);
            else if (res.codes) setCodes(res.codes);
          });
        }}
      >
        <KeyRound className="size-4" /> {pending ? "Working…" : "New backup codes"}
      </button>
      {error && <p className="text-sm text-red-700 mt-1" role="alert">{error}</p>}
    </div>
  );
}
