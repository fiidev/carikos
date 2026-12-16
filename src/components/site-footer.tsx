import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";

/** Adapted from shadcnblocks footer7: lightweight 3-column marketplace footer */
export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-card">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-10 lg:flex-row lg:items-start">
          <div className="max-w-xs space-y-3">
            <BrandLogo />
            <p className="text-sm leading-relaxed text-muted-foreground">
              Temukan kos pelajar di Malang dengan bahasa sehari-hari dan alur booking yang jelas.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:gap-14">
            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">Area Malang</h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  <Link href="/search?q=kos+dekat+SMK+Telkom+Malang" className="hover:text-foreground">
                    SMK Telkom
                  </Link>
                </li>
                <li>
                  <Link href="/search?q=kos+dekat+Universitas+Brawijaya" className="hover:text-foreground">
                    Universitas Brawijaya
                  </Link>
                </li>
                <li>
                  <Link href="/search?q=kos+Lowokwaru" className="hover:text-foreground">
                    Lowokwaru
                  </Link>
                </li>
                <li>
                  <Link href="/search?q=kos+Klojen" className="hover:text-foreground">
                    Klojen
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">Platform</h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  <Link href="/search" className="hover:text-foreground">
                    Cari Kos
                  </Link>
                </li>
                <li>
                  <Link href="/owner/dashboard" className="hover:text-foreground">
                    Untuk Pemilik
                  </Link>
                </li>
                <li>
                  <Link href="/demo" className="hover:text-foreground">
                    Ganti Akun
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h2 className="text-sm font-semibold text-foreground">Transparansi</h2>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>
                  <Link href="/admin" className="hover:text-foreground">
                    Panel Admin
                  </Link>
                </li>
                <li>
                  <Link href="/guardian" className="hover:text-foreground">
                    Persetujuan Wali
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-2 border-t pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 CariKos Malang</p>
          <p>Pembayaran pada versi ini berjalan dalam mode simulasi.</p>
        </div>
      </div>
    </footer>
  );
}
