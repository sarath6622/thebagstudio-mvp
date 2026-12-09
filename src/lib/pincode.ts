import "server-only";
import { STATES, type PincodeInfo } from "./india";

/** India Post's names that differ from ours (old names, merged union territories). */
const ALIASES: Record<string, string> = {
  pondicherry: "Puducherry",
  orissa: "Odisha",
  chattisgarh: "Chhattisgarh",
  uttaranchal: "Uttarakhand",
  "daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
  "dadra and nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
  "andaman and nicobar": "Andaman and Nicobar Islands",
};

const norm = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/\s+/g, " ").trim();

function matchState(raw: string): string | undefined {
  const n = norm(raw);
  return ALIASES[n] ?? STATES.find((s) => norm(s) === n) ?? STATES.find((s) => norm(s).startsWith(n));
}

/**
 * City + state for an Indian PIN code, from India Post's public directory
 * (api.postalpincode.in, free, no key). Returns null if unknown or the service is down:
 * checkout never depends on it, it only saves typing. Results are cached for 30 days.
 */
export async function lookupPincode(pin: string): Promise<PincodeInfo | null> {
  if (!/^[1-9]\d{5}$/.test(pin)) return null;
  try {
    const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`, {
      next: { revalidate: 60 * 60 * 24 * 30 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const [data] = (await res.json()) as { Status: string; PostOffice: { District: string; State: string }[] | null }[];
    const office = data?.Status === "Success" ? data.PostOffice?.[0] : undefined;
    const state = office && matchState(office.State);
    return office && state ? { city: office.District, state } : null;
  } catch {
    return null;
  }
}
