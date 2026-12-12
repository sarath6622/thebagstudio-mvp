import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, History, Package, LayoutDashboard, LogOut, Sparkles, MonitorSmartphone, LifeBuoy, ShieldCheck, Download } from "lucide-react";
import { currentVersion } from "@/data/releases";
import { getSession, requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { isAdminRole } from "@/lib/roles";
import { logout, logoutEverywhere } from "@/actions/auth";
import { maskPhone } from "@/lib/phone";
import { NameEditor } from "@/components/NameEditor";
import { HISTORY_DAYS, historyCounts, historyOwner } from "@/lib/history";
import { clearSearchHistory, clearViewHistory } from "@/actions/history";
import { DeleteAccount } from "@/components/DeleteAccount";
import { policy } from "@/data/business";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const user = await requireUser("/account");
  const [session, devices, history] = await Promise.all([
    getSession(),
    db.session.findMany({
      where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastSeenAt: "desc" },
      take: 10,
      select: { id: true, lastSeenAt: true, userAgent: true },
    }),
    historyOwner().then(historyCounts),
  ]);
  return (
    <div className="mx-auto max-w-lg px-4 py-6 md:py-10 space-y-4">
      <div className="card p-5 flex items-center gap-4">
        <span className="grid place-items-center size-14 rounded-full bg-brand text-cream font-display text-2xl">
          {(user.name ?? "U")[0].toUpperCase()}
        </span>
        <div className="flex-1 min-w-0">
          <NameEditor name={user.name ?? ""} />
          <p className="text-sm text-muted">{maskPhone(user.phone)}</p>
        </div>
      </div>
      <nav className="card divide-y divide-line">
        <Row href="/orders" icon={<Package className="size-5" />} label="Your orders" />
        {isAdminRole(user.role) && <Row href="/admin" icon={<LayoutDashboard className="size-5" />} label="Admin panel" />}
        <Row href="/contact" icon={<LifeBuoy className="size-5" />} label="Help, returns & policies" />
        <Row href="/releases" icon={<Sparkles className="size-5" />} label={`What's new · v${currentVersion}`} />
      </nav>
      <section className="card p-5" aria-labelledby="devices">
        <h2 id="devices" className="font-semibold flex items-center gap-2"><MonitorSmartphone className="size-4 text-brand" /> Signed-in devices</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {devices.map((d) => (
            <li key={d.id} className="py-2.5 flex items-baseline justify-between gap-3">
              <span>
                {deviceName(d.userAgent)}
                {d.id === session?.id && <span className="ml-2 text-xs font-medium text-success">This device</span>}
              </span>
              <span className="text-xs text-muted whitespace-nowrap">{lastActive(d.lastSeenAt)}</span>
            </li>
          ))}
        </ul>
        <form action={logoutEverywhere} className="mt-2">
          <button className="text-sm font-medium text-red-700 underline underline-offset-2">Log out of all devices</button>
        </form>
        <p className="text-xs text-muted mt-1">Use this if you lost a phone or signed in on someone else&apos;s device.</p>
      </section>
      <section className="card p-5" aria-labelledby="history">
        <h2 id="history" className="font-semibold flex items-center gap-2"><History className="size-4 text-brand" /> Search &amp; browsing history</h2>
        <p className="text-sm text-muted mt-1">
          Your recent searches and the products you open are used to show &ldquo;Recently viewed&rdquo; and to put things you like first in
          search results. Only you see them, and they&apos;re deleted after {HISTORY_DAYS} days.
        </p>
        <ul className="mt-3 divide-y divide-line text-sm">
          <HistoryRow label="Recent searches" count={history.searches} action={clearSearchHistory} />
          <HistoryRow label="Products you viewed" count={history.viewed} action={clearViewHistory} />
        </ul>
      </section>
      <section className="card p-5 space-y-3" aria-labelledby="your-data">
        <h2 id="your-data" className="font-semibold flex items-center gap-2"><ShieldCheck className="size-4 text-brand" /> Your data</h2>
        <p className="text-sm text-muted">
          See everything we hold about you, or delete your account. The <Link href="/privacy" className="underline underline-offset-2">privacy notice</Link> explains what we keep and why.
        </p>
        {/* A plain link: the file downloads; no client code needed. */}
        <a href="/account/data" download className="btn-outline h-11 w-full">
          <Download className="size-4" /> Download my data
        </a>
        {user.role === "CUSTOMER" && <DeleteAccount orderYears={policy.retention.orderYears} />}
      </section>
      <form action={logout}>
        <button className="btn-outline w-full h-12 text-red-700">
          <LogOut className="size-4" /> Log out
        </button>
      </form>
    </div>
  );
}

/** "Chrome on Android" from a user-agent string; good enough to recognise your own devices. */
function deviceName(ua: string | null) {
  if (!ua) return "Unknown device";
  const os = /iPhone|iPad/.test(ua) ? (ua.includes("iPad") ? "iPad" : "iPhone") : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "device";
  const browser = /Edg\//.test(ua) ? "Edge" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return `${browser} on ${os}`;
}

function lastActive(d: Date) {
  const mins = Math.round((Date.now() - d.getTime()) / 60_000);
  if (mins < 60) return "Active now";
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
}

function Row({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 px-5 py-4 hover:bg-sand/40">
      <span className="text-brand">{icon}</span>
      <span className="flex-1 font-medium">{label}</span>
      <ChevronRight className="size-4 text-muted" />
    </Link>
  );
}

function HistoryRow({ label, count, action }: { label: string; count: number; action: () => Promise<void> }) {
  return (
    <li className="py-2.5 flex items-center justify-between gap-3">
      <span>
        {label} <span className="text-muted">· {count}</span>
      </span>
      {count > 0 && (
        <form action={action}>
          <button className="font-medium text-red-700 underline underline-offset-2">Clear</button>
        </form>
      )}
    </li>
  );
}
