import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { FlashMessage } from "@/components/flash-message";
import { BookingStatusBadge, SourceBadge, VerificationBadge } from "@/components/status-badges";
import { WorkspaceNav } from "@/components/workspace-nav";
import { buttonVariants } from "@/components/ui/button";
import { firstParam } from "@/lib/action-utils";
import { VERIFICATION_LABELS, cleanDisplayText, formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { listBookingsForOwner } from "@/server/repositories/bookings";
import { listListingsForOwner } from "@/server/repositories/listings";
import { requirePageActor } from "@/server/session";
import { cn } from "cn";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Dashboard Pemilik",
};

export default async function OwnerDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const actor = await requirePageActor(["OWNER"], "/owner/dashboard");
  const [bookings, listings, params] = await Promise.all([
    listBookingsForOwner(actor.id),
    listListingsForOwner(actor.id),
    searchParams,
  ]);

  const pendingOwner = bookings.filter((item) => item.booking.status === "PENDING_OWNER");
  const pendingPayment = bookings.filter((item) => item.booking.status === "PENDING_PAYMENT");
  const needsSurveyResponse = bookings.filter(
    (item) => item.surveyStatus === "REQUESTED" && item.booking.status === "CONFIRMED",
  );
  const disputed = bookings.filter((item) => item.booking.status === "DISPUTED");
  const activeListings = listings.filter((item) => item.isActive);
  const actionable = [...pendingOwner, ...needsSurveyResponse];

  const ownerTabs = [
    { href: "/owner/dashboard", label: "Ringkasan" },
    { href: "/owner/bookings", label: "Booking Masuk", count: bookings.length },
    { href: "/owner/listings", label: "Properti & Kamar", count: listings.length },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header + Primary Owner CTA */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Workspace Pemilik · CariKos
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Halo, {actor.displayName}
          </h1>
          <p className="text-xs text-muted-foreground">
            {actor.owner ? VERIFICATION_LABELS[actor.owner.verificationStatus] : "—"} · Rekening:{" "}
            {actor.owner?.bankAccountName ?? "—"}
            {actor.owner?.bankName ? ` (${actor.owner.bankName})` : ""}
          </p>
        </div>

        <Link href="/owner/listings/new" className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}>
          <Plus className="size-4" aria-hidden="true" />
          <span>Tambah Kos</span>
        </Link>
      </header>

      <WorkspaceNav tabs={ownerTabs} activeHref="/owner/dashboard" ariaLabel="Navigasi pemilik" />

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {/* Linear-style compact operational summary strip (NO bloated hollow stat cards) */}
      <section
        aria-label="Ringkasan operasional"
        className="grid grid-cols-2 divide-y rounded-xl border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0"
      >
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Perlu jawabanmu</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {actionable.length}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {pendingOwner.length} booking · {needsSurveyResponse.length} survei
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Menunggu pembayaran</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {pendingPayment.length}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Kamar dikunci sementara</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Properti aktif</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {activeListings.length}
            <span className="text-sm font-normal text-muted-foreground">/{listings.length}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Tampil di pencarian Malang</p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Sengketa aktif</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {disputed.length}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">Ditangani admin</p>
        </div>
      </section>

      {/* Primary Task Inbox: Actionable Requests */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">Perlu tindakan sekarang</h2>
            <p className="text-xs text-muted-foreground">
              Tanggapi permintaan booking dan usulan jadwal survei sebelum batas waktu SLA 24 jam.
            </p>
          </div>
          <Link
            href="/owner/bookings"
            className="text-xs font-medium text-primary hover:underline underline-offset-4"
          >
            Lihat semua booking ({bookings.length})
          </Link>
        </div>

        {actionable.length === 0 ? (
          <div className="rounded-xl border bg-card px-5 py-7 text-center">
            <p className="text-sm font-medium text-foreground">Semua permintaan sudah ditangani</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Permintaan booking atau jadwal survei baru dari penyewa akan muncul di sini.
            </p>
          </div>
        ) : (
          <div className="divide-y overflow-hidden rounded-xl border bg-card">
            {actionable.map(({ booking, room, listing, tenantName, surveyStatus }) => (
              <div
                key={booking.id}
                className="flex flex-col gap-3 p-4 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <BookingStatusBadge status={booking.status} />
                    {surveyStatus === "REQUESTED" ? (
                      <span className="rounded bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        Usulan jadwal survei
                      </span>
                    ) : null}
                    <span className="font-mono text-[11px] text-muted-foreground">
                      #{booking.id.slice(0, 8)}
                    </span>
                  </div>

                  <p className="font-semibold text-foreground">
                    {cleanDisplayText(listing.title)} — Kamar {room.roomName}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Penyewa: <strong className="font-medium text-foreground">{tenantName}</strong> ·
                    Mulai {formatDate(booking.startDate)} ({booking.durationMonths} bln) ·{" "}
                    <strong className="font-medium text-foreground">
                      {formatRupiah(booking.totalAmount)}
                    </strong>
                    {booking.ownerResponseDueAt && booking.status === "PENDING_OWNER"
                      ? ` · SLA s/d ${formatDateTime(booking.ownerResponseDueAt)} WIB`
                      : ""}
                  </p>
                </div>

                <Link
                  href={`/owner/bookings/${booking.id}`}
                  className={cn(buttonVariants({ size: "sm" }), "shrink-0 gap-1.5")}
                >
                  <span>Tinjau &amp; Jawab</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Owner Properties Operational Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">Properti milikmu</h2>
            <p className="text-xs text-muted-foreground">
              Properti yang kamu tambahkan dapat diedit langsung beserta kamarnya.
            </p>
          </div>
          <Link
            href="/owner/listings"
            className="text-xs font-medium text-primary hover:underline underline-offset-4"
          >
            Kelola semua properti
          </Link>
        </div>

        {listings.length === 0 ? (
          <div className="rounded-xl border bg-card px-5 py-8 text-center">
            <p className="text-sm font-medium text-foreground">Belum ada properti terdaftar</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Tambahkan kos pertamamu beserta kamar tersedia agar muncul di pencarian CariKos.
            </p>
            <Link href="/owner/listings/new" className={cn(buttonVariants({ size: "sm" }), "mt-4")}>
              Tambah Kos Pertama
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Properti</th>
                  <th className="px-4 py-2.5 font-medium">Area</th>
                  <th className="px-4 py-2.5 font-medium">Sumber &amp; Status</th>
                  <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {listings.slice(0, 8).map((listing) => (
                  <tr key={listing.id} className="hover:bg-muted/25">
                    <td className="px-4 py-3 font-medium text-foreground">
                      <Link href={`/owner/listings/${listing.id}`} className="hover:text-primary hover:underline">
                        {cleanDisplayText(listing.title)}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {listing.areaName}, {listing.city}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <SourceBadge source={listing.source} />
                        <VerificationBadge status={listing.verificationStatus} />
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/owner/listings/${listing.id}`}
                          className={buttonVariants({ variant: "outline", size: "xs" })}
                        >
                          {listing.source === "OWNER_CREATED" ? "Edit" : "Detail"}
                        </Link>
                        {listing.isActive ? (
                          <Link
                            href={`/kos/${listing.slug}`}
                            className={buttonVariants({ variant: "ghost", size: "xs" })}
                          >
                            Publik
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
