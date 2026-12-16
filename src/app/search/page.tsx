import Link from "next/link";
import { AlertTriangle, HelpCircle, Search, SlidersHorizontal, X } from "lucide-react";
import { ListingCard } from "@/components/listing-card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { AMENITIES, amenityLabel, type AmenityDefinition } from "@/domain/amenities";
import { SEARCH_MAX_QUERY_LENGTH } from "@/domain/config";
import { KNOWN_PLACES } from "@/domain/places";
import { buildManualParsedSearch, parseSearchQuery } from "@/domain/search/parser";
import { emptyParsedSearch, type ParsedSearch } from "@/domain/search/schema";
import { firstParam } from "@/lib/action-utils";
import { BATHROOM_LABELS, CURFEW_LABELS, GENDER_LABELS } from "@/lib/format";
import { manualSearchParamsSchema, searchQueryParamSchema } from "@/lib/validation/marketplace";
import { searchListings, type SearchResults } from "@/server/services/search";
import { cn } from "cn";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Cari Kos Malang",
};

type SearchParams = Record<string, string | string[] | undefined>;

const QUICK_FILTERS = [
  { label: "Putra", href: "/search?manual=1&gender=MALE_ONLY" },
  { label: "Putri", href: "/search?manual=1&gender=FEMALE_ONLY" },
  { label: "Campur", href: "/search?manual=1&gender=MIXED" },
  { label: "Maks Rp1,2 jt", href: "/search?manual=1&max=1200000" },
  { label: "K. mandi dalam", href: "/search?manual=1&bathroom=PRIVATE" },
  { label: "Wi-Fi & AC", href: "/search?manual=1&amenities=WIFI%2CAC" },
  { label: "Dekat SMK Telkom", href: "/search?q=kos+dekat+SMK+Telkom+Malang" },
];

const SOFT_OPTIONS: Array<{ key: NonNullable<ParsedSearch["soft"]>[number]["key"]; label: string }> = [
  { key: "NO_CURFEW", label: "Tanpa jam malam" },
  { key: "OWNER_NOT_ON_SITE", label: "Tidak gabung pemilik" },
  { key: "SPACIOUS_ROOM", label: "Kamar luas" },
  { key: "GUEST_FRIENDLY", label: "Ramah tamu" },
  { key: "QUIET_AREA", label: "Area tenang" },
  { key: "NEAR_PLACE", label: "Dekat lokasi" },
];

const SOFT_LABEL_MAP: Record<string, string> = Object.fromEntries(
  SOFT_OPTIONS.map((item) => [item.key, item.label]),
);

const AMENITY_ALIASES: Record<string, string> = Object.fromEntries(
  AMENITIES.flatMap((item: AmenityDefinition) => [
    [item.key.toLowerCase(), item.key],
    [item.label.toLowerCase(), item.key],
    ...item.aliases.map((alias) => [alias.toLowerCase(), item.key] as const),
  ]),
);

function parseAmenityList(raw: string): string[] {
  const keys = raw
    .split(",")
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part !== "")
    .map((part) => AMENITY_ALIASES[part] ?? part.toUpperCase());
  return [...new Set(keys)].slice(0, 20);
}

type ManualValues = {
  loc: string;
  gender: string;
  max: string;
  amenities: string;
  bathroom: string;
  curfew: string;
  ownerOnSite: string;
  availableFrom: string;
  soft: string;
};

