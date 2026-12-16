import { Check } from "lucide-react";
import type { BookingStatus } from "@/server/db/schema";
import { cn } from "cn";

const STEPS = [
  { id: "request", label: "Pengajuan", hint: "Menunggu persetujuan" },
  { id: "payment", label: "Pembayaran", hint: "Simulasi ditahan" },
  { id: "prepare", label: "Survei / Siap Masuk", hint: "Konfirmasi kecocokan" },
  { id: "checkin", label: "Check-in & Selesai", hint: "Pelepasan dana" },
] as const;

function stepIndexForStatus(status: BookingStatus): { index: number; halted?: string } {
  switch (status) {
    case "PENDING_GUARDIAN":
    case "PENDING_OWNER":
      return { index: 0 };
    case "PENDING_PAYMENT":
      return { index: 1 };
    case "CONFIRMED":
    case "WAITING_MOVE_IN":
      return { index: 2 };
    case "CHECKED_IN":
      return { index: 3 };
    case "COMPLETED":
      return { index: 4 };
    case "DISPUTED":
      return { index: 3, halted: "Ditahan — sengketa ditinjau admin" };
    case "CANCELLED":
      return { index: 0, halted: "Pengajuan dibatalkan" };
    case "REJECTED":
      return { index: 0, halted: "Ditolak oleh pemilik" };
    case "EXPIRED":
      return { index: 1, halted: "Batas waktu berakhir" };
    case "REFUNDED":
      return { index: 3, halted: "Dana simulasi dikembalikan" };
  }
}

export function BookingStepper({ status }: { status: BookingStatus }) {
  const { index, halted } = stepIndexForStatus(status);

  return (
    <section aria-label="Tahapan booking" className="rounded-xl border bg-card px-4 py-4 sm:px-5">
      <ol className="grid gap-3 sm:grid-cols-4 sm:gap-4">
        {STEPS.map((step, i) => {
          const done = i < index;
          const current = i === index && !halted;
          return (
            <li key={step.id} className="flex items-start gap-2.5">
              <span
                className={cn(
                  "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                  done
                    ? "bg-primary text-primary-foreground"
                    : current
                      ? "border-2 border-primary bg-primary/10 text-primary"
                      : "border border-border bg-muted text-muted-foreground",
                )}
              >
                {done ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              </span>
              <div className="min-w-0">
                <p
                  className={cn(
                    "text-sm font-medium leading-tight",
                    done || current ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {step.label}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{step.hint}</p>
              </div>
            </li>
          );
        })}
      </ol>
      {halted ? (
        <p className="mt-3 border-t pt-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
          Status alur: {halted}
        </p>
      ) : null}
    </section>
  );
}
