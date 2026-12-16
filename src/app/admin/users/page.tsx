import { WorkspaceNav } from "@/components/workspace-nav";
import { Badge } from "@/components/ui/badge";
import { ROLE_LABELS, VERIFICATION_LABELS, formatDate } from "@/lib/format";
import { getAdminOverview, listUsersForAdmin } from "@/server/repositories/admin";
import { requirePageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pengguna · Admin",
};

export default async function AdminUsersPage() {
  await requirePageActor(["ADMIN"], "/admin/users");
  const [users, overview] = await Promise.all([listUsersForAdmin(), getAdminOverview()]);

  const adminTabs = [
    { href: "/admin", label: "Ringkasan" },
    { href: "/admin/disputes", label: "Sengketa", count: overview.openDisputeCount },
    { href: "/admin/bookings", label: "Booking", count: overview.bookingTotal },
    { href: "/admin/listings", label: "Properti", count: overview.listingTotal },
    { href: "/admin/users", label: "Pengguna", count: overview.userTotal },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          Workspace Admin · CariKos
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Pengguna</h1>
        <p className="text-xs text-muted-foreground tabular-nums">
          {users.length} pengguna terdaftar di sistem CariKos.
        </p>
      </header>

      <WorkspaceNav tabs={adminTabs} activeHref="/admin/users" ariaLabel="Navigasi admin" />

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Nama</th>
              <th className="px-4 py-2.5 font-medium">Peran</th>
              <th className="px-4 py-2.5 font-medium">Email</th>
              <th className="px-4 py-2.5 font-medium">Profil</th>
              <th className="px-4 py-2.5 font-medium">Dibuat</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {users.map((user) => (
              <tr key={user.id} className="hover:bg-muted/25">
                <td className="px-4 py-3">
                  <p className="font-medium text-foreground">{user.displayName}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">{user.id}</p>
                </td>
                <td className="px-4 py-3">
                  <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">{user.email ?? "—"}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {user.role === "TENANT" ? (
                    <>
                      Lahir {formatDate(user.dateOfBirth)}
                      {user.schoolName ? ` · ${user.schoolName}` : ""}
                      {user.guardianName ? ` · wali: ${user.guardianName}` : " · dewasa"}
                    </>
                  ) : user.role === "OWNER" ? (
                    <>
                      {user.ownerVerificationStatus
                        ? (VERIFICATION_LABELS[
                            user.ownerVerificationStatus as keyof typeof VERIFICATION_LABELS
                          ] ?? user.ownerVerificationStatus)
                        : "—"}
                      {user.bankName ? ` · ${user.bankName}` : ""}
                    </>
                  ) : user.role === "GUARDIAN" ? (
                    "Menyetujui booking penyewa <18 tahun"
                  ) : (
                    "Administrator CariKos"
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                  {formatDate(user.createdAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
