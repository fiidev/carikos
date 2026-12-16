import Link from "next/link";
import { Plus } from "lucide-react";
import { FlashMessage } from "@/components/flash-message";
import { BookingStatusBadge } from "@/components/status-badges";
import { WorkspaceNav } from "@/components/workspace-nav";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { firstParam } from "@/lib/action-utils";
import { SURVEY_STATUS_LABELS, cleanDisplayText, formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { listBookingsForOwner } from "@/server/repositories/bookings";
import { listListingsForOwner } from "@/server/repositories/listings";
import { requirePageActor } from "@/server/session";
import { cn } from "cn";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Booking Masuk",
};

export default async function OwnerBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const actor = await requirePageActor(["OWNER"], "/owner/bookings");
  const [bookings, listings, params] = await Promise.all([
    listBookingsForOwner(actor.id),
    listListingsForOwner(actor.id),
    searchParams,
  ]);

  const ownerTabs = [
    { href: "/owner/dashboard", label: "Ringkasan" },
    { href: "/owner/bookings", label: "Booking Masuk", count: bookings.length },
    { href: "/owner/listings", label: "Properti & Kamar", count: listings.length },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Workspace Pemilik · CariKos
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Booking Masuk</h1>
          <p className="text-xs text-muted-foreground">
            Semua pengajuan sewa untuk properti milik {actor.displayName}, diurutkan dari yang
            terbaru.
          </p>
        </div>
        <Link href="/owner/listings/new" className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}>
          <Plus className="size-4" aria-hidden="true" />
          <span>Tambah Kos</span>
        </Link>
      </header>

      <WorkspaceNav tabs={ownerTabs} activeHref="/owner/bookings" ariaLabel="Navigasi pemilik" />

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {bookings.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-12 text-center">
          <p className="text-sm font-semibold text-foreground">Belum ada booking masuk</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Pengajuan dari penyewa akan muncul otomatis saat properti milikmu memiliki kamar
            tersedia.
          </p>
          <Link
            href="/owner/listings"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-4")}
          >
            Periksa Properti &amp; Kamar
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Kos &amp; Kamar</th>
                <th className="px-4 py-2.5 font-medium">Penyewa</th>
                <th className="px-4 py-2.5 font-medium">Jadwal Sewa</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 text-right font-medium">Total</th>
                <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {bookings.map(({ booking, room, listing, tenantName, surveyStatus }) => (
                <tr key={booking.id} className="hover:bg-muted/25">
                  <td className="px-4 py-3">
                    <Link
                      href={`/owner/bookings/${booking.id}`}
                      className="font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {cleanDisplayText(listing.title)} — {room.roomName}
                    </Link>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      #{booking.id.slice(0, 8)} · {formatDateTime(booking.createdAt)}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-sm text-foreground">{tenantName}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground tabular-nums">
                    {formatDate(booking.startDate)}
                    <span className="block">{booking.durationMonths} bulan</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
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
                      href={`/owner/bookings/${booking.id}`}
                      className={buttonVariants({ size: "xs" })}
                    >
                      Buka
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
