import Link from "next/link";
import { resolveDisputeAction } from "@/app/actions/bookings";
import { FlashMessage } from "@/components/flash-message";
import { BookingStatusBadge } from "@/components/status-badges";
import { WorkspaceNav } from "@/components/workspace-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { firstParam, newIdempotencyKey } from "@/lib/action-utils";
import {
  DISPUTE_CATEGORY_LABELS,
  DISPUTE_STATUS_LABELS,
  cleanDisplayText,
  formatDateTime,
  formatRupiah,
} from "@/lib/format";
import { getAdminOverview } from "@/server/repositories/admin";
import { listDisputesForAdmin } from "@/server/repositories/bookings";
import { requirePageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Antrian Sengketa · Admin",
};

export default async function AdminDisputesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  await requirePageActor(["ADMIN"], "/admin/disputes");
  const [disputes, overview, params] = await Promise.all([
    listDisputesForAdmin(),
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
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Antrian Sengketa</h1>
        <p className="text-xs text-muted-foreground">
          Sengketa aktif menahan pelepasan dana otomatis. Putuskan REFUND (kembalikan ke penyewa)
          atau RELEASE (teruskan ke pemilik) secara atomik di ledger simulasi.
        </p>
      </header>

      <WorkspaceNav tabs={adminTabs} activeHref="/admin/disputes" ariaLabel="Navigasi admin" />

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {disputes.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-12 text-center">
          <p className="text-sm font-semibold text-foreground">Tidak ada sengketa saat ini</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Laporan sengketa akan muncul jika penyewa menyatakan tidak cocok setelah survei atau
            membuka komplain pada booking terkonfirmasi.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {disputes.map((item) => {
            const {
              dispute,
              booking,
              listingTitle,
              roomName,
              tenantName,
              openedByName,
              escrowBalance,
            } = item;
            const open = dispute.status === "OPEN" || dispute.status === "UNDER_REVIEW";

            return (
              <section key={dispute.id} className="space-y-4 rounded-xl border bg-card p-5 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={open ? "destructive" : "secondary"}>
                        {DISPUTE_STATUS_LABELS[dispute.status]}
                      </Badge>
                      <Badge variant="outline">{DISPUTE_CATEGORY_LABELS[dispute.category]}</Badge>
                      <BookingStatusBadge status={booking.status} />
                    </div>
                    <h2 className="text-base font-semibold text-foreground">
                      <Link href={`/booking/${booking.id}`} className="hover:text-primary hover:underline">
                        {cleanDisplayText(listingTitle)} — Kamar {roomName}
                      </Link>
                    </h2>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Penyewa: {tenantName} · Dilaporkan oleh {openedByName} ·{" "}
                      {formatDateTime(dispute.createdAt)} WIB
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted-foreground">Dana ditahan (simulasi)</p>
                    <p className="text-base font-semibold tabular-nums text-foreground">
                      {formatRupiah(escrowBalance)}
                    </p>
                  </div>
                </div>

                <p className="whitespace-pre-line rounded-lg bg-muted/40 px-3.5 py-2.5 text-sm text-foreground">
                  {dispute.description}
                </p>

                {open ? (
                  escrowBalance > 0 ? (
                    <form action={resolveDisputeAction} className="space-y-3 border-t pt-4">
                      <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                      <input type="hidden" name="disputeId" value={dispute.id} />
                      <input type="hidden" name="redirectTo" value="/admin/disputes" />
                      <div className="grid gap-3 md:grid-cols-[220px_1fr]">
                        <Label>
                          Keputusan admin
                          <Select name="decision" defaultValue="REFUND">
                            <option value="REFUND">REFUND ke penyewa</option>
                            <option value="RELEASE">RELEASE ke pemilik</option>
                          </Select>
                        </Label>
                        <Label>
                          Dasar keputusan (minimal 10 karakter)
                          <Textarea
                            name="resolutionNote"
                            required
                            minLength={10}
                            maxLength={1000}
                            rows={2}
                            placeholder="Tuliskan alasan keputusan agar jelas bagi penyewa dan pemilik."
                          />
                        </Label>
                      </div>
                      <Button type="submit" variant="destructive" size="sm">
                        Simpan Keputusan Sengketa
                      </Button>
                    </form>
                  ) : (
                    <p className="text-xs text-destructive">
                      Saldo dana ditahan kosong sehingga tidak dapat diproses lewat ledger.
                    </p>
                  )
                ) : (
                  <div className="text-xs text-muted-foreground">
                    <p className="tabular-nums">
                      Diputuskan {dispute.resolvedAt ? `${formatDateTime(dispute.resolvedAt)} WIB` : "—"}.
                    </p>
                    {dispute.resolutionNote ? (
                      <p className="mt-1 text-foreground">
                        <strong>Catatan:</strong> {dispute.resolutionNote}
                      </p>
                    ) : null}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
