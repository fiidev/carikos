import { selectPersonaAction } from "@/app/actions/demo-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { UserRole } from "@/server/db/schema";
import { demoClock } from "@/server/clock";
import { readDemoPersonaId } from "@/server/demo-session";
import { listDemoPersonas } from "@/server/services/demo-personas";

export const dynamic = "force-dynamic";

const ROLE_LABELS: Record<UserRole, string> = {
  TENANT: "Pencari",
  OWNER: "Pemilik",
  ADMIN: "Admin",
  GUARDIAN: "Wali",
};

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Input persona tidak valid.",
  not_found: "Persona tidak ditemukan. Jalankan pnpm db:seed.",
};

function formatJakartaTime(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "full",
    timeStyle: "long",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const activeId = await readDemoPersonaId();
  const personas = await listDemoPersonas();
  const now = await demoClock.now();
  const { error } = await searchParams;
  const errorMessage = typeof error === "string" ? ERROR_MESSAGES[error] : undefined;
  const activePersona = activeId
    ? (personas.find((persona) => persona.id === activeId) ?? null)
    : null;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-10">
      <header className="space-y-2">
        <Badge variant="secondary">Demo</Badge>
        <h1 className="text-3xl font-semibold tracking-tight">Pemilih Persona</h1>
        <p className="max-w-2xl text-muted-foreground">
          Pilih siapa yang sedang bertindak di demo. Ini bukan autentikasi produksi; ID
          persona disimpan di cookie sesi demo dan selalu divalidasi ulang di server.
        </p>
      </header>

      {errorMessage ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {errorMessage}
        </p>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>Persona aktif</CardDescription>
            <CardTitle>
              {activePersona
                ? `${activePersona.displayName} — ${ROLE_LABELS[activePersona.role]}`
                : "Belum ada persona aktif"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            {activePersona
              ? "Persona ini dipakai sebagai aktor pada server untuk aksi demo berikutnya."
              : "Pilih salah satu persona di bawah untuk memulai alur demo."}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Jam demo (Asia/Jakarta)</CardDescription>
            <CardTitle>{formatJakartaTime(now)}</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Dibaca dari tabel singleton <code>demo_clock</code> lewat <code>clock.now()</code>.
          </CardContent>
        </Card>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Persona tersedia</h2>
          <p className="text-sm text-muted-foreground">
            Lima persona fiktif untuk demo lokal.
          </p>
        </div>

        {personas.length === 0 ? (
          <p className="rounded-lg border px-4 py-3 text-sm text-muted-foreground">
            Belum ada persona di database. Jalankan <code>pnpm db:seed</code>.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {personas.map((persona) => {
              const isActive = persona.id === activePersona?.id;
              return (
                <Card key={persona.id} className={isActive ? "border-primary" : undefined}>
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle>{persona.displayName}</CardTitle>
                      <Badge variant={isActive ? "default" : "secondary"}>
                        {ROLE_LABELS[persona.role]}
                      </Badge>
                    </div>
                    <CardDescription>{persona.email ?? "Tanpa email demo"}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-1 text-sm text-muted-foreground">
                    {persona.tenant ? (
                      <>
                        <p>Tanggal lahir: {persona.tenant.dateOfBirth}</p>
                        {persona.tenant.schoolName ? (
                          <p>Sekolah/kampus: {persona.tenant.schoolName}</p>
                        ) : null}
                        {persona.tenant.guardianName ? (
                          <p>Wali terhubung: {persona.tenant.guardianName}</p>
                        ) : null}
                      </>
                    ) : null}
                    {persona.owner ? (
                      <>
                        <p>Status verifikasi seed: {persona.owner.verificationStatus}</p>
                        <p>
                          Rekening dummy: {persona.owner.bankAccountName}
                          {persona.owner.bankName ? ` (${persona.owner.bankName})` : ""}
                        </p>
                      </>
                    ) : null}
                  </CardContent>
                  <CardFooter>
                    <form action={selectPersonaAction} className="w-full">
                      <input type="hidden" name="personaId" value={persona.id} />
                      <Button
                        type="submit"
                        variant={isActive ? "secondary" : "default"}
                        className="w-full"
                        disabled={isActive}
                      >
                        {isActive ? "Sedang aktif" : "Gunakan persona"}
                      </Button>
                    </form>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
