import Link from "next/link";
import { FlashMessage } from "@/components/flash-message";
import { BookingStatusBadge } from "@/components/status-badges";
import { WorkspaceNav } from "@/components/workspace-nav";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { firstParam } from "@/lib/action-utils";
import { SURVEY_STATUS_LABELS, cleanDisplayText, formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { getAdminOverview } from "@/server/repositories/admin";
import { listAllBookingsForAdmin } from "@/server/repositories/bookings";
import { requirePageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Semua Booking · Admin",
};

export default async function AdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  await requirePageActor(["ADMIN"], "/admin/bookings");
  const [bookings, overview, params] = await Promise.all([
    listAllBookingsForAdmin(),
    getAdminOverview(),
    searchParams,
  ]);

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
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Semua Booking</h1>
        <p className="text-xs text-muted-foreground tabular-nums">
          {bookings.length} booking tercatat di PostgreSQL. Mode pemantauan baca-saja; keputusan
          sengketa dilakukan di tab Sengketa.
        </p>
      </header>

      <WorkspaceNav tabs={adminTabs} activeHref="/admin/bookings" ariaLabel="Navigasi admin" />

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {bookings.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          Belum ada booking yang tercatat.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Kos &amp; Kamar</th>
                <th className="px-4 py-2.5 font-medium">Pihak Terkait</th>
                <th className="px-4 py-2.5 font-medium">Jadwal</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Total</th>
                <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {bookings.map(({ booking, room, listing, tenantName, ownerName, surveyStatus }) => (
                <tr key={booking.id} className="hover:bg-muted/25">
                  <td className="px-4 py-3">
                    <Link
                      href={`/booking/${booking.id}`}
                      className="font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {cleanDisplayText(listing.title)} — {room.roomName}
                    </Link>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      #{booking.id.slice(0, 8)} · {formatDateTime(booking.createdAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-foreground">{tenantName}</p>
                    <p className="text-muted-foreground">Pemilik: {ownerName ?? "—"}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                    {formatDate(booking.startDate)} · {booking.durationMonths} bln
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <BookingStatusBadge status={booking.status} />
                      {surveyStatus ? (
                        <Badge variant="outline" className="text-[11px]">
                          Survei: {SURVEY_STATUS_LABELS[surveyStatus]}
                        </Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-foreground">
                    {formatRupiah(booking.totalAmount)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      href={`/booking/${booking.id}`}
                      className={buttonVariants({ variant: "outline", size: "xs" })}
                    >
                      Detail
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