function allValues(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

function resolveSearchParams(params: SearchParams):
  | { kind: "parsed"; parsed: ParsedSearch; source: "natural" | "manual" | "default"; query: string; manual: ManualValues }
  | { kind: "error"; message: string } {
  const q = firstParam(params.q)?.trim() ?? "";
  const manualFlag = firstParam(params.manual);
  const manualKeys = ["loc", "gender", "max", "amenities", "bathroom", "curfew", "ownerOnSite", "availableFrom", "soft"];
  const hasManualParams = manualKeys.some((key) => firstParam(params[key]) !== undefined);
  const emptyManual: ManualValues = {
    loc: "",
    gender: "",
    max: "",
    amenities: "",
    bathroom: "",
    curfew: "",
    ownerOnSite: "",
    availableFrom: "",
    soft: "",
  };

  if (manualFlag === "1" || (hasManualParams && q === "")) {
    const manualParsed = manualSearchParamsSchema.safeParse({
      loc: firstParam(params.loc) ?? "",
      gender: firstParam(params.gender) ?? "",
      max: firstParam(params.max) ?? "",
      amenities: firstParam(params.amenities) ?? "",
      bathroom: firstParam(params.bathroom) ?? "",
      curfew: firstParam(params.curfew) ?? "",
      ownerOnSite: firstParam(params.ownerOnSite) ?? "",
      availableFrom: firstParam(params.availableFrom) ?? "",
      soft: allValues(params.soft).join(","),
    });
    if (!manualParsed.success) {
      return {
        kind: "error",
        message: "Filter belum valid. Periksa nominal harga atau tanggal lalu coba lagi.",
      };
    }
    const values = manualParsed.data;
    const softKeys = values.soft
      .split(",")
      .map((key) => key.trim())
      .filter((key): key is (typeof SOFT_OPTIONS)[number]["key"] => SOFT_OPTIONS.some((item) => item.key === key));
    const parsed = buildManualParsedSearch({
      locationQuery: values.loc,
      genderPolicy: values.gender === "" ? null : values.gender,
      maxMonthlyPrice: values.max,
      requiredAmenities: parseAmenityList(values.amenities),
      bathroomType: values.bathroom === "" ? null : values.bathroom,
      hardCurfew: values.curfew === "" ? null : values.curfew,
      hardOwnerLivesOnSite: values.ownerOnSite === "" ? null : values.ownerOnSite === "true",
      availableFrom: values.availableFrom === "" ? null : values.availableFrom,
      softKeys,
    });
    return {
      kind: "parsed",
      parsed,
      source: "manual",
      query: "",
      manual: {
        loc: values.loc,
        gender: values.gender,
        max: values.max === null ? "" : String(values.max),
        amenities: (values.amenities === "" ? [] : parseAmenityList(values.amenities)).join(", "),
        bathroom: values.bathroom,
        curfew: values.curfew,
        ownerOnSite: values.ownerOnSite,
        availableFrom: values.availableFrom,
        soft: softKeys.join(","),
      },
    };
  }

  if (q !== "") {
    const parsedInput = searchQueryParamSchema.safeParse(q);
    if (!parsedInput.success) {
      return {
        kind: "error",
        message: `Pencarian terlalu panjang (maksimal ${SEARCH_MAX_QUERY_LENGTH} karakter).`,
      };
    }
    const parsed = parseSearchQuery(parsedInput.data);
    return {
      kind: "parsed",
      parsed,
      source: "natural",
      query: q,
      manual: {
        loc: parsed.location.query ?? "",
        gender: parsed.hard.genderPolicy ?? "",
        max: parsed.hard.maxMonthlyPrice === null ? "" : String(parsed.hard.maxMonthlyPrice),
        amenities: parsed.hard.requiredAmenities.join(", "),
        bathroom: parsed.hard.bathroomType ?? "",
        curfew: parsed.hard.curfewPolicy ?? "",
        ownerOnSite:
          parsed.hard.ownerLivesOnSite === null ? "" : parsed.hard.ownerLivesOnSite ? "true" : "false",
        availableFrom: parsed.hard.availableFrom ?? "",
        soft: parsed.soft.map((item) => item.key).join(","),
      },
    };
  }

  return { kind: "parsed", parsed: emptyParsedSearch(), source: "default", query: "", manual: emptyManual };
}

function buildPageHref(params: SearchParams, page: number): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const first = firstParam(value);
    if (first !== undefined && key !== "page") {
      search.set(key, first);
    }
  }
  search.set("page", String(page));
  return `/search?${search.toString()}`;
}

function activeHardChips(parsed: ParsedSearch): string[] {
  const items: string[] = [];
  if (parsed.location.query) {
    items.push(
      parsed.location.placeId
        ? `Dekat ${KNOWN_PLACES.find((p) => p.placeId === parsed.location.placeId)?.name ?? parsed.location.query}`
        : parsed.location.query,
    );
  }
  if (parsed.hard.genderPolicy) items.push(`Kos ${GENDER_LABELS[parsed.hard.genderPolicy]}`);
  if (parsed.hard.maxMonthlyPrice !== null) {
    items.push(`Maks Rp${parsed.hard.maxMonthlyPrice.toLocaleString("id-ID")}/bln`);
  }
  if (parsed.hard.requiredAmenities.length > 0) {
    items.push(parsed.hard.requiredAmenities.map(amenityLabel).join(" + "));
  }
  if (parsed.hard.bathroomType) items.push(BATHROOM_LABELS[parsed.hard.bathroomType]);
  if (parsed.hard.curfewPolicy) items.push(CURFEW_LABELS[parsed.hard.curfewPolicy]);
  if (parsed.hard.ownerLivesOnSite !== null) {
    items.push(parsed.hard.ownerLivesOnSite ? "Pemilik di lokasi" : "Tidak gabung pemilik");
  }
  if (parsed.hard.availableFrom) items.push(`Mulai ${parsed.hard.availableFrom}`);
  return items;
}

