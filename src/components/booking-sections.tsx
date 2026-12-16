import { ShieldAlert } from "lucide-react";
import { openDisputeAction } from "@/app/actions/bookings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { newIdempotencyKey } from "@/lib/action-utils";
import {
  BOOKING_STATUS_LABELS,
  DISPUTE_CATEGORY_LABELS,
  ESCROW_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  formatDateTime,
  formatRupiah,
} from "@/lib/format";
import type { BookingDetail } from "@/server/repositories/bookings";

export function BookingMoneySummary({ detail }: { detail: BookingDetail }) {
  const { booking } = detail;
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-sm font-semibold text-foreground">Ringkasan biaya</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Nominal dihitung otomatis oleh server saat pengajuan dibuat.
      </p>

      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Sewa ({booking.durationMonths} bulan)</dt>
          <dd className="tabular-nums text-foreground">{formatRupiah(booking.rentAmount)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Deposit</dt>
          <dd className="tabular-nums text-foreground">
            {booking.depositAmount === 0 ? "Rp0" : formatRupiah(booking.depositAmount)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-muted-foreground">Biaya layanan</dt>
          <dd className="tabular-nums text-foreground">{formatRupiah(booking.serviceFee)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 border-t pt-2.5 text-base font-semibold">
          <dt>Total</dt>
          <dd className="tabular-nums text-foreground">{formatRupiah(booking.totalAmount)}</dd>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg bg-secondary/70 px-3 py-2 text-xs">
          <dt className="font-medium text-secondary-foreground">Dana ditahan (simulasi)</dt>
          <dd className="font-semibold tabular-nums text-primary">
            {formatRupiah(detail.escrowBalance)}
          </dd>
        </div>
      </dl>

      <p className="mt-3 text-xs text-muted-foreground tabular-nums">
        Mulai sewa {booking.startDate} · diajukan {formatDateTime(booking.createdAt)}
      </p>
    </section>
  );
}

export function BookingTimeline({ detail }: { detail: BookingDetail }) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-sm font-semibold text-foreground">Riwayat status</h2>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Setiap perubahan status dicatat otomatis untuk penyewa dan pemilik.
      </p>
      {detail.events.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">Belum ada catatan aktivitas.</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {detail.events.map((event) => (
            <li key={event.id} className="relative border-l-2 border-primary/25 pl-3.5 text-sm">
              <p className="font-medium text-foreground">
                {event.fromStatus ? `${BOOKING_STATUS_LABELS[event.fromStatus]} → ` : "Diajukan → "}
                {BOOKING_STATUS_LABELS[event.toStatus]}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                {formatDateTime(event.createdAt)}
                {event.reason ? ` · ${event.reason}` : ""}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function PaymentAndLedger({ detail }: { detail: BookingDetail }) {
  return (
    <div className="space-y-4">
      <section className="rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Pembayaran</h2>
          <Badge variant="outline" className="text-[11px]">
            Simulasi
          </Badge>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Pembayaran disimulasikan — tidak memproses transaksi bank atau dana nyata.
        </p>

        {detail.paymentIntents.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Belum ada percobaan pembayaran.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {detail.paymentIntents.map((intent) => (
              <li
                key={intent.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2.5"
              >
                <div>
                  <p className="font-medium text-foreground">
                    {PAYMENT_METHOD_LABELS[intent.method]}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatDateTime(intent.paidAt ?? intent.createdAt)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold tabular-nums text-foreground">
                    {formatRupiah(intent.amount)}
                  </p>
                  <Badge
                    variant={
                      intent.status === "SUCCEEDED"
                        ? "default"
                        : intent.status === "FAILED"
                          ? "destructive"
                          : "outline"
                    }
                    className="mt-0.5"
                  >
                    {PAYMENT_STATUS_LABELS[intent.status]}
                  </Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border bg-card p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-foreground">Ledger dana ditahan</h2>
          <Badge variant="outline" className="text-[11px]">
            Simulasi
          </Badge>
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Pencatatan simulasi pergerakan dana — bukan layanan escrow keuangan berizin.
        </p>

        {detail.escrowEntries.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Belum ada catatan ledger.</p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {detail.escrowEntries.map((entry) => (
              <li
                key={entry.id}
                className="space-y-1 rounded-lg border bg-background px-3 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        entry.type === "HOLD"
                          ? "default"
                          : entry.type === "RELEASE"
                            ? "secondary"
                            : "outline"
                      }
                    >
                      {entry.type} · {entry.direction}
                    </Badge>
                    <span className="font-medium text-foreground">
                      {ESCROW_TYPE_LABELS[entry.type]}
                    </span>
                  </div>
                  <span className="font-semibold tabular-nums text-foreground">
                    {formatRupiah(entry.amount)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {formatDateTime(entry.createdAt)} · ref{" "}
                  <span className="font-mono">{entry.reference}</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function OpenDisputeForm({
  bookingId,
  redirectTo,
  counterparty,
}: {
  bookingId: string;
  redirectTo: string;
  counterparty: string;
}) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <div className="flex items-start gap-2.5">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
        <div className="flex-1 space-y-1">
          <h2 className="text-sm font-semibold text-foreground">Laporkan kendala / buka sengketa</h2>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Jika kondisi kamar tidak sesuai atau ada kendala akses, buka sengketa agar pelepasan
            dana otomatis ditahan sementara sampai admin memutuskan.
          </p>
        </div>
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs font-semibold text-destructive underline underline-offset-4">
          Ajukan sengketa ke {counterparty}
        </summary>
        <form action={openDisputeAction} className="mt-4 space-y-3 border-t pt-4">
          <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
          <input type="hidden" name="bookingId" value={bookingId} />
          <input type="hidden" name="redirectTo" value={redirectTo} />
          <Label>
            Kategori kendala
            <Select name="category" defaultValue="LISTING_MISMATCH">
              {Object.entries(DISPUTE_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Label>
          <Label>
            Ceritakan kendala yang dialami (minimal 10 karakter)
            <Textarea
              name="description"
              required
              minLength={10}
              maxLength={2000}
              placeholder="Jelaskan ketidaksesuaian kamar atau kendala yang kamu temukan."
            />
          </Label>
          <Button type="submit" variant="destructive" size="sm">
            Kirim Laporan Sengketa
          </Button>
        </form>
      </details>
    </section>
  );
}
