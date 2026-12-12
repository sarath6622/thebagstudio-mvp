/**
 * The shop runs on India time (D-070, plan P2.10). Servers (Vercel) run on UTC, and the developer's laptop on
 * IST, so a date formatted without a time zone looks right locally and is wrong live (an order placed at
 * 12:02 am shows as 6:32 pm the day before). Rules:
 * - every `toLocale*String` with date/time parts passes `timeZone: IST_TZ` (or "UTC" for date-only strings);
 *   `src/lib/timezone-guard.test.ts` fails the build otherwise;
 * - day boundaries ("today", date filters, daily caps) use the helpers below, never getDate()/setHours().
 * Pure: safe in server, client and edge code.
 */
export const IST_TZ = "Asia/Kolkata";
const IST_OFFSET = "+05:30"; // India has no daylight saving

/** Midnight IST at the start of a YYYY-MM-DD day. */
export const istDayStart = (ymd: string) => new Date(`${ymd}T00:00:00${IST_OFFSET}`);
/** The IST calendar day (YYYY-MM-DD) of an instant. */
export const istYmd = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
export const todayIST = () => istYmd(new Date());
export const istYear = (d = new Date()) => Number(istYmd(d).slice(0, 4));
