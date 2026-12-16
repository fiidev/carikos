import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createListingAction } from "@/app/actions/listings";
import { FlashMessage } from "@/components/flash-message";
import { ListingForm } from "@/components/listing-form";
import { firstParam } from "@/lib/action-utils";
import { requirePageActor } from "@/server/session";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Tambah Kos Baru",
};

export default async function NewListingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[] }>;
}) {
  await requirePageActor(["OWNER"], "/owner/listings/new");
  const params = await searchParams;

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="text-xs">
        <Link
          href="/owner/listings"
          className="inline-flex items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          <span>Kembali ke Properti &amp; Kamar</span>
        </Link>
      </div>

      <header className="space-y-1 border-b pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Tambah Kos Baru</h1>
        <p className="text-sm text-muted-foreground">
          Isi detail properti dengan jujur. Properti langsung aktif dan dapat dipesan setelah kamu
          menambahkan minimal satu kamar berstatus Tersedia.
        </p>
      </header>

      <FlashMessage error={firstParam(params.error)} notice={firstParam(params.notice)} />

      <section className="rounded-xl border bg-card p-6">
        <ListingForm
          action={createListingAction}
          submitLabel="Simpan Properti"
          redirectTo="/owner/listings/new"
          includeInitialRoom
        />
      </section>
    </main>
  );
}
