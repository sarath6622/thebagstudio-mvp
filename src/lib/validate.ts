import { z } from "zod";

/**
 * Input checks for Server Actions (D-064, plan P2.6). Any exported action can be called directly with any
 * arguments, not only through our forms, so TypeScript types mean nothing at runtime. Each action checks its
 * own arguments with these (after its auth check). Bad input from our own UI can't happen, so a failure
 * throws instead of returning a friendly message.
 */

export class InvalidInput extends Error {
  constructor(what: string) {
    super(`Invalid input: ${what}`);
    this.name = "InvalidInput";
  }
}

/** A database id (cuid) or similar key. */
export const zId = z.string().min(1).max(64);
/** A selection of rows for a bulk action. */
export const zIds = z.array(zId).min(1).max(200);
/** A short free-text note typed by an admin. */
export const zNote = z.string().max(500);

export function parseArgs<T>(schema: z.ZodType<T>, value: unknown, what = "arguments"): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new InvalidInput(`${what} (${r.error.issues[0]?.path.join(".") || "value"}: ${r.error.issues[0]?.message})`);
  return r.data;
}
