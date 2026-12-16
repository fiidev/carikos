import { decideGuardianConsentAction } from "@/app/actions/bookings";
import { FlashMessage } from "@/components/flash-message";
import { BookingStatusBadge } from "@/components/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { GUARDIAN_CONSENT_HOURS } from "@/domain/config";
import { addMinutes } from "@/domain/time";
import { firstParam, newIdempotencyKey } from "@/lib/action-utils";
import { BOOKING_STATUS_LABELS, cleanDisplayText, formatDateTime } from "@/lib/format";
import { listConsentsForGuardian } from "@/server/repositories/bookings";
import { requirePageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Persetujuan Wali",
};

const CONSENT_LABELS: Record<string, string> = {
  PENDING: "Menunggu keputusan",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
  EXPIRED: "Kedaluwarsa",
};

export default async function GuardianPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const actor = await requirePageActor(["GUARDIAN"], "/guardian");
  const [consents, params] = await Promise.all([listConsentsForGuardian(actor.id), searchParams]);

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <header className="space-y-1 border-b pb-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          Persetujuan Wali · CariKos
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Halo, {actor.displayName}
        </h1>
        <p className="text-sm text-muted-foreground">
          Permintaan sewa dari pelajar di bawah 18 tahun yang terhubung ke akunmu memerlukan
          persetujuanmu sebelum diteruskan ke pemilik kos.
        </p>
      </header>

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {consents.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-12 text-center">
          <p className="text-sm font-semibold text-foreground">Belum ada permintaan persetujuan</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Saat pelajar di bawah 18 tahun mengajukan sewa kos, permintaannya akan muncul di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {consents.map(({ consent, booking, listingTitle, roomName, tenantName }) => {
            const expiresAt = addMinutes(consent.createdAt, GUARDIAN_CONSENT_HOURS * 60);
            const pending = consent.status === "PENDING" && booking.status === "PENDING_GUARDIAN";
            return (
              <section key={consent.id} className="space-y-3 rounded-xl border bg-card p-5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={consent.status === "PENDING" ? "outline" : "secondary"}>
                    {CONSENT_LABELS[consent.status] ?? consent.status}
                  </Badge>
                  <BookingStatusBadge status={booking.status} />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    {cleanDisplayText(listingTitle)} — Kamar {roomName}
                  </h2>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Diajukan oleh {tenantName} · {formatDateTime(consent.createdAt)} WIB
                  </p>
                </div>
                <p className="text-xs text-muted-foreground">
                  Wali tercatat: {consent.guardianName} · {consent.guardianContact}
                  {consent.decidedAt ? ` · diputuskan ${formatDateTime(consent.decidedAt)} WIB` : ""}
                </p>
                {pending ? (
                  <div className="space-y-3 border-t pt-3">
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Batas waktu persetujuan: {formatDateTime(expiresAt)} WIB (
                      {GUARDIAN_CONSENT_HOURS} jam). Jika melewati batas waktu, pengajuan dibatalkan
                      otomatis.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <form action={decideGuardianConsentAction}>
                        <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                        <input type="hidden" name="consentId" value={consent.id} />
                        <input type="hidden" name="decision" value="APPROVE" />
                        <input type="hidden" name="redirectTo" value="/guardian" />
                        <Button type="submit" size="sm">
                          Setujui Pengajuan
                        </Button>
                      </form>
                      <form action={decideGuardianConsentAction}>
                        <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                        <input type="hidden" name="consentId" value={consent.id} />
                        <input type="hidden" name="decision" value="REJECT" />
                        <input type="hidden" name="redirectTo" value="/guardian" />
                        <Button type="submit" variant="outline" size="sm">
                          Tolak Pengajuan
                        </Button>
                      </form>
                    </div>
                  </div>
                ) : (
                  <p className="border-t pt-2.5 text-xs text-muted-foreground">
                    Status booking saat ini: {BOOKING_STATUS_LABELS[booking.status]}.
                  </p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
