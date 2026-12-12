import { log } from "@/lib/log";

/**
 * Browsers POST Content Security Policy violations here (D-065). Logged as one line each so the server log
 * shows what would be blocked before the policy is enforced. Public by nature (any page can send one), so
 * the body is capped and nothing is stored.
 */
export async function POST(req: Request) {
  const text = (await req.text()).slice(0, 8_000);
  try {
    const body = JSON.parse(text);
    // application/csp-report: { "csp-report": {...} }; Reporting API: [{ type, body: {...} }]
    const reports = Array.isArray(body) ? body.map((r) => r?.body) : [body?.["csp-report"]];
    for (const r of reports.slice(0, 10)) {
      if (!r) continue;
      const directive = r["effective-directive"] ?? r.effectiveDirective ?? r["violated-directive"];
      const blocked = r["blocked-uri"] ?? r.blockedURL;
      const page = r["document-uri"] ?? r.documentURL;
      log.warn("csp", "policy violation", { directive, blocked, page });
    }
  } catch {
    // not JSON: ignore
  }
  return new Response(null, { status: 204 });
}
