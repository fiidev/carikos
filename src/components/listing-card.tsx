import Link from "next/link";
import { ArrowUpRight, Check, HelpCircle, Home, MapPin, Sparkles, X } from "lucide-react";
import { amenityLabel } from "@/domain/amenities";
import type { ListingMatch, MatchReason } from "@/domain/search/matching";
import { getDemoPropertyMedia } from "@/lib/demo-media";
import {
  BATHROOM_LABELS,
  CURFEW_LABELS,
  GENDER_LABELS,
  PLACE_LABELS,
  cleanDisplayText,
  formatRupiah,
} from "@/lib/format";
import type { ListingSummary } from "@/server/repositories/listings";
import { cn } from "cn";

function shortReasonLabel(reason: MatchReason): string {
  if (reason.key.startsWith("amenity:")) {
    return amenityLabel(reason.key.slice("amenity:".length));
  }
  switch (reason.key) {
    case "genderPolicy":
      if (reason.state === "UNKNOWN") return "Gender";
      if (reason.label.includes("putra")) return "Putra";
      if (reason.label.includes("putri")) return "Putri";
      if (reason.label.includes("campur")) return "Campur";
      return "Gender";
    case "maxMonthlyPrice":
      return reason.state === "MATCH"
        ? "Masuk budget"
        : reason.state === "MISMATCH"
          ? "Di atas budget"
          : "Harga";
    case "bathroomType":
      if (reason.state === "UNKNOWN") return "Kamar mandi";
      return reason.label.includes("dalam") ? "KM dalam" : "KM luar";
    case "curfewPolicy":
    case "soft:NO_CURFEW":
      if (reason.state === "UNKNOWN") return "Jam malam";
      return reason.state === "MATCH" ? "Bebas jam malam" : "Ada jam malam";
    case "ownerLivesOnSite":
    case "soft:OWNER_NOT_ON_SITE":
      if (reason.state === "UNKNOWN") return "Info pemilik";
      return reason.label.includes("tidak tinggal") ? "Pisah pemilik" : "Gabung pemilik";
    case "availableFrom":
      return reason.state === "MATCH" ? "Tersedia sesuai tanggal" : "Jadwal masuk";
    case "soft:NEAR_PLACE":
      return reason.state === "MATCH" ? "Dekat lokasi" : "Jarak lokasi";
    case "soft:GUEST_FRIENDLY":
      return reason.state === "MATCH" ? "Tamu boleh" : "Aturan tamu";
    case "soft:SPACIOUS_ROOM":
      return reason.state === "MATCH" ? "Kamar luas" : "Luas kamar";
    case "soft:QUIET_AREA":
      return "Suasana area";
    default:
      return reason.label.replace(/\.$/, "");
  }
}

/**
 * Clean, zero-truncation match summary for listing cards.
 * Groups matched items and unknown/confirmation items cleanly without repeating verbose sentences.
 */
export function MatchReasons({ match, showSoft = true }: { match: ListingMatch; showSoft?: boolean }) {
  const reasons = showSoft ? match.reasons : match.hardReasons;
  if (reasons.length === 0) return null;

  const matched = [
    ...new Set(reasons.filter((r) => r.state === "MATCH").map(shortReasonLabel)),
  ];
  const unknown = [
    ...new Set(reasons.filter((r) => r.state === "UNKNOWN").map(shortReasonLabel)),
  ];
  const mismatched = [
    ...new Set(reasons.filter((r) => r.state === "MISMATCH").map(shortReasonLabel)),
  ];

  const fullTooltip = reasons.map((r) => r.label).join(" • ");

  return (
    <div title={fullTooltip} className="space-y-1.5 rounded-lg bg-muted/50 px-3 py-2 text-xs">
      {matched.length > 0 ? (
        <p className="flex items-start gap-1.5 leading-snug text-emerald-800 dark:text-emerald-300">
          <Check className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="line-clamp-1 font-medium">
            {matched.slice(0, 4).join(" · ")}
            {matched.length > 4 ? ` +${matched.length - 4}` : ""}
          </span>
        </p>
      ) : null}

      {unknown.length > 0 ? (
        <p className="flex items-start gap-1.5 leading-snug text-amber-800 dark:text-amber-300">
          <HelpCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="line-clamp-1">
            Perlu konfirmasi: <span className="font-medium">{unknown.slice(0, 3).join(", ")}</span>
            {unknown.length > 3 ? ` +${unknown.length - 3}` : ""}
          </span>
        </p>
      ) : null}

      {mismatched.length > 0 ? (
        <p className="flex items-start gap-1.5 leading-snug text-destructive">
          <X className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span className="line-clamp-1 font-medium">{mismatched.slice(0, 2).join(" · ")}</span>
        </p>
      ) : null}
    </div>
  );
}

/**
 * Editorial proptech ListingCard (Airbnb × Rukita × shadcnblocks product-card2/5):
 * Edge-to-edge media, crisp typography, zero duplicate "Belum diketahui", clean match summary.
 */