export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const resolved = resolveSearchParams(params);
  const pageRaw = Number(firstParam(params.page) ?? "1");
  const requestedPage = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  if (resolved.kind === "error") {
    return (
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Cari Kos</h1>
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive"
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div className="space-y-3">
            <p>{resolved.message}</p>
            <Link href="/search" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Reset pencarian
            </Link>
          </div>
        </div>
      </main>
    );
  }

  let results: SearchResults;
  try {
    results = await searchListings({ parsedQuery: resolved.parsed, page: requestedPage });
  } catch (error) {
    console.error(error);
    return (
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-semibold tracking-tight">Cari Kos</h1>
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
          Pencarian sedang terkendala. Muat ulang halaman lalu coba lagi.
        </p>
      </main>
    );
  }

  const { parsed, manual, source, query } = resolved;
  const hardChips = activeHardChips(parsed);
  const hasAnyFilter = source !== "default";

  return (
    <main>
      {/* Slim Search & Filter Header */}
      <section className="border-b bg-card">
        <div className="mx-auto max-w-6xl space-y-3 px-4 py-5 sm:px-6 lg:px-8">
          <form action="/search" method="get" className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                name="q"
                defaultValue={query}
                placeholder="Tulis kebutuhan kosmu, misal: Kos putra dekat SMK Telkom maks 1,2 jt ada wifi & AC"
                aria-label="Kueri pencarian kos"
                className="h-11 rounded-md bg-background pl-10 text-sm"
              />
            </div>
            <button type="submit" className={cn(buttonVariants({ size: "lg" }), "h-11 px-6")}>
              Cari
            </button>
          </form>

          {/* Quick pills + collapsible manual filter */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_FILTERS.map((qf) => (
                <Link
                  key={qf.label}
                  href={qf.href}
                  className="rounded-full border bg-background px-3 py-1 text-xs font-medium text-foreground/85 transition-colors duration-150 hover:border-primary/40 hover:bg-secondary/60"
                >
                  {qf.label}
                </Link>
              ))}
              {hasAnyFilter ? (
                <Link
                  href="/search"
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </Link>
              ) : null}
            </div>

            <details className="w-full sm:w-auto">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-full border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
                <SlidersHorizontal className="size-3.5 text-primary" aria-hidden="true" />
                <span>Filter manual</span>
              </summary>

              <form
                action="/search"
                method="get"
                className="mt-4 grid gap-4 rounded-xl border bg-background p-4 sm:grid-cols-2 lg:grid-cols-4"
              >
                <input type="hidden" name="manual" value="1" />
                <Label>
                  Area / Kampus
                  <Input name="loc" defaultValue={manual.loc} placeholder="Lowokwaru / SMK Telkom" />
                </Label>
                <Label>
                  Jenis kos
                  <Select name="gender" defaultValue={manual.gender}>
                    <option value="">Semua</option>
                    <option value="MALE_ONLY">Putra</option>
                    <option value="FEMALE_ONLY">Putri</option>
                    <option value="MIXED">Campur</option>
                  </Select>
                </Label>
                <Label>
                  Maks. harga / bln
                  <Input name="max" type="number" min={0} step={50000} defaultValue={manual.max} />
                </Label>
                <Label>
                  Fasilitas wajib
                  <Input name="amenities" defaultValue={manual.amenities} placeholder="WIFI, AC" />
                  <FieldHint>Pisahkan koma.</FieldHint>
                </Label>
                <Label>
                  Kamar mandi
                  <Select name="bathroom" defaultValue={manual.bathroom}>
                    <option value="">Semua</option>
                    <option value="PRIVATE">Kamar mandi dalam</option>
                    <option value="SHARED">Kamar mandi luar</option>
                  </Select>
                </Label>
                <Label>
                  Mulai tanggal
                  <Input name="availableFrom" type="date" defaultValue={manual.availableFrom} />
                </Label>
                <Label>
                  Jam malam
                  <Select name="curfew" defaultValue={manual.curfew}>
                    <option value="">Semua</option>
                    <option value="NO_CURFEW">Tanpa jam malam</option>
                    <option value="CURFEW">Ada jam malam</option>
                  </Select>
                </Label>
                <Label>
                  Pemilik di lokasi
                  <Select name="ownerOnSite" defaultValue={manual.ownerOnSite}>
                    <option value="">Semua</option>
                    <option value="false">Tidak gabung pemilik</option>
                    <option value="true">Tinggal bersama pemilik</option>
                  </Select>
                </Label>

                <fieldset className="space-y-1.5 sm:col-span-2 lg:col-span-4">
                  <legend className="text-xs font-medium text-muted-foreground">Preferensi tambahan</legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1">
                    {SOFT_OPTIONS.map((option) => {
                      const selected = manual.soft.split(",").includes(option.key);
                      return (
                        <label key={option.key} className="flex items-center gap-2 text-xs">
                          <input type="checkbox" name="soft" value={option.key} defaultChecked={selected} />
                          <span>{option.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-4">
                  <button type="submit" className={buttonVariants({ size: "sm" })}>
                    Terapkan Filter
                  </button>
                  <Link href="/search" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                    Reset
                  </Link>
                </div>
              </form>
            </details>
          </div>

          {/* 1-line active criteria bar */}
          {hasAnyFilter ? (
            <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
              {hardChips.map((chip) => (
                <Badge key={chip} variant="secondary" className="rounded-full font-medium">
                  {chip}
                </Badge>
              ))}
              {parsed.soft.map((item) => (
                <Badge key={item.key} variant="outline" className="rounded-full text-muted-foreground">
                  {SOFT_LABEL_MAP[item.key] ?? item.key}
                </Badge>
              ))}
            </div>
          ) : null}

          {results.unknownLocationQuery ? (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Area &ldquo;{results.unknownLocationQuery}&rdquo; belum terdaftar. Filter lokasi
              dilewati.
            </p>
          ) : null}
        </div>
      </section>

      {/* Results — product-list1 + product-card4 */}
      <section className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
        {results.eligibleTotal === 0 ? (
          <div className="rounded-xl border bg-card px-6 py-12 text-center">
            <h1 className="text-lg font-semibold text-foreground">
              Belum ada kos yang memenuhi semua syarat
            </h1>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
              Coba longgarkan filter harga atau fasilitas untuk melihat lebih banyak pilihan.
            </p>
            <div className="mt-5">
              <Link href="/search" className={buttonVariants()}>
                Lihat Semua Kos
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-foreground tabular-nums">
                {hasAnyFilter
                  ? `${results.eligibleTotal} kos cocok`
                  : `${results.eligibleTotal} kos di Malang`}
              </h1>
              <p className="text-xs text-muted-foreground tabular-nums">
                Halaman {results.page} dari {results.totalPages}
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {results.eligible.map((item) => (
                <ListingCard key={item.summary.id} summary={item.summary} match={item.match} />
              ))}
            </div>

            {results.totalPages > 1 ? (
              <nav aria-label="Paginasi hasil" className="flex items-center justify-center gap-2 pt-2">
                {results.page > 1 ? (
                  <Link
                    href={buildPageHref(params, results.page - 1)}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Sebelumnya
                  </Link>
                ) : null}
                <span className="px-3 text-xs text-muted-foreground tabular-nums">
                  {results.page} / {results.totalPages}
                </span>
                {results.page < results.totalPages ? (
                  <Link
                    href={buildPageHref(params, results.page + 1)}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Berikutnya
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </div>
        )}

        {results.needsConfirmation.length > 0 ? (
          <div className="space-y-4 border-t pt-8">
            <div className="space-y-1">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground tabular-nums">
                <HelpCircle className="size-4 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                <span>Perlu konfirmasi info ({results.needsConfirmation.length})</span>
              </h2>
              <p className="text-sm text-muted-foreground">
                Sebagian info fasilitas atau aturan kos belum dicantumkan sumber.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {results.needsConfirmation.map((item) => (
                <ListingCard key={item.summary.id} summary={item.summary} match={item.match} />
              ))}
            </div>
          </div>
        ) : null}

        {results.excludedCount > 0 ? (
          <p className="border-t pt-4 text-xs text-muted-foreground tabular-nums">
            {results.excludedCount} kos lain tidak sesuai dengan syarat wajib pencarianmu.
          </p>
        ) : null}
      </section>
    </main>
  );
}
