import Link from "next/link";
import { moderateListingAction } from "@/app/actions/listings";
import { FlashMessage } from "@/components/flash-message";
import { SourceBadge, VerificationBadge } from "@/components/status-badges";
import { WorkspaceNav } from "@/components/workspace-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { firstParam } from "@/lib/action-utils";
import { cleanDisplayText, formatRupiah } from "@/lib/format";
import { getAdminOverview } from "@/server/repositories/admin";
import { listAllListingsForAdmin } from "@/server/repositories/listings";
import { requirePageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Moderasi Properti · Admin",
};

export default async function AdminListingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  await requirePageActor(["ADMIN"], "/admin/listings");
  const [rows, overview, params] = await Promise.all([
    listAllListingsForAdmin(),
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
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Moderasi Properti</h1>
        <p className="text-xs text-muted-foreground tabular-nums">
          {rows.length} properti total di Malang. Listing impor tanpa pemilik tidak dapat diberi
          penanda verifikasi — hanya dapat diaktifkan atau dinonaktifkan.
        </p>
      </header>

      <WorkspaceNav tabs={adminTabs} activeHref="/admin/listings" ariaLabel="Navigasi admin" />

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">Properti</th>
              <th className="px-4 py-2.5 font-medium">Pemilik &amp; Kamar</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 text-right font-medium">Moderasi</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(({ listing, ownerName, roomCount, minPrice }) => (
              <tr key={listing.id} className="hover:bg-muted/25">
                <td className="px-4 py-3">
                  <p className="font-medium text-foreground">
                    {listing.isActive ? (
                      <Link href={`/kos/${listing.slug}`} className="hover:text-primary hover:underline">
                        {cleanDisplayText(listing.title)}
                      </Link>
                    ) : (
                      cleanDisplayText(listing.title)
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {listing.areaName}, {listing.city}
                  </p>
                </td>
                <td className="px-4 py-3 text-xs tabular-nums">
                  <p className="font-medium text-foreground">{ownerName ?? "Tanpa pemilik (impor)"}</p>
                  <p className="text-muted-foreground">
                    {roomCount} kamar · mulai {formatRupiah(minPrice)}
                  </p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SourceBadge source={listing.source} />
                    <VerificationBadge status={listing.verificationStatus} />
                    <Badge variant={listing.isActive ? "secondary" : "destructive"}>
                      {listing.isActive ? "Aktif" : "Nonaktif"}
                    </Badge>
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex flex-wrap justify-end gap-1.5">
                    {listing.ownerId !== null && listing.verificationStatus !== "VERIFIED" ? (
                      <form action={moderateListingAction}>
                        <input type="hidden" name="listingId" value={listing.id} />
                        <input type="hidden" name="action" value="VERIFY" />
                        <input type="hidden" name="redirectTo" value="/admin/listings" />
                        <Button type="submit" size="xs">
                          Verifikasi
                        </Button>
                      </form>
                    ) : null}
                    {listing.ownerId !== null && listing.verificationStatus === "VERIFIED" ? (
                      <form action={moderateListingAction}>
                        <input type="hidden" name="listingId" value={listing.id} />
                        <input type="hidden" name="action" value="UNVERIFY" />
                        <input type="hidden" name="redirectTo" value="/admin/listings" />
                        <Button type="submit" variant="outline" size="xs">
                          Cabut
                        </Button>
                      </form>
                    ) : null}
                    {listing.isActive ? (
                      <form action={moderateListingAction}>
                        <input type="hidden" name="listingId" value={listing.id} />
                        <input type="hidden" name="action" value="DEACTIVATE" />
                        <input type="hidden" name="redirectTo" value="/admin/listings" />
                        <Button type="submit" variant="outline" size="xs">
                          Nonaktifkan
                        </Button>
                      </form>
                    ) : (
                      <form action={moderateListingAction}>
                        <input type="hidden" name="listingId" value={listing.id} />
                        <input type="hidden" name="action" value="ACTIVATE" />
                        <input type="hidden" name="redirectTo" value="/admin/listings" />
                        <Button type="submit" variant="outline" size="xs">
                          Aktifkan
                        </Button>
                      </form>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
