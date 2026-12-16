import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center gap-4 px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">
        Demo Investor
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">Platform Kos Pelajar</h1>
      <p className="max-w-xl text-muted-foreground">
        Fondasi aplikasi (Slice 0). Pencarian, listing, dan booking akan dibangun pada slice
        berikutnya.
      </p>
      <div>
        <Link href="/demo" className={buttonVariants({ size: "lg" })}>
          Buka Pemilih Persona Demo
        </Link>
      </div>
    </main>
  );
}
