import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">Halaman tidak ditemukan</h1>
      <p className="text-sm text-muted-foreground">
        Alamat yang kamu buka tidak ada, atau data sudah tidak aktif.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href="/" className={buttonVariants()}>
          Ke beranda
        </Link>
        <Link href="/search" className={buttonVariants({ variant: "outline" })}>
          Cari kos
        </Link>
      </div>
    </main>
  );
}
