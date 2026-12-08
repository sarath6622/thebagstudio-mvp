/** Normalise Indian mobile numbers to E.164 (+91XXXXXXXXXX). Returns null if invalid. */
export function normalizePhone(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  let local = digits;
  if (digits.length === 12 && digits.startsWith("91")) local = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) local = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(local)) return null;
  return `+91${local}`;
}

export function maskPhone(e164: string) {
  return e164.replace(/^(\+91)(\d{2})\d{5}(\d{3})$/, "$1 $2•••••$3");
}

export function isAdminPhone(e164: string) {
  return (process.env.ADMIN_PHONES ?? "")
    .split(",")
    .map((p) => normalizePhone(p.trim()))
    .includes(e164);
}
