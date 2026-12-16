import Link from "next/link";
import { Plus } from "lucide-react";
import { FlashMessage } from "@/components/flash-message";
import { SourceBadge, VerificationBadge } from "@/components/status-badges";
import { WorkspaceNav } from "@/components/workspace-nav";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { firstParam } from "@/lib/action-utils";
import { cleanDisplayText, formatRupiah } from "@/lib/format";
import { listBookingsForOwner } from "@/server/repositories/bookings";
import { listAllListingsForAdmin } from "@/server/repositories/listings";
import { requirePageActor } from "@/server/session";
import { cn } from "cn";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Properti & Kamar",
};

export default async function OwnerListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  const actor = await requirePageActor(["OWNER"], "/owner/listings");
  const [allListings, bookings, params] = await Promise.all([
    listAllListingsForAdmin(),
    listBookingsForOwner(actor.id),
    searchParams,
  ]);
  const rows = allListings.filter((row) => row.listing.ownerId === actor.id);

  const ownerTabs = [
    { href: "/owner/dashboard", label: "Ringkasan" },
    { href: "/owner/bookings", label: "Booking Masuk", count: bookings.length },
    { href: "/owner/listings", label: "Properti & Kamar", count: rows.length },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            Workspace Pemilik · CariKos
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Properti &amp; Kamar
          </h1>
          <p className="text-xs text-muted-foreground">
            Kelola detail kos, fasilitas, harga kamar, dan ketersediaan untuk properti buatanmu.
          </p>
        </div>
        <Link href="/owner/listings/new" className={cn(buttonVariants({ size: "sm" }), "gap-1.5")}>
          <Plus className="size-4" aria-hidden="true" />
          <span>Tambah Kos</span>
        </Link>
      </header>

      <WorkspaceNav tabs={ownerTabs} activeHref="/owner/listings" ariaLabel="Navigasi pemilik" />

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      {rows.length === 0 ? (
        <div className="rounded-xl border bg-card px-6 py-12 text-center">
          <p className="text-sm font-semibold text-foreground">Belum ada properti terdaftar</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Tambahkan kos pertamamu beserta minimal satu kamar agar penyewa bisa mengajukan sewa.
          </p>
          <Link href="/owner/listings/new" className={cn(buttonVariants({ size: "sm" }), "mt-4")}>
            Tambah Kos Pertama
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Properti</th>
                <th className="px-4 py-2.5 font-medium">Status &amp; Sumber</th>
                <th className="px-4 py-2.5 font-medium">Kamar &amp; Harga Mulai</th>
                <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map(({ listing, roomCount, minPrice }) => (
                <tr key={listing.id} className="hover:bg-muted/25">
                  <td className="px-4 py-3.5">
                    <Link
                      href={`/owner/listings/${listing.id}`}
                      className="font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      {cleanDisplayText(listing.title)}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {listing.areaName}, {listing.city}
                    </p>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SourceBadge source={listing.source} />
                      <VerificationBadge status={listing.verificationStatus} />
                      <Badge variant={listing.isActive ? "secondary" : "destructive"}>
                        {listing.isActive ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-xs tabular-nums">
                    <p className="font-medium text-foreground">{roomCount} kamar aktif</p>
                    <p className="text-muted-foreground">Mulai {formatRupiah(minPrice)}/bln</p>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Link
                        href={`/owner/listings/${listing.id}`}
                        className={buttonVariants({ variant: "outline", size: "xs" })}
                      >
                        {listing.source === "OWNER_CREATED" ? "Edit & Kamar" : "Lihat Detail"}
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
    </main>
  );
}
