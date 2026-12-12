/** Shared by the E2E setup script, the server settings and the specs. Test-only values. */
export const E2E_PORT = 3200;
export const ADMIN_PHONE = "9000000001"; // an ADMIN created by e2e/setup-db.ts (not the owner)
export const ADMIN_DEMO_PIN = "246810"; // admin login on production builds, where staff codes aren't shown
export const ADMIN_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"; // base32; the test computes codes from it
export const CUSTOMER_PHONE = "8547123690";
export const OTHER_CUSTOMER_PHONE = "8547123691";
export const DELETING_CUSTOMER_PHONE = "8547123692"; // privacy.spec.ts deletes this account
export const JOURNEY_PHONES = ["8547100001", "8547100002", "8547100003"]; // journey customers, one per screen size (e2e/journeys)
