/**
 * The visitor's IP address from request headers. On Vercel, `x-vercel-forwarded-for` / `x-real-ip` are set by
 * the platform (a client can't forge them); `x-forwarded-for` is the fallback for other hosts and local dev.
 */
export function clientIp(h: Headers): string | null {
  const raw = h.get("x-vercel-forwarded-for") || h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0];
  const ip = raw?.trim();
  return ip ? ip.slice(0, 64) : null;
}

/**
 * The network an address belongs to, for limits that a single attacker can't dodge by hopping between
 * neighbouring addresses: IPv4 /24 ("1.2.3.0/24"), IPv6 /64 (first four groups).
 */
export function ipNetwork(ip: string): string {
  const v4 = ip.replace(/^::ffff:/, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) return `${v4.split(".").slice(0, 3).join(".")}.0/24`;
  if (ip.includes(":")) {
    // Expand "::" so the first four groups are real groups.
    const [head, tail = ""] = ip.split("::");
    const h = head ? head.split(":") : [];
    const t = tail ? tail.split(":") : [];
    const groups = ip.includes("::") ? [...h, ...Array(8 - h.length - t.length).fill("0"), ...t] : ip.split(":");
    return `${groups.slice(0, 4).map((g) => g || "0").join(":")}::/64`;
  }
  return ip;
}
