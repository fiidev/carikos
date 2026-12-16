import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { markNotificationsReadAction } from "@/app/actions/admin";
import { FlashMessage } from "@/components/flash-message";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { firstParam } from "@/lib/action-utils";
import { ROLE_LABELS, VERIFICATION_LABELS, formatDate, formatDateTime } from "@/lib/format";
import { listNotificationsForUser } from "@/server/repositories/bookings";
import { requirePageActor } from "@/server/session";
import { cn } from "cn";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Profil & Notifikasi",
};

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const actor = await requirePageActor(["TENANT", "OWNER", "ADMIN", "GUARDIAN"], "/profile");
  const [notifications, params] = await Promise.all([
    listNotificationsForUser(actor.id, 50),
    searchParams,
  ]);
  const unreadCount = notifications.filter((item) => item.readAt === null).length;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Profil &amp; Notifikasi
            </h1>
            <Badge variant="secondary">{ROLE_LABELS[actor.role]}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            Semua notifikasi transaksi dan perubahan status di CariKos dicatat langsung di dalam
            aplikasi (tanpa email/WhatsApp nyata).
          </p>
        </div>
        <Link href="/demo" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Ganti Akun
        </Link>
      </header>

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.5fr] lg:items-start">
        {/* Identity Panel */}
        <aside className="rounded-xl border bg-card p-5 text-sm">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Akun Aktif
          </h2>
          <p className="mt-2 text-lg font-semibold text-foreground">{actor.displayName}</p>
          <p className="text-xs text-muted-foreground">{actor.email ?? "—"}</p>

          <dl className="mt-4 space-y-2 border-t pt-4 text-xs">
            <div>
              <dt className="text-muted-foreground">Peran</dt>
              <dd className="font-medium text-foreground">{ROLE_LABELS[actor.role]}</dd>
            </div>
            {actor.tenant ? (
              <>
                <div>
                  <dt className="text-muted-foreground">Tanggal lahir</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {formatDate(actor.tenant.dateOfBirth)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Sekolah / Kampus</dt>
                  <dd className="font-medium text-foreground">{actor.tenant.schoolName ?? "—"}</dd>
                </div>
              </>
            ) : null}
            {actor.owner ? (
              <>
                <div>
                  <dt className="text-muted-foreground">Status verifikasi</dt>
                  <dd className="font-medium text-foreground">
                    {VERIFICATION_LABELS[actor.owner.verificationStatus]}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Rekening</dt>
                  <dd className="font-medium text-foreground">
                    {actor.owner.bankAccountName}
                    {actor.owner.bankName ? ` (${actor.owner.bankName})` : ""}
                  </dd>
                </div>
              </>
            ) : null}
          </dl>
        </aside>

        {/* Notifications List */}
        <section className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
            <div className="flex items-center gap-2">
              <Bell className="size-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">
                Notifikasi ({notifications.length})
              </h2>
              {unreadCount > 0 ? (
                <Badge variant="default" className="tabular-nums">
                  {unreadCount} baru
                </Badge>
              ) : null}
            </div>
            {unreadCount > 0 ? (
              <form action={markNotificationsReadAction}>
                <input type="hidden" name="redirectTo" value="/profile" />
                <Button type="submit" variant="ghost" size="xs" className="gap-1.5">
                  <CheckCheck className="size-3.5" aria-hidden="true" />
                  <span>Tandai dibaca semua</span>
                </Button>
              </form>
            ) : null}
          </div>

          {notifications.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              Belum ada notifikasi. Aktivitas booking, survei, dan pembayaran simulasi akan muncul
              di sini.
            </p>
          ) : (
            <ul className="divide-y">
              {notifications.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "space-y-1 px-5 py-4 text-sm",
                    item.readAt === null && "bg-secondary/40",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-foreground">{item.title}</p>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {formatDateTime(item.createdAt)} WIB
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground">{item.body}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
