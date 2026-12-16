import Link from "next/link";
import { Clock } from "lucide-react";
import { advanceClockAction, runJobsAction } from "@/app/actions/admin";
import { FlashMessage } from "@/components/flash-message";
import { WorkspaceNav } from "@/components/workspace-nav";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { DEMO_CLOCK_MAX_ADVANCE_MINUTES } from "@/domain/config";
import { firstParam, newIdempotencyKey } from "@/lib/action-utils";
import {
  BOOKING_STATUS_LABELS,
  DISPUTE_STATUS_LABELS,
  ROLE_LABELS,
  formatDateTime,
  formatRupiah,
} from "@/lib/format";
import { demoClock } from "@/server/clock";
import { getAdminOverview } from "@/server/repositories/admin";
import { requirePageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Panel Admin",
};

const CLOCK_PRESETS = [
  { minutes: 30, label: "+30 menit" },
  { minutes: 60, label: "+1 jam" },
  { minutes: 24 * 60, label: "+24 jam" },
  { minutes: 48 * 60, label: "+48 jam" },
  { minutes: 7 * 24 * 60, label: "+7 hari" },
];

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  await requirePageActor(["ADMIN"], "/admin");
  const [overview, now, params] = await Promise.all([
    getAdminOverview(),
    demoClock.now(),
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
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Panel Admin</h1>
        <p className="text-xs text-muted-foreground">
          Moderasi properti, sengketa, booking, dan kendali waktu sistem CariKos.
        </p>
      </header>

      <WorkspaceNav tabs={adminTabs} activeHref="/admin" ariaLabel="Navigasi admin" />

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {/* Compact operational metrics strip */}
      <section className="grid grid-cols-2 divide-y rounded-xl border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Sengketa terbuka</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {overview.openDisputeCount}
            <span className="text-sm font-normal text-muted-foreground">
              /{overview.disputeTotal}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            <Link href="/admin/disputes" className="text-primary hover:underline">
              Buka antrian sengketa →
            </Link>
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Total booking</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {overview.bookingTotal}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground truncate">
            {Object.entries(overview.bookingStatusCounts).length === 0
              ? "Belum ada booking"
              : Object.entries(overview.bookingStatusCounts)
                  .slice(0, 2)
                  .map(
                    ([status, count]) =>
                      `${BOOKING_STATUS_LABELS[status as keyof typeof BOOKING_STATUS_LABELS] ?? status}: ${count}`,
                  )
                  .join(" · ")}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Properti aktif</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {overview.activeListingCount}
            <span className="text-sm font-normal text-muted-foreground">
              /{overview.listingTotal}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
            Seed {overview.fictionalListingCount} · Impor {overview.importedListingCount} · Pemilik{" "}
            {overview.ownerListingCount}
          </p>
        </div>
        <div className="p-4">
          <p className="text-xs text-muted-foreground">Pengguna</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">
            {overview.userTotal}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground truncate">
            {Object.entries(overview.userCounts)
              .map(([role, count]) => `${ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role}: ${count}`)
              .join(" · ")}
          </p>
        </div>
      </section>

      {/* Two-Column Stripe/Linear Operations Grid */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Simulated Aggregate Ledger */}
        <div className="rounded-xl border bg-card p-6">
          <h2 className="text-base font-semibold text-foreground">
            Ringkasan ledger dana (simulasi)
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Agregat pencatatan ledger simulasi — tidak ada perpindahan dana atau payout nyata.
          </p>

          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4 border-b pb-3">
              <dt className="text-muted-foreground">Dana sedang ditahan (HOLD bersih)</dt>
              <dd className="text-lg font-semibold tabular-nums text-primary">
                {formatRupiah(overview.heldTotal)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Total dilepas ke pemilik (RELEASE)</dt>
              <dd className="font-medium tabular-nums text-foreground">
                {formatRupiah(overview.releasedTotal)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted-foreground">Total dikembalikan ke penyewa (REFUND)</dt>
              <dd className="font-medium tabular-nums text-foreground">
                {formatRupiah(overview.refundedTotal)}
              </dd>
            </div>
          </dl>

          {Object.entries(overview.disputeStatusCounts).length > 0 ? (
            <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">
              Status sengketa:{" "}
              {Object.entries(overview.disputeStatusCounts)
                .map(
                  ([status, count]) =>
                    `${DISPUTE_STATUS_LABELS[status as keyof typeof DISPUTE_STATUS_LABELS] ?? status} (${count})`,
                )
                .join(" · ")}
            </p>
          ) : null}
        </div>

        {/* Demo Clock Controls */}
        <div className="min-w-0 rounded-xl border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">Kendali waktu sistem</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium tabular-nums text-secondary-foreground">
              <Clock className="size-3.5 text-primary" aria-hidden="true" />
              {formatDateTime(now)} WIB
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Majukan jam simulasi untuk menguji batas SLA pemilik, batas pembayaran, jadwal survei,
            dan pelepasan dana otomatis pasca check-in.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {CLOCK_PRESETS.map((preset) => (
              <form action={advanceClockAction} key={preset.minutes}>
                <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                <input type="hidden" name="minutes" value={preset.minutes} />
                <input type="hidden" name="redirectTo" value="/admin" />
                <Button type="submit" variant="outline" size="sm">
                  {preset.label}
                </Button>
              </form>
            ))}
          </div>

          <form
            action={advanceClockAction}
            className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-end"
          >
            <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
            <input type="hidden" name="redirectTo" value="/admin" />
            <Label className="flex-1">
              Majukan durasi kustom (1–{DEMO_CLOCK_MAX_ADVANCE_MINUTES} menit)
              <Input
                name="minutes"
                type="number"
                min={1}
                max={DEMO_CLOCK_MAX_ADVANCE_MINUTES}
                placeholder="Contoh: 120"
                required
              />
              <FieldHint>Aman terhadap double-submit berkat idempotency key.</FieldHint>
            </Label>
            <Button type="submit" size="sm">
              Majukan &amp; Jalankan
            </Button>
          </form>

          <form action={runJobsAction} className="mt-3">
            <input type="hidden" name="redirectTo" value="/admin" />
            <Button type="submit" variant="ghost" size="xs" className="text-muted-foreground">
              Jalankan job jatuh tempo sekarang
            </Button>
          </form>
        </div>
      </section>
    </main>
  );
}
