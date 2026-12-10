import type { Metadata } from "next";
import { getSession } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";
import { turnstileSiteKey } from "@/lib/turnstile";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  // Not redirecting here: setting the session cookie re-renders this page mid-flow
  // (before the "your name" step). LoginForm handles already-logged-in visitors.
  const loggedIn = !!(await getSession());
  return (
    <div className="mx-auto max-w-md px-4 py-8 md:py-16">
      <div className="card p-6 md:p-8">
        <LoginForm next={safeNext} loggedIn={loggedIn} turnstileSiteKey={turnstileSiteKey()} />
      </div>
      <p className="text-xs text-muted text-center mt-4 px-6">
        By continuing you agree to The Bag Studio&apos;s Terms of Use and Privacy Notice.
      </p>
    </div>
  );
}
