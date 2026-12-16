import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Calendar, KeyRound, ShieldAlert } from "lucide-react";
import {
  reportNoShowAction,
  respondBookingAction,
  respondSurveyAction,
  verifySurveyAction,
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
import { FieldHint, Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  OWNER_RESPONSE_HOURS,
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
  title: "Detail Booking Pemilik",
};

export default async function OwnerBookingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const [{ id }, queryParams] = await Promise.all([params, searchParams]);
  const path = `/owner/bookings/${id}`;
  const actor = await requirePageActor(["OWNER"], path);
  const [detail, now] = await Promise.all([findBookingDetail(id), demoClock.now()]);
  if (!detail) {
    notFound();
  }
  if (detail.listing.ownerId !== actor.id) {
    redirect(`/forbidden?role=${actor.role}`);
  }

  const { booking, room, listing, survey, consent, dispute, ownerName } = detail;
  const today = businessDateString(now);
  const canRespondBooking = booking.status === "PENDING_OWNER";
  const canRespondSurvey = booking.status === "CONFIRMED" && survey?.status === "REQUESTED";
  const canVerifySurvey =
    booking.status === "CONFIRMED" &&
    survey?.status === "SCHEDULED" &&
    now.getTime() >= survey.proposedAt.getTime() &&
    now.getTime() <= survey.codeExpiresAt.getTime();
  const canReportTenantNoShow =
    booking.status === "CONFIRMED" &&
    survey?.status === "SCHEDULED" &&
    now.getTime() > survey.codeExpiresAt.getTime();
  const canOpenDispute =
    !dispute &&
    (booking.status === "CONFIRMED" || booking.status === "WAITING_MOVE_IN" || booking.status === "CHECKED_IN");
  const defaultAlternative = toJakartaLocalInput(addMinutes(now, 24 * 60));

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link
          href="/owner/bookings"
          className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Kembali ke Booking Masuk</span>
        </Link>
        <Badge variant="outline" className="font-mono text-xs">
          ID Booking: {booking.id}
        </Badge>
      </div>

      <FlashMessage error={firstParam(queryParams.error)} notice={firstParam(queryParams.notice)} />

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <BookingStatusBadge status={booking.status} />
          {survey ? <Badge variant="outline">Survei: {SURVEY_STATUS_LABELS[survey.status]}</Badge> : null}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {cleanDisplayText(listing.title)} — Kamar {room.roomName}
        </h1>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span>
            Penyewa: <strong className="font-medium text-foreground">{detail.tenantName}</strong>
          </span>
          <span>· Pemilik: {ownerName ?? "—"}</span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            · <Calendar className="size-3.5" aria-hidden="true" />
            Mulai {formatDate(booking.startDate)} ({booking.durationMonths} bulan)
          </span>
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          Hari ini: {formatDate(today)} WIB
          {booking.ownerResponseDueAt && booking.status === "PENDING_OWNER"
            ? ` · batas jawabanmu ${formatDateTime(booking.ownerResponseDueAt)} WIB (${OWNER_RESPONSE_HOURS} jam)`
            : ""}
          {booking.paymentDueAt && booking.status === "PENDING_PAYMENT"
            ? ` · batas bayar penyewa ${formatDateTime(booking.paymentDueAt)} WIB (${PAYMENT_EXPIRY_MINUTES} menit)`
            : ""}
        </p>
      </header>

      <BookingStepper status={booking.status} />

      <div className="grid gap-6 lg:grid-cols-[1.35fr_0.95fr] lg:items-start">
        <div className="space-y-6">
          {consent ? (
            <p className="rounded-xl border bg-card px-4 py-3 text-xs text-muted-foreground">
              Penyewa berusia di bawah 18 tahun. Status persetujuan wali:{" "}
              <strong className="text-foreground">
                {consent.status === "APPROVED"
                  ? "Disetujui"
                  : consent.status === "REJECTED"
                    ? "Ditolak"
                    : consent.status === "EXPIRED"
                      ? "Kedaluwarsa"
                      : "Menunggu"}
              </strong>
              {consent.decidedAt ? ` (${formatDateTime(consent.decidedAt)} WIB)` : ""}.
            </p>
          ) : null}

          <section className="space-y-5 rounded-xl border bg-card p-5 text-sm">
            <div className="border-b pb-3">
              <h2 className="text-base font-semibold text-foreground">Tindakan pemilik</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Setiap keputusan langsung memperbarui status di halaman penyewa.
              </p>
            </div>

            {canRespondBooking ? (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-3 rounded-xl border border-primary/30 bg-secondary/40 p-4">
                  <div>
                    <p className="font-semibold text-foreground">Terima permintaan</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Kamar akan dikunci sementara guna mencegah double booking selama batas
                      pembayaran {PAYMENT_EXPIRY_MINUTES} menit.
                    </p>
                  </div>
                  <form action={respondBookingAction} className="space-y-3">
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="decision" value="ACCEPT" />
                    <input type="hidden" name="redirectTo" value={path} />
                    <Label>
                      Pesan untuk penyewa (opsional)
                      <Textarea
                        name="reason"
                        maxLength={500}
                        rows={2}
                        placeholder="Mis. Kamar siap ditempati sesuai jadwal."
                      />
                    </Label>
                    <Button type="submit" className="w-full">
                      Terima Permintaan
                    </Button>
                  </form>
                </div>

                <div className="space-y-3 rounded-xl border bg-background p-4">
                  <div>
                    <p className="font-semibold text-foreground">Tolak permintaan</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      Booking ditutup tanpa ada dana yang ditahan. Berikan alasan singkat agar
                      penyewa paham.
                    </p>
                  </div>
                  <form action={respondBookingAction} className="space-y-3">
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="decision" value="REJECT" />
                    <input type="hidden" name="redirectTo" value={path} />
                    <Label>
                      Alasan penolakan (opsional)
                      <Textarea
                        name="reason"
                        maxLength={500}
                        rows={2}
                        placeholder="Mis. Kamar sedang perbaikan pada tanggal tersebut."
                      />
                    </Label>
                    <Button type="submit" variant="outline" className="w-full">
                      Tolak Permintaan
                    </Button>
                  </form>
                </div>
              </div>
            ) : null}

            {booking.status === "PENDING_PAYMENT" ? (
              <div className="rounded-lg bg-muted/50 p-4 text-xs leading-relaxed text-muted-foreground">
                <p className="font-semibold text-foreground">Menunggu pembayaran simulasi penyewa</p>
                <p className="mt-1">
                  Permintaan sudah kamu terima dan kamar dikunci sementara. Jika penyewa melewati
                  batas pembayaran, penguncian kamar dilepas otomatis.
                </p>
              </div>
            ) : null}

            {canRespondSurvey && survey ? (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-3 rounded-xl border border-primary/30 bg-secondary/40 p-4">
                  <p className="font-semibold text-foreground">Terima jadwal survei</p>
                  <p className="text-xs text-foreground tabular-nums">
                    Usulan penyewa: <strong>{formatDateTime(survey.proposedAt)} WIB</strong>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Penyewa akan menerima kode 6 digit yang berlaku {SURVEY_CODE_VALID_MINUTES}{" "}
                    menit sejak jadwal.
                  </p>
                  <form action={respondSurveyAction}>
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="surveyId" value={survey.id} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="decision" value="ACCEPT" />
                    <input type="hidden" name="redirectTo" value={path} />
                    <Button type="submit" className="w-full">
                      Terima Jadwal Survei
                    </Button>
                  </form>
                </div>

                <div className="space-y-3 rounded-xl border bg-background p-4">
                  <p className="font-semibold text-foreground">Usulkan waktu lain</p>
                  <form action={respondSurveyAction} className="space-y-3">
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="surveyId" value={survey.id} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="decision" value="REJECT" />
                    <input type="hidden" name="redirectTo" value={path} />
                    <Label>
                      Saran jadwal alternatif (WIB)
                      <Input
                        type="datetime-local"
                        name="alternativeAt"
                        defaultValue={defaultAlternative}
                        min={toJakartaLocalInput(now)}
                      />
                    </Label>
                    <Button type="submit" variant="outline" className="w-full">
                      Minta Jadwal Baru
                    </Button>
                  </form>
                </div>
              </div>
            ) : null}

            {booking.status === "CONFIRMED" && survey?.status === "SCHEDULED" ? (
              canVerifySurvey ? (
                <div className="space-y-3 rounded-xl border border-primary/35 bg-secondary/40 p-4">
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <KeyRound className="size-4 text-primary" aria-hidden="true" />
                    Verifikasi kehadiran survei
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Masukkan kode 6 digit dari penyewa (berlaku {formatDateTime(survey.proposedAt)}{" "}
                    – {formatDateTime(survey.codeExpiresAt)} WIB).
                  </p>
                  <form action={verifySurveyAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                    <input type="hidden" name="surveyId" value={survey.id} />
                    <input type="hidden" name="bookingId" value={booking.id} />
                    <input type="hidden" name="redirectTo" value={path} />
                    <Label className="sm:w-52">
                      Kode 6 digit
                      <Input
                        name="code"
                        inputMode="numeric"
                        pattern="\d{6}"
                        minLength={6}
                        maxLength={6}
                        placeholder="000000"
                        required
                      />
                      <FieldHint>Hanya berlaku satu kali.</FieldHint>
                    </Label>
                    <Button type="submit">Verifikasi Kehadiran</Button>
                  </form>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border bg-background p-4 text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground">Survei terjadwal</p>
                  <p className="tabular-nums">
                    Jadwal {formatDateTime(survey.proposedAt)} WIB · jendela kode s/d{" "}
                    {formatDateTime(survey.codeExpiresAt)} WIB.
                  </p>
                  {now.getTime() < survey.proposedAt.getTime() ? (
                    <p>Kolom input kode akan aktif saat jadwal survei dimulai.</p>
                  ) : null}
                  {canReportTenantNoShow ? (
                    <form action={reportNoShowAction} className="pt-2">
                      <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                      <input type="hidden" name="surveyId" value={survey.id} />
                      <input type="hidden" name="redirectTo" value={path} />
                      <Button type="submit" variant="outline" size="sm">
                        Laporkan Penyewa Tidak Hadir
                      </Button>
                    </form>
                  ) : null}
                </div>
              )
            ) : null}

            {booking.status === "CONFIRMED" && survey?.status === "ATTENDED" ? (
              <p className="text-muted-foreground">
                Kehadiran survei terverifikasi pada {formatDateTime(survey.attendanceVerifiedAt)}{" "}
                WIB. Menunggu penyewa menyatakan cocok atau tidak cocok (saat ini:{" "}
                {TENANT_DECISION_LABELS[survey.tenantDecision]}).
              </p>
            ) : null}

            {booking.status === "CONFIRMED" &&
            (!survey || survey.status === "RESCHEDULE_REQUIRED" || survey.status === "OWNER_NO_SHOW") ? (
              <p className="text-muted-foreground">
                Pembayaran simulasi telah masuk dan ditahan. Menunggu penyewa memilih jalur survei
                atau langsung menunggu tanggal masuk.
              </p>
            ) : null}

            {booking.status === "WAITING_MOVE_IN" ? (
              <p className="text-muted-foreground">
                Booking siap masuk mulai {formatDate(booking.startDate)}. Setelah penyewa check-in,
                dana simulasi dilepas otomatis {RELEASE_AFTER_CHECKIN_HOURS} jam kemudian bila tidak
                ada sengketa.
              </p>
            ) : null}

            {booking.status === "CHECKED_IN" ? (
              <p className="text-muted-foreground">
                Penyewa sudah check-in pada {formatDateTime(booking.checkInAt)} WIB. Dana dilepas
                otomatis {RELEASE_AFTER_CHECKIN_HOURS} jam setelah check-in kecuali ada sengketa.
              </p>
            ) : null}

            {booking.status === "DISPUTED" ? (
              <p className="text-muted-foreground">
                Booking sedang dalam tinjauan sengketa admin. Dana ditahan hingga keputusan selesai.
              </p>
            ) : null}

            {["COMPLETED", "CANCELLED", "REFUNDED", "REJECTED", "EXPIRED"].includes(booking.status) ? (
              <p className="text-muted-foreground">
                Status akhir: <strong className="text-foreground">{BOOKING_STATUS_LABELS[booking.status]}</strong>.
              </p>
            ) : null}
          </section>

          {dispute ? (
            <section className="space-y-2 rounded-xl border border-destructive/30 bg-card p-5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldAlert className="size-4 text-destructive" aria-hidden="true" />
                <h2 className="font-semibold text-foreground">Status sengketa</h2>
                <Badge variant={dispute.status === "OPEN" || dispute.status === "UNDER_REVIEW" ? "destructive" : "secondary"}>
                  {DISPUTE_STATUS_LABELS[dispute.status]}
                </Badge>
                <Badge variant="outline">{DISPUTE_CATEGORY_LABELS[dispute.category]}</Badge>
              </div>
              <p className="whitespace-pre-line">{dispute.description}</p>
              {dispute.resolutionNote ? (
                <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs">
                  <strong>Keputusan admin:</strong> {dispute.resolutionNote}
                </p>
              ) : null}
            </section>
          ) : null}

          {canOpenDispute ? (
            <OpenDisputeForm bookingId={booking.id} redirectTo={path} counterparty="Admin CariKos" />
          ) : null}

          <BookingTimeline detail={detail} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <BookingMoneySummary detail={detail} />
          <PaymentAndLedger detail={detail} />
        </aside>
      </div>
    </main>
  );
}
