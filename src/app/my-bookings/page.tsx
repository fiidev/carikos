import Link from "next/link";
import { ArrowRight, Calendar, MapPin } from "lucide-react";
import { FlashMessage } from "@/components/flash-message";
import { BookingStatusBadge } from "@/components/status-badges";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { firstParam } from "@/lib/action-utils";
import { SURVEY_STATUS_LABELS, cleanDisplayText, formatDate, formatRupiah } from "@/lib/format";
import { listBookingsForTenant } from "@/server/repositories/bookings";
import { requirePageActor } from "@/server/session";
import { cn } from "cn";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Booking Saya",
};

export default async function MyBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const actor = await requirePageActor(["TENANT"], "/my-bookings");
  const [bookings, params] = await Promise.all([listBookingsForTenant(actor.id), searchParams]);

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Booking Saya</h1>
          <p className="text-sm text-muted-foreground">
            Pengajuan sewa, survei, dan status check-in milik{" "}
            <strong className="font-medium text-foreground">{actor.displayName}</strong>.
          </p>
        </div>
        <Link href="/search" className={buttonVariants({ variant: "outline", size: "sm" })}>
          Cari Kos Lain
        </Link>
      </header>

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {bookings.length === 0 ? (
        <div className="rounded-2xl border bg-card px-6 py-12 text-center">
          <h2 className="text-base font-semibold text-foreground">Belum ada pengajuan sewa</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
            Temukan kos di Malang yang sesuai kriteriamu, lalu ajukan sewa langsung dari halaman
            detail properti.
          </p>
          <div className="mt-5">
            <Link href="/search" className={buttonVariants()}>
              Mulai Cari Kos
            </Link>
          </div>
        </div>
      ) : (
        <div className="divide-y overflow-hidden rounded-xl border bg-card">
          {bookings.map(({ booking, room, listing, ownerName, surveyStatus }) => (
            <div
              key={booking.id}
              className="flex flex-col gap-4 p-5 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <BookingStatusBadge status={booking.status} />
                  {surveyStatus ? (
                    <Badge variant="outline">Survei: {SURVEY_STATUS_LABELS[surveyStatus]}</Badge>
                  ) : null}
                  <span className="font-mono text-[11px] text-muted-foreground">
                    #{booking.id.slice(0, 8)}
                  </span>
                </div>

                <h2 className="text-base font-semibold text-foreground">
                  <Link href={`/booking/${booking.id}`} className="hover:text-primary hover:underline">
                    {cleanDisplayText(listing.title)} — Kamar {room.roomName}
                  </Link>
                </h2>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5" aria-hidden="true" />
                    {listing.areaName}, {listing.city}
                  </span>
                  <span>· Pemilik: {ownerName ?? "—"}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Calendar className="size-3.5" aria-hidden="true" />
                    Mulai {formatDate(booking.startDate)} ({booking.durationMonths} bln)
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
                <p className="text-base font-semibold tabular-nums text-foreground">
                  {formatRupiah(booking.totalAmount)}
                </p>
                <Link
                  href={`/booking/${booking.id}`}
                  className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}
                >
                  <span>Kelola Booking</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