export function ListingCard({
  summary,
  match,
  showSoft = true,
}: {
  summary: ListingSummary;
  match?: ListingMatch | null;
  showSoft?: boolean;
}) {
  const isImported = summary.source.startsWith("IMPORTED_");
  const bookable = summary.ownerId !== null && summary.availableRoomCount > 0;
  const media = getDemoPropertyMedia(summary.slug, summary.source);
  const title = cleanDisplayText(summary.title);

  // Only show genuinely known specs — never duplicate bathroom or print "Belum diketahui"
  const specs: string[] = [];
  if (summary.bathroomType !== "UNKNOWN") specs.push(BATHROOM_LABELS[summary.bathroomType]);
  if (summary.curfewPolicy !== "UNKNOWN") specs.push(CURFEW_LABELS[summary.curfewPolicy]);
  const filteredAmenities = summary.amenities.filter(
    (key) => key !== "PRIVATE_BATHROOM" && key !== "SHARED_BATHROOM",
  );
  for (const key of filteredAmenities.slice(0, 3)) {
    specs.push(amenityLabel(key));
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border bg-card transition-colors duration-150 hover:border-foreground/25">
      {/* Edge-to-edge 16:10 photo header */}
      <Link
        href={`/kos/${summary.slug}`}
        className="relative block aspect-[16/10] w-full overflow-hidden bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        {media ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={media.primary}
            alt={media.alt}
            className="size-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transform-none"
          />
        ) : (
          <div className="flex size-full flex-col justify-end bg-gradient-to-br from-secondary/75 via-muted/60 to-background p-4">
            {isImported ? (
              <span className="absolute right-3 bottom-3 rounded-full border bg-card/90 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                Referensi publik
              </span>
            ) : null}
            <div className="space-y-1">
              <span className="inline-flex size-7 items-center justify-center rounded-md border bg-card/85 text-primary/70">
                <Home className="size-3.5" aria-hidden="true" />
              </span>
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {summary.areaName}, {summary.city}
              </p>
              <p className="text-xs text-muted-foreground/85">Foto properti belum diunggah</p>
            </div>
          </div>
        )}

        {/* Floating top badges — clean, max 2 */}
        <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
          {summary.genderPolicy !== "UNKNOWN" ? (
            <span className="rounded-full bg-card/95 px-2.5 py-1 text-[11px] font-semibold text-foreground backdrop-blur-sm">
              {GENDER_LABELS[summary.genderPolicy]}
            </span>
          ) : (
            <span />
          )}

          {match && match.knownPreferenceCount > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground tabular-nums">
              <Sparkles className="size-3" aria-hidden="true" />
              {match.preferenceScore}% cocok
            </span>
          ) : null}
        </div>
      </Link>

      {/* Card Body */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="space-y-1.5">
          {/* Location + availability row */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <p className="flex min-w-0 items-center gap-1 text-muted-foreground">
              <MapPin className="size-3.5 shrink-0 text-primary/80" aria-hidden="true" />
              <span className="truncate">
                {summary.areaName}
                {summary.placeId
                  ? ` · ${PLACE_LABELS[summary.placeId] ?? summary.placeId}`
                  : `, ${summary.city}`}
              </span>
            </p>
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 font-medium",
                bookable ? "text-primary" : "text-muted-foreground",
              )}
            >
              {bookable ? (
                <>
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                  {summary.availableRoomCount} kamar
                </>
              ) : isImported ? (
                "Referensi"
              ) : (
                "Penuh"
              )}
            </span>
          </div>

          {/* Property Title */}
          <h3 className="line-clamp-1 text-base font-semibold tracking-tight text-foreground">
            <Link
              href={`/kos/${summary.slug}`}
              className="hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
            >
              {title}
            </Link>
          </h3>

          {/* Clean known specs (hidden when empty) */}
          {specs.length > 0 ? (
            <p className="truncate text-xs text-muted-foreground">{specs.join(" · ")}</p>
          ) : (
            <p className="truncate text-xs text-muted-foreground/80">
              Detail fasilitas tersedia di halaman kos
            </p>
          )}
        </div>

        {/* Crisp match explanation box */}
        {match ? <MatchReasons match={match} showSoft={showSoft} /> : null}

        {/* Prominent price footer */}
        <div className="mt-auto flex items-end justify-between gap-2 border-t pt-3">
          <div>
            {summary.minMonthlyPrice !== null ? (
              <p className="text-lg font-bold tracking-tight tabular-nums text-foreground">
                {formatRupiah(summary.minMonthlyPrice)}
                <span className="text-xs font-normal text-muted-foreground"> /bln</span>
              </p>
            ) : (
              <p className="text-sm font-medium text-muted-foreground">Harga belum tersedia</p>
            )}
          </div>

          <Link
            href={`/kos/${summary.slug}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-foreground/80 transition-colors group-hover:text-primary"
          >
            <span>Detail</span>
            <ArrowUpRight className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
