import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { maskPhone } from "@/lib/phone";
import { ROLE_LABEL } from "@/lib/roles";
import { checkEnv, isLaunched } from "@/lib/env";
import { PageHeader, Pill, Table, TableCard } from "@/components/admin/table/ui";
import { AddAdminForm, AdminRowActions, NewBackupCodesButton } from "@/components/admin/Team";

export const metadata = { title: "Admins & security" };

const when = (d: Date | null | undefined) =>
  d ? d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "—";

/**
 * Admins & security (D-060). Everyone: their own two-step login and backup codes. Owner: who can open the
 * admin panel (add, change role, remove, reset a lost authenticator). Admins live in the database; the
 * ADMIN_PHONES env var only created the first owner.
 */
export default async function TeamPage() {
  const me = await requireAdmin(); // layouts don't re-run on client navigation: every admin page checks for itself
  const isOwner = me.role === "OWNER";
  const [admins, backupLeft] = await Promise.all([
    db.user.findMany({
      where: { role: { in: ["OWNER", "ADMIN"] } },
      orderBy: [{ role: "desc" }, { createdAt: "asc" }],
      select: {
        id: true, name: true, phone: true, role: true, totpEnabledAt: true,
        sessions: { where: { adminSeenAt: { not: null } }, orderBy: { adminSeenAt: "desc" }, take: 1, select: { adminSeenAt: true } },
      },
    }),
    db.backupCode.count({ where: { userId: me.id, usedAt: null } }),
  ]);

  return (
    <>
      <PageHeader title="Admins & security" description="Who can open the admin panel, and how they sign in." />

      <section className="rounded-2xl border border-line bg-white p-5 mb-6 max-w-3xl">
        <h2 className="font-semibold">Your sign-in</h2>
        <p className="text-sm text-muted mt-1">
          Two-step login is on{me.totpEnabledAt ? ` since ${when(me.totpEnabledAt)}` : ""}. The admin panel asks for your authenticator code at
          sign-in, after an hour without use, and at least every 12 hours. Refunds, deletes, exports and admin changes ask again if
          you haven&apos;t entered it in the last 5 minutes.
        </p>
        <p className="text-sm mt-3">
          Backup codes left: <b className={backupLeft <= 2 ? "text-red-700" : undefined}>{backupLeft}</b>
          {backupLeft <= 2 && " · make new ones so you can't get locked out"}
        </p>
        <div className="mt-3">
          <NewBackupCodesButton />
        </div>
      </section>

      <h2 className="font-semibold mb-2">Admins ({admins.length})</h2>
      <TableCard className="mb-6">
        <Table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Mobile</th>
              <th>Role</th>
              <th>Two-step login</th>
              <th>Last used the admin</th>
              {isOwner && <th className="text-right">Manage</th>}
            </tr>
          </thead>
          <tbody>
            {admins.map((a) => (
              <tr key={a.id}>
                <td className="font-medium">
                  {a.name ?? "—"} {a.id === me.id && <span className="text-xs text-muted font-normal">(you)</span>}
                </td>
                <td className="tabular-nums whitespace-nowrap">{isOwner ? a.phone.replace(/^\+91/, "+91 ") : maskPhone(a.phone)}</td>
                <td><Pill tone={a.role === "OWNER" ? "navy" : "neutral"}>{ROLE_LABEL[a.role]}</Pill></td>
                <td>{a.totpEnabledAt ? <Pill tone="good">On</Pill> : <Pill tone="warn">Not set up yet</Pill>}</td>
                <td className="text-sm text-muted whitespace-nowrap">{when(a.sessions[0]?.adminSeenAt)}</td>
                {isOwner && (
                  <td className="text-right">
                    {a.id === me.id ? <span className="text-xs text-muted">—</span> : <AdminRowActions userId={a.id} role={a.role} enrolled={!!a.totpEnabledAt} />}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      </TableCard>

      {isOwner && <LaunchChecklist />}

      {isOwner ? (
        <section className="rounded-2xl border border-line bg-white p-5 max-w-4xl">
          <h2 className="font-semibold">Add an admin</h2>
          <p className="text-sm text-muted mt-1 mb-4">
            They log in with this number as usual, then set up an authenticator app the first time they open the admin. Owners can also
            add and remove admins.
          </p>
          <AddAdminForm />
        </section>
      ) : (
        <p className="text-sm text-muted">Only an owner can add or remove admins.</p>
      )}
    </>
  );
}

/**
 * What still stands between this store and real customers (D-063): demo shortcuts and test settings.
 * Before launch these are expected (QA, the client demo). With LAUNCHED=true the server refuses to start
 * if any remain, so once launched this list is always empty.
 */
async function LaunchChecklist() {
  const { launch } = checkEnv();
  // Catalog data the launch needs (not settings, so not in checkEnv): GST details for the tax invoice (D-082).
  const untaxed = await db.product.count({ where: { active: true, OR: [{ hsnCode: null }, { gstRate: null }] } });
  if (untaxed) launch.push(`${untaxed} ${untaxed === 1 ? "product in the store has" : "products in the store have"} no HSN code or GST rate: their orders can't be shipped, because the tax invoice needs them (Products → edit → GST).`);
  const launched = isLaunched();
  return (
    <section className="rounded-2xl border border-line bg-white p-5 mb-6 max-w-3xl">
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">Ready for real customers?</h2>
        {launch.length === 0 ? <Pill tone="good">Yes</Pill> : <Pill tone="warn">{launch.length} to do</Pill>}
      </div>
      {launch.length === 0 ? (
        <p className="text-sm text-muted mt-1">{launched ? "Launch mode is on: the store refuses to start with any demo setting." : "No demo settings left. Set LAUNCHED=true to lock it."}</p>
      ) : (
        <>
          <p className="text-sm text-muted mt-1">
            Fine for testing and demos. Before taking real orders, fix these, then set LAUNCHED=true: from then on the store won&apos;t start if
            any of them come back.
          </p>
          <ul className="mt-3 space-y-1.5 text-sm list-disc pl-5">
            {launch.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
