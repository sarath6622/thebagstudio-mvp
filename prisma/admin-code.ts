/**
 * LOCAL ONLY: prints the current authenticator code for an admin, so you (or Playwright) can get into the
 * admin locally without a phone (D-060). `npm run admin:code` (default 9999999999) or `npm run admin:code -- 98765xxxxx`.
 * Refuses to run unless DATABASE_URL points at localhost.
 */
import { PrismaClient } from "@prisma/client";
import { decryptSecret } from "../src/lib/secret-box";
import { totpCode } from "../src/lib/totp";

const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  console.error("Refusing to run: DATABASE_URL is not a localhost database. This is for local development only.");
  process.exit(1);
}

const db = new PrismaClient();
const phone = `+91${(process.argv[2] ?? "9999999999").replace(/\D/g, "").slice(-10)}`;
(async () => {
  const u = await db.user.findUnique({ where: { phone }, select: { role: true, totpSecret: true, totpEnabledAt: true } });
  const secret = u?.totpSecret ? decryptSecret(u.totpSecret) : null;
  if (!u || !secret) {
    console.error(`${phone}: no authenticator set up yet (open /admin and follow the setup page first).`);
    process.exitCode = 1;
  } else {
    const left = 30 - (Math.floor(Date.now() / 1000) % 30);
    console.log(`${totpCode(secret)}  (${phone}, ${u.totpEnabledAt ? "active" : "setup pending"}, valid ~${left}s; next: ${totpCode(secret, Date.now() + 30_000)})`);
  }
  await db.$disconnect();
})();
