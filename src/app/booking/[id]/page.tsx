import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, Clock, KeyRound, ShieldAlert } from "lucide-react";
import {
  cancelBookingAction,
  checkInAction,
  choosePathAction,
  decideSuitabilityAction,
  payBookingAction,
  reportNoShowAction,
} from "@/app/actions/bookings";
import {
  BookingMoneySummary,
  BookingTimeline,
  OpenDisputeForm,
  PaymentAndLedger,
} from "@/components/booking-sections";
import { BookingStepper } from "@/components/booking-stepper";
import { FlashMessage } from "@/components/flash-message";
import { BookingStatusBadge } from "@/components/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  GUARDIAN_CONSENT_HOURS,
  PAYMENT_EXPIRY_MINUTES,
  RELEASE_AFTER_CHECKIN_HOURS,
  SURVEY_CODE_VALID_MINUTES,
} from "@/domain/config";
import { addMinutes, businessDateString, toJakartaLocalInput } from "@/domain/time";
import { firstParam, newIdempotencyKey } from "@/lib/action-utils";
import {
  BOOKING_STATUS_LABELS,
  DISPUTE_CATEGORY_LABELS,
  DISPUTE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  SURVEY_STATUS_LABELS,
  TENANT_DECISION_LABELS,
  cleanDisplayText,
  formatDate,
  formatDateTime,
} from "@/lib/format";
import { demoClock } from "@/server/clock";
import { findBookingDetail } from "@/server/repositories/bookings";
import { requirePageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Detail Booking",
};

const GUARDIAN_CONSENT_LABELS: Record<string, string> = {
  PENDING: "Menunggu persetujuan wali",
  APPROVED: "Disetujui wali",
  REJECTED: "Ditolak wali",
  EXPIRED: "Kedaluwarsa",
};

