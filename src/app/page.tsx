import Link from "next/link";
import { ArrowRight, CheckCircle2, MapPin, Search, ShieldCheck, Sparkles } from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { listRecentActiveListings } from "@/server/repositories/listings";
import { cn } from "cn";

export const dynamic = "force-dynamic";

const QUICK_PROMPTS = [
  {
    label: "Kos putra dekat SMK Telkom, maks 1,2 jt, Wi-Fi & AC",
    query:
      "Kos putra dekat SMK Telkom Malang, maksimal 1,2 juta, ada wifi dan AC, nggak ada jam malam, jangan gabung sama bapak/ibu kos",
  },
  {
    label: "Kos putri tanpa jam malam",
    query: "kos putri dekat SMK Telkom maksimal 1,2 juta tanpa jam malam",
  },
  {
    label: "Dekat UB kamar mandi dalam",
    query: "kos dekat UB kamar mandi dalam",
  },
];

const MALANG_AREAS = [
  { label: "SMK Telkom Malang", query: "kos dekat SMK Telkom Malang" },
  { label: "Universitas Brawijaya", query: "kos dekat Universitas Brawijaya" },
  { label: "Polinema", query: "kos dekat Polinema" },
  { label: "Lowokwaru", query: "kos Lowokwaru" },
  { label: "Klojen", query: "kos Klojen" },
  { label: "Blimbing", query: "kos Blimbing" },
  { label: "Sukun", query: "kos Sukun" },
];

