import Link from "next/link";
import { Menu, UserRound } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { buttonVariants } from "@/components/ui/button";
import { ROLE_LABELS, formatDateTime } from "@/lib/format";
import { demoClock } from "@/server/clock";
import { getActiveActor } from "@/server/session";
import { cn } from "cn";

/** Adapted from shadcnblocks navbar1: clean hairline bar, desktop nav + accessible mobile menu */
export async function SiteHeader() {
  const [actor, now] = await Promise.all([getActiveActor(), demoClock.now()]);

  const navLinks: Array<{ href: string; label: string }> = [
    { href: "/search", label: "Cari Kos" },
  ];
  if (actor?.role === "TENANT") {
    navLinks.push({ href: "/my-bookings", label: "Booking Saya" });
  }
  if (actor?.role === "OWNER") {
    navLinks.push({ href: "/owner/dashboard", label: "Dashboard" });
    navLinks.push({ href: "/owner/listings", label: "Properti" });
    navLinks.push({ href: "/owner/bookings", label: "Booking" });
  }
  if (actor?.role === "GUARDIAN") {
    navLinks.push({ href: "/guardian", label: "Persetujuan Wali" });
  }
  if (actor?.role === "ADMIN") {
    navLinks.push({ href: "/admin", label: "Admin" });
    navLinks.push({ href: "/admin/disputes", label: "Sengketa" });
  }
  if (actor) {
    navLinks.push({ href: "/profile", label: "Notifikasi" });
  }

  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur-sm">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        Langsung ke konten utama
      </a>

      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            aria-label="CariKos — Beranda"
            className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <BrandLogo />
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 lg:flex">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "sm" }),
                  "whitespace-nowrap text-sm font-medium text-foreground/80 hover:text-foreground",
                )}
              >
                {link.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="hidden items-center gap-2 lg:flex">
          <Link
            href="/demo"
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors duration-150 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            <UserRound className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            {actor ? (
              <span>
                {actor.displayName} ·{" "}
                <span className="text-muted-foreground">{ROLE_LABELS[actor.role]}</span>
              </span>
            ) : (
              <span>Masuk / Ganti Akun</span>
            )}
          </Link>
        </div>

        {/* Mobile & tablet navigation */}
        <details className="relative lg:hidden">
          <summary
            aria-label="Buka menu navigasi"
            className="flex size-11 cursor-pointer list-none items-center justify-center rounded-md border bg-card text-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Menu className="size-5" aria-hidden="true" />
          </summary>
          <div className="absolute right-0 mt-2 w-64 rounded-xl border bg-card p-3 shadow-md">
            <div className="mb-2 border-b pb-2.5 text-xs">
              <p className="font-medium text-foreground">
                {actor ? `${actor.displayName} (${ROLE_LABELS[actor.role]})` : "Belum masuk akun"}
              </p>
              <p className="mt-0.5 text-muted-foreground tabular-nums">{formatDateTime(now)} WIB</p>
            </div>
            <nav aria-label="Menu seluler" className="flex flex-col gap-1">
              <Link href="/" className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted">
                Beranda
              </Link>
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="rounded-md px-3 py-2 text-sm font-medium hover:bg-muted"
                >
                  {link.label}
                </Link>
              ))}
              <Link
                href="/demo"
                className="mt-1 rounded-md border px-3 py-2 text-center text-sm font-medium text-primary hover:bg-secondary"
              >
                {actor ? "Ganti Akun" : "Masuk / Pilih Akun"}
              </Link>
            </nav>
          </div>
        </details>
      </div>
    </header>
  );
}
