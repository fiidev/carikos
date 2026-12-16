import Link from "next/link";
import { Clock, UserCheck } from "lucide-react";
import { clearPersonaAction, selectPersonaAction } from "@/app/actions/demo-session";
import { FlashMessage } from "@/components/flash-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { firstParam } from "@/lib/action-utils";
import { ROLE_LABELS, VERIFICATION_LABELS } from "@/lib/format";
import { safeInternalPath } from "@/lib/validation/marketplace";
import { demoClock } from "@/server/clock";
import { readDemoPersonaId } from "@/server/demo-session";
import { listDemoPersonas } from "@/server/services/demo-personas";
import { cn } from "cn";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Pilih Akun",
};

function formatJakartaTime(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[]; notice?: string | string[]; next?: string | string[] }>;
}) {
  const [activeId, personas, now, params] = await Promise.all([
    readDemoPersonaId(),
    listDemoPersonas(),
    demoClock.now(),
    searchParams,
  ]);
  const error = firstParam(params.error);
  const notice = firstParam(params.notice);
  const nextPath = safeInternalPath(firstParam(params.next), "");
  const activePersona = activeId
    ? (personas.find((persona) => persona.id === activeId) ?? null)
    : null;

  const groups = [
    {
      title: "Pencari Kos",
      subtitle: "Cari kos, ajukan sewa, jadwalkan survei, dan check-in.",
      items: personas.filter((p) => p.role === "TENANT"),
    },
    {
      title: "Pemilik Kos",
      subtitle: "Kelola properti & kamar, tanggapi booking, dan verifikasi survei.",
      items: personas.filter((p) => p.role === "OWNER"),
    },
    {
      title: "Wali & Admin",
      subtitle: "Persetujuan wali untuk pelajar <18 tahun serta moderasi & sengketa.",
      items: personas.filter((p) => p.role === "GUARDIAN" || p.role === "ADMIN"),
    },
  ];

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      <header className="space-y-1.5 border-b pb-5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          Pilih Akun
        </h1>
        <p className="max-w-xl text-sm text-muted-foreground">
          Berpindah peran antara Pencari, Pemilik, Wali, dan Admin untuk mencoba seluruh alur CariKos.
        </p>
        {nextPath ? (
          <p className="text-xs text-muted-foreground">
            Akan diarahkan ke{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">{nextPath}</code>.
          </p>
        ) : null}
      </header>

      <FlashMessage error={error} notice={notice} />

      {/* Compact Active Session & Virtual Clock Bar */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <UserCheck className="size-3.5 text-primary" aria-hidden="true" />
              Akun aktif
            </p>
            <p className="text-base font-semibold text-foreground">
              {activePersona
                ? `${activePersona.displayName} · ${ROLE_LABELS[activePersona.role]}`
                : "Belum memilih akun"}
            </p>
          </div>
          {activePersona ? (
            <form action={clearPersonaAction}>
              <Button type="submit" variant="outline" size="sm">
                Keluar
              </Button>
            </form>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-5">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="size-3.5 text-primary" aria-hidden="true" />
              Waktu sistem (WIB)
            </p>
            <p className="text-base font-semibold tabular-nums text-foreground">
              {formatJakartaTime(now)} WIB
            </p>
          </div>
          <Link
            href="/admin"
            className="text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            Atur di Panel Admin
          </Link>
        </div>
      </section>

      {/* Role-grouped Personas */}
      <div className="space-y-10">
        {groups.map((group) =>
          group.items.length === 0 ? null : (
            <section key={group.title} className="space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-foreground">{group.title}</h2>
                <p className="text-xs text-muted-foreground">{group.subtitle}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((persona) => {
                  const isActive = persona.id === activePersona?.id;
                  return (
                    <div
                      key={persona.id}
                      className={cn(
                        "flex flex-col justify-between gap-4 rounded-xl border bg-card p-5",
                        isActive && "border-primary ring-1 ring-primary/30",
                      )}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-semibold text-foreground">{persona.displayName}</h3>
                            <p className="text-xs text-muted-foreground">
                              {persona.email ?? "—"}
                            </p>
                          </div>
                          <Badge variant={isActive ? "default" : "secondary"}>
                            {ROLE_LABELS[persona.role]}
                          </Badge>
                        </div>

                        <div className="space-y-1 pt-1 text-xs text-muted-foreground">
                          {persona.tenant ? (
                            <>
                              {persona.tenant.schoolName ? <p>{persona.tenant.schoolName}</p> : null}
                              <p>
                                {persona.tenant.guardianName
                                  ? `Di bawah 18 thn · Wali: ${persona.tenant.guardianName}`
                                  : "Penyewa dewasa · Booking langsung ke pemilik"}
                              </p>
                            </>
                          ) : null}
                          {persona.owner ? (
                            <>
                              <p>{VERIFICATION_LABELS[persona.owner.verificationStatus]}</p>
                              <p>
                                Rekening: {persona.owner.bankAccountName}
                                {persona.owner.bankName ? ` (${persona.owner.bankName})` : ""}
                              </p>
                            </>
                          ) : null}
                          {persona.role === "GUARDIAN" ? (
                            <p>Menyetujui atau menolak pengajuan sewa pelajar di bawah 18 tahun.</p>
                          ) : null}
                          {persona.role === "ADMIN" ? (
                            <p>Moderasi properti, sengketa, dan kendali waktu sistem.</p>
                          ) : null}
                        </div>
                      </div>

                      <form action={selectPersonaAction}>
                        <input type="hidden" name="personaId" value={persona.id} />
                        {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
                        <Button
                          type="submit"
                          variant={isActive ? "secondary" : "default"}
                          size="sm"
                          className="w-full"
                        >
                          {isActive
                            ? nextPath
                              ? "Lanjutkan"
                              : "Sedang Aktif"
                            : `Masuk sebagai ${persona.displayName.split(" ")[0]}`}
                        </Button>
                      </form>
                    </div>
                  );
                })}
              </div>
            </section>
          ),
        )}
      </div>
    </main>
  );
}
