import "server-only";
import { safeEqual } from "./signing";

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Without CRON_SECRET set, every call is refused. */
export function isCronRequest(req: Request) {
  const secret = process.env.CRON_SECRET;
  return !!secret && safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`);
}
