import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { addRoomAction, updateListingAction, updateRoomAction } from "@/app/actions/listings";
import { FlashMessage } from "@/components/flash-message";
import { ListingForm, listingToFormDefaults } from "@/components/listing-form";
import { RoomForm } from "@/components/room-form";
import { SourceBadge, VerificationBadge } from "@/components/status-badges";
import { Badge } from "@/components/ui/badge";
import { firstParam } from "@/lib/action-utils";
import { AVAILABILITY_LABELS, cleanDisplayText, formatDateTime, formatRupiah } from "@/lib/format";
import { findListingWithRoomsById } from "@/server/repositories/listings";
import { requirePageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Kelola Properti",
};

export default async function OwnerListingDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const [{ id }, queryParams] = await Promise.all([params, searchParams]);
  const path = `/owner/listings/${id}`;
  const actor = await requirePageActor(["OWNER"], path);
  const detail = await findListingWithRoomsById(id);
  if (!detail) {
    notFound();
  }
  const { listing, rooms, amenityKeys } = detail;
  if (listing.ownerId !== actor.id) {
    redirect(`/forbidden?role=${actor.role}`);
  }
  const editable = listing.source === "OWNER_CREATED";

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <Link
          href="/owner/listings"
          className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Kembali ke Properti &amp; Kamar</span>
        </Link>
        {listing.isActive ? (
          <Link
            href={`/kos/${listing.slug}`}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline underline-offset-4"
          >
            <span>Lihat halaman publik</span>
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>

      <header className="space-y-2 border-b pb-5">
        <div className="flex flex-wrap items-center gap-2">
          <SourceBadge source={listing.source} />
          <VerificationBadge status={listing.verificationStatus} />
          <Badge variant={listing.isActive ? "secondary" : "destructive"}>
            {listing.isActive ? "Aktif" : "Nonaktif"}
          </Badge>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {cleanDisplayText(listing.title)}
        </h1>
        <p className="text-xs text-muted-foreground tabular-nums">
          {listing.areaName}, {listing.city} · diperbarui {formatDateTime(listing.updatedAt)} WIB
        </p>
      </header>

      <FlashMessage error={firstParam(queryParams.error)} notice={firstParam(queryParams.notice)} />

      {!editable ? (
        <p className="rounded-xl border border-dashed bg-card px-4 py-3 text-sm text-muted-foreground">
          Properti katalog bawaan bersifat baca-saja. Untuk mengelola properti dan kamar secara
          langsung, gunakan{" "}
          <Link href="/owner/listings/new" className="font-medium text-primary underline underline-offset-4">
            Tambah Kos
          </Link>
          .
        </p>
      ) : null}

      <section className="rounded-xl border bg-card p-6">
        <div className="mb-5 border-b pb-3">
          <h2 className="text-base font-semibold text-foreground">Informasi properti</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Perubahan yang disimpan langsung diperbarui di halaman publik dan pencarian CariKos.
          </p>
        </div>
        <ListingForm
          action={updateListingAction}
          defaults={listingToFormDefaults(listing, amenityKeys)}
          submitLabel="Simpan Perubahan"
          listingId={listing.id}
          redirectTo={path}
          disabled={!editable}
        />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-foreground tabular-nums">
            Daftar kamar ({rooms.length})
          </h2>
          <p className="text-xs text-muted-foreground">
            Kamar berstatus Tersedia dapat langsung diajukan sewa oleh pencari kos.
          </p>
        </div>

        {rooms.length === 0 ? (
          <p className="rounded-xl border bg-card px-4 py-5 text-sm text-muted-foreground">
            Belum ada kamar. Tambahkan minimal satu kamar agar properti bisa dipesan.
          </p>
        ) : (
          <div className="divide-y rounded-xl border bg-card">
            {rooms.map((room) => (
              <div key={room.id} className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">Kamar {room.roomName}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {formatRupiah(room.monthlyPrice)}/bulan · deposit{" "}
                      {room.depositAmount === null ? "belum diketahui" : formatRupiah(room.depositAmount)}{" "}
                      · luas {room.roomSizeM2 === null ? "belum diketahui" : `${room.roomSizeM2} m²`}{" "}
                      · kapasitas {room.capacity === null ? "belum diketahui" : `${room.capacity} orang`}
                    </p>
                  </div>
                  <Badge variant={room.availabilityStatus === "AVAILABLE" ? "default" : "outline"}>
                    {AVAILABILITY_LABELS[room.availabilityStatus]}
                  </Badge>
                </div>

                {editable ? (
                  <details>
                    <summary className="cursor-pointer text-xs font-semibold text-primary underline underline-offset-4">
                      Edit kamar ini
                    </summary>
                    <div className="mt-4 border-t pt-4">
                      <RoomForm
                        action={updateRoomAction}
                        room={room}
                        submitLabel="Simpan Kamar"
                        listingId={listing.id}
                        redirectTo={path}
                      />
                    </div>
                  </details>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {editable ? (
          <div className="rounded-xl border bg-card p-6">
            <div className="mb-4 border-b pb-3">
              <h3 className="text-base font-semibold text-foreground">Tambah kamar baru</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Gunakan nama kamar unik pada properti ini (mis. A-03 atau B-01).
              </p>
            </div>
            <RoomForm
              action={addRoomAction}
              submitLabel="Tambah Kamar"
              listingId={listing.id}
              redirectTo={path}
            />
          </div>
        ) : null}
      </section>
    </main>
  );
}
