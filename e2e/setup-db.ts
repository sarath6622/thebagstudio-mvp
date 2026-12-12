/**
 * Prepares the E2E database after migrate + seed (scripts/test-e2e.mjs): an admin with two-step login
 * already set up (so the test can compute its codes), and no leftovers from earlier runs.
 * Refuses non-local databases unless CI=true.
 */
import { PrismaClient } from "@prisma/client";
import { encryptSecret } from "../src/lib/secret-box";
import { ADMIN_PHONE, ADMIN_TOTP_SECRET, CUSTOMER_PHONE, JOURNEY_PHONES, OTHER_CUSTOMER_PHONE } from "./constants";

const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url) && process.env.CI !== "true") {
  console.error("Refusing to run: not a local database.");
  process.exit(1);
}

const db = new PrismaClient();
(async () => {
  const testPhones = [CUSTOMER_PHONE, OTHER_CUSTOMER_PHONE, ...JOURNEY_PHONES].map((p) => `+91${p}`);
  await db.session.deleteMany({ where: { user: { phone: { in: testPhones } } } });
  await db.user.deleteMany({ where: { phone: { in: testPhones } } }); // seed already removed their orders
  await db.otpCode.deleteMany({});
  await db.rateLimit.deleteMany({});
  const phone = `+91${ADMIN_PHONE}`;
  const data = { name: "E2E Admin", role: "ADMIN", totpSecret: encryptSecret(ADMIN_TOTP_SECRET), totpEnabledAt: new Date(), totpLastStep: null, totpFailures: 0, totpLockedUntil: null };
  await db.user.upsert({ where: { phone }, create: { phone, ...data }, update: data });
  await db.session.deleteMany({ where: { user: { phone } } });
  console.log("E2E database ready.");
  await db.$disconnect();
})();