export default async function HomePage() {
  const recent = await listRecentActiveListings(6);

  return (
    <main>
      {/* 1. Hero — adapted from shadcnblocks hero78 (full-width editorial photo) + hero204 (pill search bar) */}
      <section className="relative overflow-hidden bg-foreground text-background">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/demo-kos/exterior-courtyard.jpg"
          alt="Suasana pagi kawasan kos pelajar di Malang"
          className="absolute inset-0 size-full object-cover object-center opacity-55"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-foreground/55"
        />

        <div className="relative mx-auto flex min-h-[480px] max-w-6xl flex-col justify-center px-4 py-16 sm:px-6 lg:min-h-[540px] lg:px-8">
          <div className="max-w-2xl space-y-6">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium tracking-wider uppercase text-background/80">
              <MapPin className="size-3.5" aria-hidden="true" />
              <span>Malang, Jawa Timur</span>
            </p>

            <div className="space-y-3">
              <h1 className="text-4xl font-semibold tracking-tight text-background sm:text-5xl">
                Cari kos di Malang tanpa ribet.
              </h1>
              <p className="max-w-lg text-base text-background/85 sm:text-lg">
                Tulis kebutuhanmu dengan bahasa sehari-hari. Lihat kecocokan dan aturan kos secara
                jujur.
              </p>
            </div>

            {/* Pill Search Bar (hero204 pattern) */}
            <form
              action="/search"
              method="get"
              className="flex flex-col gap-2 rounded-2xl bg-card p-2 text-foreground sm:flex-row sm:items-center sm:rounded-full sm:p-1.5"
            >
              <div className="relative flex flex-1 items-center">
                <Search
                  className="pointer-events-none absolute left-4 size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  name="q"
                  placeholder="Misal: Kos putra dekat SMK Telkom maks 1,2 jt ada wifi & AC..."
                  aria-label="Cari kos dengan bahasa sehari-hari"
                  className="h-11 border-0 bg-transparent pl-10 text-sm shadow-none focus-visible:ring-0"
                />
              </div>
              <button
                type="submit"
                className={cn(
                  buttonVariants({ size: "lg" }),
                  "h-11 shrink-0 rounded-xl px-6 text-sm font-semibold sm:rounded-full",
                )}
              >
                Cari Kos
              </button>
            </form>

            {/* Quick prompts */}
            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((item) => (
                <Link
                  key={item.query}
                  href={`/search?q=${encodeURIComponent(item.query)}`}
                  className="rounded-full border border-background/25 bg-background/10 px-3 py-1.5 text-xs font-medium text-background backdrop-blur-xs transition-colors duration-150 hover:bg-background/20"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Jelajah Area — adapted from gallery45 compact editorial strip */}
      <section className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 py-4 sm:px-6 lg:px-8">
          <span className="mr-1 text-xs font-medium tracking-wider uppercase text-muted-foreground">
            Area populer
          </span>
          {MALANG_AREAS.map((area) => (
            <Link
              key={area.label}
              href={`/search?q=${encodeURIComponent(area.query)}`}
              className="rounded-full border bg-background px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors duration-150 hover:border-primary/40 hover:bg-secondary/60"
            >
              {area.label}
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Pilihan Kos — adapted from product-list1 + product-card4 */}
      <section className="mx-auto max-w-6xl space-y-6 px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Pilihan kos di Malang
            </h2>
            <p className="text-sm text-muted-foreground">
              Harga transparan, ketersediaan kamar jelas.
            </p>
          </div>
          <Link
            href="/search"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5 rounded-full")}
          >
            <span>Lihat semua</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {recent.length === 0 ? (
          <div className="rounded-xl border bg-card px-6 py-12 text-center">
            <p className="text-sm font-medium text-foreground">Belum ada kos yang tersedia</p>
            <Link href="/search" className={cn(buttonVariants({ size: "sm" }), "mt-4")}>
              Buka Pencarian
            </Link>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((summary) => (
              <ListingCard key={summary.id} summary={summary} />
            ))}
          </div>
        )}
      </section>

      {/* 4. Cara Kerja — adapted from feature72 (clean border-y editorial 3-column flow) */}
      <section className="border-y bg-card">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="max-w-xl space-y-2">
            <p className="text-xs font-medium tracking-wider uppercase text-primary">Cara kerja</p>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Tiga langkah sampai masuk kamar.
            </h2>
          </div>

          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            <li className="space-y-2 border-t pt-5">
              <Sparkles className="size-5 text-primary" aria-hidden="true" />
              <h3 className="text-base font-semibold text-foreground">1. Cari pakai bahasa sendiri</h3>
              <p className="text-sm text-muted-foreground">
                Tulis area, budget, fasilitas, dan aturan kos — alasan cocok langsung terlihat.
              </p>
            </li>
            <li className="space-y-2 border-t pt-5">
              <CheckCircle2 className="size-5 text-primary" aria-hidden="true" />
              <h3 className="text-base font-semibold text-foreground">2. Ajukan &amp; tunggu pemilik</h3>
              <p className="text-sm text-muted-foreground">
                Setelah pemilik setuju, kamar langsung dikunci sementara agar tidak bentrok.
              </p>
            </li>
            <li className="space-y-2 border-t pt-5">
              <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
              <h3 className="text-base font-semibold text-foreground">3. Bayar ditahan &amp; check-in</h3>
              <p className="text-sm text-muted-foreground">
                Survei dulu pakai kode kehadiran atau langsung masuk dengan riwayat tercatat.
              </p>
            </li>
          </ol>
        </div>
      </section>

      {/* 5. CTA Pemilik — adapted from cta10 (calm horizontal accent banner) */}
      <section className="mx-auto max-w-6xl px-4 pt-14 sm:px-6 lg:px-8 lg:pt-20">
        <div className="flex flex-col justify-between gap-6 rounded-xl bg-accent p-8 md:flex-row md:items-center lg:p-12">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Punya kos di Malang?
            </h2>
            <p className="text-sm text-muted-foreground sm:text-base">
              Kelola kamar, ketersediaan, dan pengajuan sewa di satu dashboard.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link href="/owner/dashboard" className={buttonVariants({ size: "lg" })}>
              Mulai Kelola
            </Link>
            <Link href="/demo" className={buttonVariants({ variant: "outline", size: "lg" })}>
              Ganti Akun
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
