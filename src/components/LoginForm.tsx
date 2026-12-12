"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Smartphone } from "lucide-react";
import { requestOtp, verifyOtpAction, saveName } from "@/actions/auth";
import { useTurnstile } from "./Turnstile";

type Step = "phone" | "otp" | "name";
const RESEND_SECONDS = 30;

/** The CAPTCHA widget lives here, outside the steps, so it stays mounted for "Resend" too. */
export function LoginForm({ next, loggedIn, turnstileSiteKey }: { next: string; loggedIn: boolean; turnstileSiteKey: string | null }) {
  const { ref, getToken } = useTurnstile(turnstileSiteKey);
  return (
    <>
      <LoginSteps next={next} loggedIn={loggedIn} getToken={getToken} />
      <div ref={ref} className="flex justify-center empty:hidden mt-4" />
    </>
  );
}

function LoginSteps({ next, loggedIn, getToken }: { next: string; loggedIn: boolean; getToken: () => Promise<string | null> }) {
  const router = useRouter();
  const [wasLoggedInOnArrival] = useState(loggedIn);
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [masked, setMasked] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string>();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [timer, setTimer] = useState(0);
  const [pending, start] = useTransition();
  const otpRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (timer <= 0) return;
    const t = setTimeout(() => setTimer(timer - 1), 1000);
    return () => clearTimeout(t);
  }, [timer]);

  useEffect(() => {
    if (step === "otp") otpRef.current?.focus();
  }, [step]);

  useEffect(() => {
    if (wasLoggedInOnArrival) router.replace(next);
  }, [wasLoggedInOnArrival, next, router]);

  const send = () =>
    start(async () => {
      setError("");
      const token = await getToken();
      const res = await requestOtp(phone, token ?? undefined);
      if (!res.ok) return setError(res.error);
      setMasked(res.masked);
      setDevCode(res.devCode);
      setCode("");
      setStep("otp");
      setTimer(RESEND_SECONDS);
    });

  const verify = (value = code) =>
    start(async () => {
      setError("");
      const res = await verifyOtpAction(phone, value);
      if (!res.ok) {
        setCode("");
        return setError(res.error);
      }
      if (res.isNew) setStep("name");
      else {
        router.replace(next);
        router.refresh();
      }
    });

  if (step === "name")
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            if (name.trim()) await saveName(name);
            router.replace(next);
            router.refresh();
          });
        }}
        className="space-y-5"
      >
        <div>
          <h1 className="font-display text-2xl font-bold">Welcome to The Bag Studio 👋</h1>
          <p className="text-sm text-muted mt-1">What should we call you?</p>
        </div>
        <input autoFocus className="input h-12" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        <button className="btn-accent w-full h-12" disabled={pending}>Continue</button>
        <button type="button" className="w-full text-sm text-muted" onClick={() => { router.replace(next); router.refresh(); }}>
          Skip for now
        </button>
      </form>
    );

  if (step === "otp")
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          verify();
        }}
        className="space-y-5"
      >
        <button type="button" onClick={() => setStep("phone")} className="inline-flex items-center gap-1 text-sm text-muted -mt-1">
          <ArrowLeft className="size-4" /> Change number
        </button>
        <div>
          <h1 className="font-display text-2xl font-bold">Enter verification code</h1>
          <p className="text-sm text-muted mt-1">
            We sent a 6-digit code to <span className="font-medium text-ink">{masked}</span>
          </p>
        </div>
        {devCode && (
          <div className="rounded-xl bg-accent/15 border border-accent/40 px-4 py-3 text-sm">
            <b>Demo mode:</b> SMS isn&apos;t switched on yet. Tap your code to fill it:{" "}
            <button type="button" className="font-mono font-bold underline" onClick={() => { setCode(devCode); verify(devCode); }}>
              {devCode}
            </button>
          </div>
        )}
        <input
          ref={otpRef}
          value={code}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "").slice(0, 6);
            setCode(v);
            if (v.length === 6) verify(v); // auto-submit, including SMS autofill
          }}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          placeholder="••••••"
          aria-label="One-time password"
          className="input h-14 text-center text-2xl font-semibold tracking-[.6em] pl-[.6em]"
        />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button className="btn-accent w-full h-12" disabled={pending || code.length !== 6}>
          {pending ? "Verifying…" : "Verify & continue"}
        </button>
        <p className="text-sm text-center text-muted">
          Didn&apos;t get it?{" "}
          {timer > 0 ? (
            <span>Resend in {timer}s</span>
          ) : (
            <button type="button" onClick={send} className="text-brand font-semibold" disabled={pending}>
              Resend OTP
            </button>
          )}
        </p>
      </form>
    );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
      className="space-y-5"
    >
      <div className="grid place-items-center size-12 rounded-2xl bg-sand">
        <Smartphone className="size-6 text-brand" />
      </div>
      <div>
        <h1 className="font-display text-2xl font-bold">Log in or sign up</h1>
        <p className="text-sm text-muted mt-1">Enter your mobile number — we&apos;ll text you a one-time code. No password needed.</p>
      </div>
      <div>
        <label htmlFor="phone" className="label">Mobile number</label>
        <div className="flex h-12 rounded-xl border border-line bg-white focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/10 overflow-hidden">
          <span className="grid place-items-center px-3.5 border-r border-line text-sm font-medium bg-sand/50">+91</span>
          <input
            id="phone"
            autoFocus
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, "").slice(-10))}
            className="flex-1 min-w-0 px-3.5 text-[17px] tracking-wide outline-none bg-transparent"
          />
        </div>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button className="btn-accent w-full h-12" disabled={pending || phone.length !== 10}>
        {pending ? "Sending…" : "Get OTP"}
      </button>
      {/* The notice before consent (DPDP, D-081): logging in records that this version was accepted. */}
      <p className="text-xs text-muted text-center">
        By continuing, you agree to our{" "}
        <Link href="/terms" className="underline underline-offset-2">Terms</Link> and{" "}
        <Link href="/privacy" className="underline underline-offset-2">Privacy notice</Link>.
      </p>
    </form>
  );
}
