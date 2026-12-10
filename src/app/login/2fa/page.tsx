import type { Metadata } from "next";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { adminGate, getUser } from "@/lib/auth";
import { enrolmentSecret } from "@/lib/admin-2fa";
import { groupSecret, otpauthUri } from "@/lib/totp";
import { logout } from "@/actions/auth";
import { EnrolForm, VerifyForm } from "@/components/admin/TwoStep";

export const metadata: Metadata = { title: "Admin sign-in", robots: { index: false } };

/** Step two of admin sign-in (D-060): set up the authenticator once, then enter its code each admin session. */
export default async function TwoStepPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next: rawNext } = await searchParams;
  const next = rawNext && rawNext.startsWith("/admin") && !rawNext.startsWith("//") ? rawNext : "/admin";
  const gate = await adminGate();
  if (gate === "login") redirect(`/login?next=${encodeURIComponent(next)}`);
  if (gate === "forbidden") redirect("/");
  if (gate === "ok") redirect(next);
  const user = (await getUser())!;

  let body: React.ReactNode;
  if (gate === "enrol") {
    const secret = await enrolmentSecret(user.id);
    const qrSvg = await QRCode.toString(otpauthUri(secret, user.phone), { type: "svg", margin: 0, errorCorrectionLevel: "M" });
    body = <EnrolForm qrSvg={qrSvg} secret={groupSecret(secret)} next={next} />;
  } else {
    body = <VerifyForm next={next} />;
  }
  return (
    <div className="mx-auto max-w-md px-4 py-8 md:py-16">
      <div className="card p-6 md:p-8">{body}</div>
      <form action={logout} className="text-center mt-4">
        <button className="text-sm text-muted underline underline-offset-2">Not you? Log out</button>
      </form>
    </div>
  );
}
