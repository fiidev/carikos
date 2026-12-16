import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { firstParam } from "@/lib/action-utils";
import { ROLE_LABELS } from "@/lib/format";
import { getActiveActor } from "@/server/session";
import type { UserRole } from "@/server/db/schema";

export const dynamic = "force-dynamic";

const ROLE_HOME: Record<UserRole, { href: string; label: string }> = {
  TENANT: { href: "/my-bookings", label: "Booking Saya" },
  OWNER: { href: "/owner/dashboard", label: "Dashboard Pemilik" },
  GUARDIAN: { href: "/guardian", label: "Persetujuan Wali" },
  ADMIN: { href: "/admin", label: "Panel Admin" },
};

export default async function ForbiddenPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  const actor = await getActiveActor();
  const params = await searchParams;
  const queryRole = firstParam(params.role);
  const role = actor?.role ?? (queryRole && queryRole in ROLE_LABELS ? (queryRole as UserRole) : null);
  const home = role ? ROLE_HOME[role] : null;

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">403</p>
      <h1 className="text-2xl font-semibold tracking-tight">Akses ditolak</h1>
      <p className="text-sm text-muted-foreground">
        {actor
          ? `Akun aktif (${actor.displayName} — ${ROLE_LABELS[actor.role]}) tidak berhak membuka halaman ini.`
          : "Kamu belum masuk akun, atau halaman ini membutuhkan peran lain."}
      </p>
      <div className="flex flex-wrap gap-2">
        {home ? (
          <Link href={home.href} className={buttonVariants()}>
            {home.label}
          </Link>
        ) : null}
        <Link href="/demo" className={buttonVariants({ variant: "outline" })}>
          Ganti akun
        </Link>
        <Link href="/" className={buttonVariants({ variant: "ghost" })}>
          Beranda
        </Link>
      </div>
    </main>
  );
}
