"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto max-w-2xl space-y-4 px-6 py-16">
      <p className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Kesalahan</p>
      <h1 className="text-2xl font-semibold tracking-tight">Terjadi kesalahan saat memuat halaman</h1>
      <p className="text-sm text-muted-foreground">
        Coba muat ulang halaman. Jika masalah berlanjut, hubungi pengelola platform.
      </p>
      <Button onClick={reset}>Coba lagi</Button>
    </main>
  );
}
