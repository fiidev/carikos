import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertCircle,
  Bath,
  BedDouble,
  Check,
  ChevronRight,
  Clock,
  Home,
  MapPin,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { createBookingAction } from "@/app/actions/bookings";
import { FlashMessage } from "@/components/flash-message";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { amenityLabel } from "@/domain/amenities";
import { isMinor } from "@/domain/guardian";
import { businessDateString } from "@/domain/time";
import { firstParam, newIdempotencyKey } from "@/lib/action-utils";
import { getDemoPropertyMedia } from "@/lib/demo-media";
import {
  AVAILABILITY_LABELS,
  BATHROOM_LABELS,
  CURFEW_LABELS,
  GENDER_LABELS,
  GUEST_LABELS,
  PLACE_LABELS,
  VERIFICATION_LABELS,
  cleanDisplayText,
  formatDateTime,
  formatRupiah,
} from "@/lib/format";
import { demoClock } from "@/server/clock";
import { findListingDetailBySlug } from "@/server/repositories/listings";
import { getActiveActor } from "@/server/session";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const detail = await findListingDetailBySlug(slug);
  return {
    title: detail ? cleanDisplayText(detail.listing.title) : "Detail Kos",
  };
}

/** Adapted from shadcnblocks product-gallery1 + product-detail9: editorial gallery + hairline specs + sticky booking panel */
export default async function ListingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const [{ slug }, queryParams, actor, now] = await Promise.all([
    params,
    searchParams,
    getActiveActor(),
    demoClock.now(),
  ]);
  const detail = await findListingDetailBySlug(slug);
  if (!detail) {
    notFound();
  }

  const { listing, ownerName, ownerVerification, rooms, amenities } = detail;
  const title = cleanDisplayText(listing.title);
  const address = cleanDisplayText(listing.addressLabel);
  const today = businessDateString(now);
  const isImported = listing.source.startsWith("IMPORTED_");
  const bookableListing = listing.ownerId !== null && listing.isActive;
  const availableRooms = rooms.filter((room) => room.availabilityStatus === "AVAILABLE");
  const minPrice = rooms.length > 0 ? Math.min(...rooms.map((room) => room.monthlyPrice)) : null;
  const tenantIsMinor =
    actor?.role === "TENANT" && actor.tenant ? isMinor(actor.tenant.dateOfBirth, now) : false;
  const nextPath = `/kos/${listing.slug}`;
  const media = getDemoPropertyMedia(listing.slug, listing.source);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <Link href="/" className="hover:text-foreground">
          Beranda
        </Link>
        <ChevronRight className="size-3.5" aria-hidden="true" />
        <Link href="/search" className="hover:text-foreground">
          Cari Kos
        </Link>
        <ChevronRight className="size-3.5" aria-hidden="true" />
        <Link
          href={`/search?q=${encodeURIComponent(`kos ${listing.areaName}`)}`}
          className="hover:text-foreground"
        >
          {listing.areaName}
        </Link>
        <ChevronRight className="size-3.5" aria-hidden="true" />
        <span className="font-medium text-foreground">{title}</span>
      </nav>

      <FlashMessage error={firstParam(queryParams.error)} notice={firstParam(queryParams.notice)} />

      {/* Header */}
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary" className="rounded-full">
            Kos {GENDER_LABELS[listing.genderPolicy]}
          </Badge>
          {ownerVerification === "VERIFIED" ? (
            <Badge variant="outline" className="rounded-full text-primary">
              {VERIFICATION_LABELS[ownerVerification]}
            </Badge>
          ) : null}
          {!listing.isActive ? <Badge variant="destructive">Nonaktif</Badge> : null}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {title}
        </h1>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-4 text-primary" aria-hidden="true" />
            {listing.areaName}, {listing.city}
          </span>
          {address ? <span>· {address}</span> : null}
          {listing.placeId ? (
            <span>· Dekat {PLACE_LABELS[listing.placeId] ?? listing.placeId}</span>
          ) : null}
        </p>
      </header>

      {/* Gallery — product-gallery1 inspired */}
      {media ? (
        <section aria-label="Galeri kamar" className="grid gap-3 md:grid-cols-[1.65fr_1fr]">
          <div className="overflow-hidden rounded-xl border bg-muted">
            <div className="aspect-[16/10] w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={media.primary} alt={media.alt} className="size-full object-cover" />
            </div>
          </div>
          <div className="hidden overflow-hidden rounded-xl border bg-muted md:block">
            <div className="aspect-[16/10] size-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={media.secondary}
                alt={`Lingkungan sekitar ${title}`}
                className="size-full object-cover"
              />
            </div>
          </div>
        </section>
      ) : (
        <section className="flex items-center gap-3 rounded-xl border border-dashed bg-card px-5 py-6 text-sm text-muted-foreground">
          <Home className="size-5 shrink-0 opacity-55" aria-hidden="true" />
          <p>Foto properti belum tersedia.</p>
        </section>
      )}

      {/* Detail 2-column — product-detail9 inspired */}
      <div className="grid gap-10 pt-2 lg:grid-cols-[1fr_360px] lg:items-start">
        <div className="space-y-8">
          {isImported ? (
            <div className="rounded-xl border border-dashed bg-card px-4 py-3 text-sm text-muted-foreground">
              Properti referensi publik ini belum diklaim pemilik sehingga belum bisa diajukan sewa
              langsung.
              {listing.sourceUrl ? (
                <>
                  {" "}
                  <a
                    href={listing.sourceUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="font-medium text-primary underline underline-offset-4"
                  >
                    Lihat sumber
                  </a>
                </>
              ) : null}
            </div>
          ) : null}

          {/* Aturan & kondisi */}
          <section className="space-y-4 border-b pb-8">
            <h2 className="text-lg font-semibold text-foreground">Aturan &amp; kondisi kos</h2>
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="flex items-start gap-2.5">
                <Users className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-muted-foreground">Jenis kos</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {GENDER_LABELS[listing.genderPolicy]}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Bath className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-muted-foreground">Kamar mandi</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {BATHROOM_LABELS[listing.bathroomType]}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-muted-foreground">Jam malam</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {CURFEW_LABELS[listing.curfewPolicy]}
                    {listing.curfewPolicy === "CURFEW" && listing.curfewTime
                      ? ` (${listing.curfewTime.slice(0, 5)})`
                      : ""}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Home className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-muted-foreground">Pemilik di lokasi</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {listing.ownerLivesOnSite === null
                      ? "Belum diketahui"
                      : listing.ownerLivesOnSite
                        ? "Tinggal di lokasi"
                        : "Tidak di lokasi"}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <UserCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-muted-foreground">Tamu</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {GUEST_LABELS[listing.guestPolicy]}
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <dt className="text-xs text-muted-foreground">Pengelola</dt>
                  <dd className="text-sm font-medium text-foreground">
                    {ownerName ?? "Belum terdaftar"}
                  </dd>
                </div>
              </div>
            </dl>
          </section>

          {/* Fasilitas */}
          <section className="space-y-4 border-b pb-8">
            <h2 className="text-lg font-semibold text-foreground">Fasilitas</h2>
            {amenities.length > 0 ? (
              <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {amenities.map((key) => (
                  <li key={key} className="flex items-center gap-2 text-sm text-foreground">
                    <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{amenityLabel(key)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Info fasilitas belum dicantumkan.</p>
            )}

            {listing.unknownAmenities.length > 0 ? (
              <p className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/8 px-3 py-2 text-xs text-amber-900 dark:text-amber-300">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <span>
                  Belum diketahui: {listing.unknownAmenities.map(amenityLabel).join(", ")}. Pastikan
                  lagi saat survei.
                </span>
              </p>
            ) : null}
          </section>

          {/* Deskripsi */}
          {listing.description ? (
            <section className="space-y-2.5 border-b pb-8">
              <h2 className="text-lg font-semibold text-foreground">Deskripsi</h2>
              <p className="max-w-prose whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                {listing.description}
              </p>
            </section>
          ) : null}

          {/* Pilihan Kamar */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-foreground tabular-nums">
                Pilihan kamar ({rooms.length})
              </h2>
              <p className="text-xs text-muted-foreground tabular-nums">
                {availableRooms.length} tersedia
              </p>
            </div>

            {rooms.length === 0 ? (
              <p className="rounded-xl border bg-card px-4 py-5 text-sm text-muted-foreground">
                Belum ada kamar aktif.
              </p>
            ) : (
              <div className="divide-y rounded-xl border bg-card">
                {rooms.map((room) => (
                  <div
                    key={room.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-4 py-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <BedDouble className="size-4 text-primary" aria-hidden="true" />
                        <p className="font-semibold text-foreground">Kamar {room.roomName}</p>
                        <Badge
                          variant={
                            room.availabilityStatus === "AVAILABLE"
                              ? "default"
                              : room.availabilityStatus === "UNKNOWN"
                                ? "outline"
                                : "secondary"
                          }
                          className="rounded-full"
                        >
                          {AVAILABILITY_LABELS[room.availabilityStatus]}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Deposit:{" "}
                        {room.depositAmount === null
                          ? "belum diketahui"
                          : room.depositAmount === 0
                            ? "Tanpa deposit"
                            : formatRupiah(room.depositAmount)}
                        {" · "}
                        Luas: {room.roomSizeM2 === null ? "—" : `${room.roomSizeM2} m²`}
                        {" · "}
                        Kapasitas: {room.capacity === null ? "—" : `${room.capacity} orang`}
                      </p>
                    </div>
                    <p className="text-base font-semibold tabular-nums text-foreground">
                      {formatRupiah(room.monthlyPrice)}
                      <span className="text-xs font-normal text-muted-foreground"> /bln</span>
                    </p>
                  </div>
                ))}
              </div>
            )}

            <p className="text-xs text-muted-foreground tabular-nums">
              Diperbarui {formatDateTime(listing.updatedAt)} WIB
            </p>
          </section>
        </div>

        {/* Sticky Booking Panel */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <div className="rounded-xl border bg-card p-6">
            <div className="border-b pb-4">
              {minPrice !== null ? (
                <p className="text-2xl font-semibold tabular-nums text-foreground">
                  {formatRupiah(minPrice)}
                  <span className="text-sm font-normal text-muted-foreground"> /bulan</span>
                </p>
              ) : (
                <p className="text-base font-semibold text-muted-foreground">Harga belum tersedia</p>
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                {availableRooms.length > 0
                  ? `${availableRooms.length} kamar tersedia`
                  : "Kamar belum tersedia"}
              </p>
            </div>

            <div className="pt-4">
              {!actor ? (
                <div className="space-y-3 text-sm">
                  <p className="text-muted-foreground">
                    Masuk sebagai <strong>Pencari</strong> untuk mengajukan sewa.
                  </p>
                  <Link
                    href={`/demo?next=${encodeURIComponent(nextPath)}`}
                    className={buttonVariants({ className: "w-full" })}
                  >
                    Masuk sebagai Pencari
                  </Link>
                </div>
              ) : actor.role !== "TENANT" ? (
                <div className="space-y-3 text-sm">
                  <p className="text-muted-foreground">
                    Akun aktif: <strong>{actor.displayName}</strong>. Beralih ke akun Pencari
                    untuk mengajukan sewa.
                  </p>
                  <Link
                    href={`/demo?next=${encodeURIComponent(nextPath)}`}
                    className={buttonVariants({ variant: "outline", className: "w-full" })}
                  >
                    Ganti Akun
                  </Link>
                </div>
              ) : !bookableListing ? (
                <p className="text-sm text-muted-foreground">
                  Properti ini belum bisa diajukan sewa langsung.
                </p>
              ) : availableRooms.length === 0 ? (
                <p className="text-sm text-muted-foreground">Semua kamar sedang penuh.</p>
              ) : (
                <form action={createBookingAction} className="space-y-4">
                  <input type="hidden" name="idempotencyKey" value={newIdempotencyKey()} />
                  <input type="hidden" name="redirectTo" value={nextPath} />

                  <Label>
                    Kamar
                    <Select name="roomId" defaultValue={availableRooms[0]?.id ?? ""} required>
                      <option value="" disabled>
                        Pilih kamar
                      </option>
                      {availableRooms.map((room) => (
                        <option key={room.id} value={room.id}>
                          Kamar {room.roomName} — {formatRupiah(room.monthlyPrice)}/bln
                        </option>
                      ))}
                    </Select>
                  </Label>

                  <div className="grid grid-cols-2 gap-3">
                    <Label>
                      Tanggal mulai
                      <Input name="startDate" type="date" min={today} defaultValue={today} required />
                    </Label>
                    <Label>
                      Durasi
                      <Select name="durationMonths" defaultValue="1">
                        {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
                          <option key={month} value={month}>
                            {month} bulan
                          </option>
                        ))}
                      </Select>
                    </Label>
                  </div>

                  {tenantIsMinor ? (
                    <div className="space-y-3 rounded-lg border border-amber-500/30 bg-amber-500/8 p-3">
                      <p className="text-xs text-amber-900 dark:text-amber-300">
                        Pengajuan pelajar &lt;18 tahun butuh persetujuan wali terlebih dahulu.
                      </p>
                      <Label>
                        Nama wali
                        <Input name="guardianName" placeholder="Nama orang tua / wali" />
                      </Label>
                      <Label>
                        Kontak wali
                        <Input name="guardianContact" placeholder="Nomor kontak wali" />
                      </Label>
                    </div>
                  ) : null}

                  <Button type="submit" size="lg" className="w-full font-semibold">
                    Ajukan Sewa
                  </Button>

                  <p className="text-xs text-muted-foreground">
                    Belum ada tagihan sekarang. Pembayaran dilakukan setelah pemilik menyetujui.
                  </p>
                </form>
              )}
            </div>
          </div>

          {actor?.role === "OWNER" && listing.ownerId === actor.id ? (
            <Link
              href={`/owner/listings/${listing.id}`}
              className={buttonVariants({ variant: "outline", size: "sm", className: "w-full" })}
            >
              Kelola Properti Ini
            </Link>
          ) : null}
        </aside>
      </div>
    </main>
  );
}
