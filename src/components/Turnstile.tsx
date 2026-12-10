"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * Cloudflare Turnstile (D-062). Invisible unless Cloudflare wants the visitor to tick a box
 * (`appearance: "interaction-only"`). `getToken()` runs the check and resolves with a one-time token for the
 * server (or null if it failed); call it once per request, e.g. per "Get OTP" / "Resend".
 * With no site key (local development) it renders nothing and `getToken()` resolves null.
 */

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  execute: (id: string) => void;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<void> | null = null;
function loadScript() {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loading = null;
      reject(new Error("Turnstile failed to load"));
    };
    document.head.appendChild(s);
  });
  return loading;
}

export function useTurnstile(siteKey: string | null) {
  const ref = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const waiting = useRef<((token: string | null) => void) | null>(null);
  const ready = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    const finish = (token: string | null) => {
      waiting.current?.(token);
      waiting.current = null;
    };
    ready.current = loadScript().then(() => {
      if (cancelled || !ref.current || !window.turnstile) return;
      widget.current = window.turnstile.render(ref.current, {
        sitekey: siteKey,
        execution: "execute",
        appearance: "interaction-only",
        action: "login",
        callback: (token: string) => finish(token),
        "error-callback": () => finish(null),
        "expired-callback": () => finish(null),
      });
    });
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey]);

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!siteKey) return null;
    try {
      await ready.current;
    } catch {
      return null; // script blocked: the server decides (it refuses without a token)
    }
    const id = widget.current;
    if (!id || !window.turnstile) return null;
    return new Promise<string | null>((resolve) => {
      waiting.current = resolve;
      window.turnstile!.reset(id); // each token works once
      window.turnstile!.execute(id);
    });
  }, [siteKey]);

  return { ref, getToken };
}