export default async function BookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const [{ id }, queryParams] = await Promise.all([params, searchParams]);
  const path = `/booking/${id}`;
  const actor = await requirePageActor(["TENANT", "OWNER", "ADMIN"], path);
  if (actor.role === "OWNER") {
    redirect(`/owner/bookings/${id}`);
  }
  const [detail, now] = await Promise.all([findBookingDetail(id), demoClock.now()]);
  if (!detail) {
    notFound();
  }
  const isTenant = actor.role === "TENANT" && detail.booking.tenantId === actor.id;
  const isAdmin = actor.role === "ADMIN";
  if (!isTenant && !isAdmin) {
    redirect(`/forbidden?role=${actor.role}`);
  }

  const { booking, room, listing, survey, consent, dispute } = detail;
  const today = businessDateString(now);
  const activeSurvey =
    survey && (survey.status === "REQUESTED" || survey.status === "SCHEDULED" || survey.status === "ATTENDED");
  const canChoosePath = isTenant && booking.status === "CONFIRMED";
  const canRescheduleSurvey =
    isTenant &&
    booking.status === "CONFIRMED" &&
    survey &&
    (survey.status === "RESCHEDULE_REQUIRED" || survey.status === "OWNER_NO_SHOW" || survey.status === "CANCELLED");
  const canDecideSuitability =
    isTenant &&
    booking.status === "CONFIRMED" &&
    survey?.status === "ATTENDED" &&
    survey.tenantDecision === "PENDING";
  const canCheckIn = isTenant && booking.status === "WAITING_MOVE_IN" && today >= booking.startDate;
  const canOpenDispute =
    isTenant &&
    !dispute &&
    (booking.status === "CONFIRMED" || booking.status === "WAITING_MOVE_IN" || booking.status === "CHECKED_IN");
  const canCancel = isTenant && (booking.status === "PENDING_GUARDIAN" || booking.status === "PENDING_PAYMENT");
  const defaultSurveyInput = toJakartaLocalInput(addMinutes(now, 24 * 60));
  const suggestedSurveyInput =
    survey?.alternativeAt && survey.alternativeAt.getTime() > now.getTime()
      ? toJakartaLocalInput(survey.alternativeAt)
      : defaultSurveyInput;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link
          href={isAdmin ? "/admin/bookings" : "/my-bookings"}
          className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>{isAdmin ? "Kembali ke Semua Booking" : "Kembali ke Booking Saya"}</span>
        </Link>
        <Badge variant="outline" className="font-mono text-xs">
          ID Booking: {booking.id}
        </Badge>
      </div>

      <FlashMessage error={firstParam(queryParams.error)} notice={firstParam(queryParams.notice)} />

      {/* Header */}
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <BookingStatusBadge status={booking.status} />
          {booking.checkInAt ? (
            <Badge variant="secondary">Check-in {formatDateTime(booking.checkInAt)}</Badge>
          ) : null}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {cleanDisplayText(listing.title)} — Kamar {room.roomName}
        </h1>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <Link href={`/kos/${listing.slug}`} className="font-medium text-primary underline underline-offset-4">
            Lihat detail kos
          </Link>
          <span>· Penyewa: {detail.tenantName}</span>
          <span>· Pemilik: {detail.ownerName ?? "—"}</span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            · <Calendar className="size-3.5" aria-hidden="true" />
            Mulai {formatDate(booking.startDate)} ({booking.durationMonths} bulan)
          </span>
        </p>
      </header>

      {/* Stripe-style Lifecycle Stepper */}
      <BookingStepper status={booking.status} />

      {/* 2-Column Stripe-style Transaction Workspace */}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.95fr] lg:items-start">
        {/* Left: Primary Action Stage */}
        <div className="space-y-6">
          {consent ? (
            <section className="rounded-xl border bg-card p-5 text-sm">
              <h2 className="text-sm font-semibold text-foreground">Persetujuan wali</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Karena penyewa berusia di bawah 18 tahun, pengajuan akan dikirim ke pemilik setelah
                wali menyetujui (batas {GUARDIAN_CONSENT_HOURS} jam).
              </p>
              <p className="mt-3 font-medium text-foreground">
                Status: {GUARDIAN_CONSENT_LABELS[consent.status] ?? consent.status}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Wali: {detail.guardianName ?? consent.guardianName} · {consent.guardianContact}
                {consent.decidedAt ? ` · diputuskan ${formatDateTime(consent.decidedAt)}` : ""}
              </p>
              {consent.status === "PENDING" ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Ganti ke persona Wali lalu buka{" "}
                  <Link href="/guardian" className="font-medium text-primary underline underline-offset-4">
                    Persetujuan Wali
                  </Link>
                  .
                </p>
              ) : null}
            </section>
          ) : null}

          {isTenant ? (
            <section className="space-y-5 rounded-xl border bg-card p-5 text-sm">
              <div className="border-b pb-3">
                <h2 className="text-base font-semibold text-foreground">Langkah berikutnya</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Semua status dan batas waktu diverifikasi otomatis di server CariKos.
                </p>
              </div>

              {booking.status === "PENDING_GUARDIAN" ? (
                <p className="text-muted-foreground">
                  Pengajuanmu menunggu persetujuan wali. Kamu masih bisa membatalkan sebelum dikirim
                  ke pemilik.
                </p>
              ) : null}

              {booking.status === "PENDING_OWNER" ? (
                <div className="space-y-2 rounded-lg bg-muted/50 p-4">
                  <p className="font-medium text-foreground">Menunggu jawaban pemilik kos</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Permintaanmu sudah diterima oleh {detail.ownerName ?? "pemilik"}. Kamar belum
                    dikunci dan belum ada pembayaran pada tahap ini.
                    {booking.ownerResponseDueAt
                      ? ` Batas respons pemilik: ${formatDateTime(booking.ownerResponseDueAt)} WIB.`
                      : ""}
                  </p>
                </div>
              ) : null}

              {booking.status === "PENDING_PAYMENT" ? (
                <div className="space-y-4 rounded-xl border-2 border-amber-500/45 bg-amber-500/6 p-4">
                  <div className="space-y-1.5">
                    <Badge className="bg-amber-600 text-white hover:bg-amber-600">
                      Simulasi Pembayaran
                    </Badge>
                    <h3 className="text-base font-semibold text-foreground">
                      Selesaikan pembayaran
                    </h3>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Kamar dikunci sementara hingga{" "}
                      <strong className="text-foreground tabular-nums">
                        {formatDateTime(booking.paymentDueAt)} WIB
                      </strong>{" "}
                      ({PAYMENT_EXPIRY_MINUTES} menit). Pembayaran disimulasikan (tidak memproses
                      transfer bank nyata) dan tercatat di ledger sebagai dana ditahan (HOLD).
                    </p>
                  </div>

                  <form action={payBookingAction} className="space-y-3">
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="redirectTo" value={path} />
                    <Label>
                      Pilih metode simulasi
                      <Select name="method" defaultValue="VA">
                        {Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </Label>
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      <Button type="submit" name="outcome" value="SUCCESS">
                        Simulasikan Pembayaran Berhasil
                      </Button>
                      <Button type="submit" name="outcome" value="FAIL" variant="outline">
                        Simulasikan Gagal
                      </Button>
                    </div>
                  </form>
                </div>
              ) : null}

              {canChoosePath && !activeSurvey && !canDecideSuitability ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-3 rounded-xl border bg-background p-4">
                    <div>
                      <p className="font-semibold text-foreground">Jadwalkan survei kamar</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        Kunjungi kos terlebih dahulu. Dana tetap ditahan sampai kamu mengonfirmasi
                        kamar cocok.
                      </p>
                    </div>
                    <form action={choosePathAction} className="space-y-3">
                      <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                      <input type="hidden" name="bookingId" value={booking.id} />
                      <input type="hidden" name="redirectTo" value={path} />
                      <input type="hidden" name="path" value="SURVEY" />
                      <Label>
                        Usulan waktu survei (WIB)
                        <Input
                          type="datetime-local"
                          name="proposedAt"
                          defaultValue={suggestedSurveyInput}
                          min={toJakartaLocalInput(now)}
                          required
                        />
                      </Label>
                      <Button type="submit" variant="outline" className="w-full">
                        Usulkan Jadwal Survei
                      </Button>
                    </form>
                  </div>

                  <div className="flex flex-col justify-between gap-3 rounded-xl border bg-background p-4">
                    <div>
                      <p className="font-semibold text-foreground">Lanjut tanpa survei</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        Booking langsung masuk tahap menunggu tanggal masuk. Jendela perlindungan
                        pasca check-in dan jalur sengketa tetap berlaku.
                      </p>
                    </div>
                    <form action={choosePathAction}>
                      <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                      <input type="hidden" name="bookingId" value={booking.id} />
                      <input type="hidden" name="redirectTo" value={path} />
                      <input type="hidden" name="path" value="DIRECT" />
                      <Button type="submit" className="w-full">
                        Pilih Jalur Langsung
                      </Button>
                    </form>
                  </div>
                </div>
              ) : null}

              {canRescheduleSurvey ? (
                <div className="space-y-3 rounded-xl border bg-background p-4">
                  <p className="font-semibold text-foreground">Usulkan jadwal survei baru</p>
                  {survey?.status ? (
                    <p className="text-xs text-muted-foreground">
                      Status sebelumnya: {SURVEY_STATUS_LABELS[survey.status]}.
                      {survey.alternativeAt
                        ? ` Saran pemilik: ${formatDateTime(survey.alternativeAt)} WIB.`
                        : ""}
                    </p>
                  ) : null}
                  <form action={choosePathAction} className="space-y-3">
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="redirectTo" value={path} />
                    <input type="hidden" name="path" value="SURVEY" />
                    <Label>
                      Jadwal survei baru (WIB)
                      <Input
                        type="datetime-local"
                        name="proposedAt"
                        defaultValue={suggestedSurveyInput}
                        min={toJakartaLocalInput(now)}
                        required
                      />
                    </Label>
                    <Button type="submit" variant="outline">
                      Kirim Jadwal Baru
                    </Button>
                  </form>
                </div>
              ) : null}

              {canDecideSuitability ? (
                <div className="space-y-4 rounded-xl border border-primary/35 bg-secondary/40 p-4">
                  <div>
                    <p className="font-semibold text-foreground">Bagaimana hasil surveimu?</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Kehadiran survei sudah terverifikasi. Nyatakan apakah kondisi kos sesuai
                      harapanmu.
                    </p>
                  </div>
                  <form action={decideSuitabilityAction} className="space-y-2.5">
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="redirectTo" value={path} />
                    <input type="hidden" name="decision" value="SUITABLE" />
                    <Label>
                      Catatan tambahan (opsional)
                      <Textarea name="note" maxLength={500} rows={2} placeholder="Mis. kamar bersih sesuai foto" />
                    </Label>
                    <Button type="submit">Kamar Cocok — Lanjut Menunggu Masuk</Button>
                  </form>
                  <form action={decideSuitabilityAction} className="space-y-2.5 border-t pt-4">
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="redirectTo" value={path} />
                    <input type="hidden" name="decision" value="NOT_SUITABLE" />
                    <Label>
                      Alasan tidak cocok (wajib, minimal 10 karakter)
                      <Textarea
                        name="note"
                        required
                        minLength={10}
                        maxLength={500}
                        rows={2}
                        placeholder="Jelaskan ketidaksesuaian yang kamu temukan saat survei."
                      />
                    </Label>
                    <Button type="submit" variant="destructive">
                      Tidak Cocok — Buka Sengketa ke Admin
                    </Button>
                  </form>
                </div>
              ) : null}

              {canCheckIn ? (
                <div className="space-y-3 rounded-xl border border-primary/30 bg-secondary/50 p-4">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <div>
                      <p className="font-semibold text-foreground">Siap untuk check-in</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        Setelah kamu konfirmasi check-in, dana simulasi dilepas otomatis setelah{" "}
                        {RELEASE_AFTER_CHECKIN_HOURS} jam jika tidak ada laporan sengketa.
                      </p>
                    </div>
                  </div>
                  <form action={checkInAction}>
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="redirectTo" value={path} />
                    <Button type="submit">Konfirmasi Check-in Sekarang</Button>
                  </form>
                </div>
              ) : null}

              {isTenant && booking.status === "WAITING_MOVE_IN" && today < booking.startDate ? (
                <p className="flex items-center gap-2 rounded-lg bg-muted/50 px-3.5 py-3 text-xs text-muted-foreground">
                  <Clock className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    Tombol check-in akan aktif mulai tanggal masuk{" "}
                    <strong className="text-foreground">{formatDate(booking.startDate)}</strong>{" "}
                    (hari ini {formatDate(today)} WIB).
                  </span>
                </p>
              ) : null}

              {booking.status === "CHECKED_IN" ? (
                <p className="text-muted-foreground">
                  Kamu sudah check-in pada {formatDateTime(booking.checkInAt)} WIB. Dana simulasi
                  akan dilepas otomatis {RELEASE_AFTER_CHECKIN_HOURS} jam setelah check-in bila
                  tidak ada sengketa aktif.
                </p>
              ) : null}

              {booking.status === "DISPUTED" ? (
                <p className="text-muted-foreground">
                  Booking sedang dalam tinjauan sengketa admin. Dana simulasi tetap ditahan hingga
                  keputusan selesai.
                </p>
              ) : null}

              {["COMPLETED", "CANCELLED", "REFUNDED", "REJECTED", "EXPIRED"].includes(booking.status) ? (
                <p className="text-muted-foreground">
                  Status akhir: <strong className="text-foreground">{BOOKING_STATUS_LABELS[booking.status]}</strong>.
                  Tidak ada tindakan lanjutan yang dibutuhkan.
                </p>
              ) : null}

              {canCancel ? (
                <form action={cancelBookingAction} className="border-t pt-3">
                  <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                  <input type="hidden" name="bookingId" value={booking.id} />
                  <input type="hidden" name="redirectTo" value={path} />
                  <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground hover:text-destructive">
                    Batalkan pengajuan ini
                  </Button>
                </form>
              ) : null}
            </section>
          ) : null}

          {survey ? (
            <section className="space-y-3 rounded-xl border bg-card p-5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-foreground">Jadwal &amp; verifikasi survei</h2>
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="secondary">{SURVEY_STATUS_LABELS[survey.status]}</Badge>
                  <Badge variant="outline">
                    Keputusan: {TENANT_DECISION_LABELS[survey.tenantDecision]}
                  </Badge>
                </div>
              </div>

              <dl className="grid gap-3 text-xs sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Jadwal diusulkan</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {formatDateTime(survey.proposedAt)} WIB
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Jendela kode ({SURVEY_CODE_VALID_MINUTES} mnt)</dt>
                  <dd className="font-medium tabular-nums text-foreground">
                    {formatDateTime(survey.proposedAt)} – {formatDateTime(survey.codeExpiresAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Dikonfirmasi pemilik</dt>
                  <dd className="text-foreground tabular-nums">
                    {survey.confirmedAt ? formatDateTime(survey.confirmedAt) : "Menunggu"}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Kehadiran terverifikasi</dt>
                  <dd className="text-foreground tabular-nums">
                    {survey.attendanceVerifiedAt ? formatDateTime(survey.attendanceVerifiedAt) : "Belum"}
                  </dd>
                </div>
              </dl>

              {isTenant && survey.status === "SCHEDULED" ? (
                <div className="rounded-xl border border-primary/30 bg-secondary/60 p-4">
                  <p className="flex items-center gap-1.5 text-xs font-medium text-secondary-foreground">
                    <KeyRound className="size-3.5 text-primary" aria-hidden="true" />
                    Tunjukkan kode 6 digit ini ke pemilik saat tiba di lokasi survei:
                  </p>
                  <p className="mt-2 font-mono text-2xl font-bold tracking-[0.28em] text-foreground">
                    {survey.attendanceCode}
                  </p>
                </div>
              ) : null}

              {isTenant && survey.status === "SCHEDULED" && now.getTime() > survey.codeExpiresAt.getTime() ? (
                <form action={reportNoShowAction} className="border-t pt-3">
                  <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                  <input type="hidden" name="surveyId" value={survey.id} />
                  <input type="hidden" name="redirectTo" value={path} />
                  <Button type="submit" variant="outline" size="sm">
                    Laporkan Pemilik Tidak Hadir
                  </Button>
                </form>
              ) : null}
            </section>
          ) : null}

          {dispute ? (
            <section className="space-y-2.5 rounded-xl border border-destructive/30 bg-card p-5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldAlert className="size-4 text-destructive" aria-hidden="true" />
                <h2 className="font-semibold text-foreground">Status sengketa</h2>
                <Badge variant={dispute.status === "OPEN" || dispute.status === "UNDER_REVIEW" ? "destructive" : "secondary"}>
                  {DISPUTE_STATUS_LABELS[dispute.status]}
                </Badge>
                <Badge variant="outline">{DISPUTE_CATEGORY_LABELS[dispute.category]}</Badge>
              </div>
              <p className="whitespace-pre-line text-sm text-foreground">{dispute.description}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                Dibuka {formatDateTime(dispute.createdAt)} WIB
                {dispute.resolvedAt ? ` · diputuskan ${formatDateTime(dispute.resolvedAt)} WIB` : ""}
              </p>
              {dispute.resolutionNote ? (
                <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-foreground">
                  <strong>Keputusan admin:</strong> {dispute.resolutionNote}
                </p>
              ) : null}
            </section>
          ) : null}

          {canOpenDispute ? (
            <OpenDisputeForm bookingId={booking.id} redirectTo={path} counterparty="Admin CariKos" />
          ) : null}

          {isAdmin ? (
            <p className="rounded-xl border border-dashed bg-card px-4 py-3 text-sm text-muted-foreground">
              Mode baca-saja admin. Untuk memutuskan sengketa, buka{" "}
              <Link href="/admin/disputes" className="font-medium text-primary underline underline-offset-4">
                Antrian Sengketa
              </Link>
              .
            </p>
          ) : null}

          <BookingTimeline detail={detail} />
        </div>

        {/* Right: Sticky Financial & Ledger Column */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <BookingMoneySummary detail={detail} />
          <PaymentAndLedger detail={detail} />
        </aside>
      </div>
    </main>
  );
}
