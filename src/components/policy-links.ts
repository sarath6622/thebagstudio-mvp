/** The policy pages (P5.1), in footer / nav order. Plain module: server and client components both import it. */
export const POLICY_LINKS = [
  { href: "/contact", label: "Contact us" },
  { href: "/shipping", label: "Shipping" },
  { href: "/returns", label: "Returns & refunds" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
] as const;
