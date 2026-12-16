export type KnownPlace = {
  placeId: string;
  name: string;
  aliases: readonly string[];
  area: string | null;
  city: string;
  // Coordinates are deliberately absent: no coordinate has been verified for the demo.
  coordinates: null;
  fictional: boolean;
};

// Places are directory labels only. No coordinates are invented here.
export const KNOWN_PLACES: readonly KnownPlace[] = [
  {
    placeId: "smk-telkom-malang",
    name: "SMK Telkom Malang",
    aliases: ["smk telkom malang", "smk telkom", "telkom malang"],
    area: null,
    city: "Malang",
    coordinates: null,
    fictional: false,
  },
  {
    placeId: "kampus-demo-malang",
    name: "Kampus Demo Malang",
    aliases: ["kampus demo malang", "kampus demo"],
    area: "Lowokwaru",
    city: "Malang",
    coordinates: null,
    fictional: true,
  },
  {
    placeId: "sma-demo-malang",
    name: "SMA Demo Malang",
    aliases: ["sma demo malang", "sma demo"],
    area: "Lowokwaru",
    city: "Malang",
    coordinates: null,
    fictional: true,
  },
  {
    placeId: "polinema",
    name: "Politeknik Negeri Malang",
    aliases: ["politeknik negeri malang", "polinema"],
    area: null,
    city: "Malang",
    coordinates: null,
    fictional: false,
  },
  {
    placeId: "universitas-brawijaya",
    name: "Universitas Brawijaya",
    aliases: ["universitas brawijaya", "univ brawijaya", "kampus ub", "ub malang", "ub"],
    area: null,
    city: "Malang",
    coordinates: null,
    fictional: false,
  },
  {
    placeId: "universitas-negeri-malang",
    name: "Universitas Negeri Malang",
    aliases: ["universitas negeri malang", "univ negeri malang", "um malang", "kampus um", "um"],
    area: null,
    city: "Malang",
    coordinates: null,
    fictional: false,
  },
  {
    placeId: "uin-maliki-malang",
    name: "UIN Maliki Malang",
    aliases: ["uin maliki malang", "uin maliki", "uin malang", "uin"],
    area: null,
    city: "Malang",
    coordinates: null,
    fictional: false,
  },
];

export const KNOWN_MALANG_AREAS: readonly { label: string; aliases: readonly string[] }[] = [
  { label: "Klojen", aliases: ["klojen"] },
  { label: "Lowokwaru", aliases: ["lowokwaru"] },
  { label: "Blimbing", aliases: ["blimbing"] },
  { label: "Kedungkandang", aliases: ["kedungkandang", "kendungkandang"] },
  { label: "Sukun", aliases: ["sukun"] },
  { label: "Malang", aliases: ["malang", "kota malang"] },
];

export function findKnownPlaceByAlias(text: string): KnownPlace | null {
  const lower = text.toLowerCase();
  let best: { place: KnownPlace; length: number } | null = null;
  for (const place of KNOWN_PLACES) {
    for (const alias of [...place.aliases, place.name].map((item) => item.toLowerCase())) {
      const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(alias)}([^a-z0-9]|$)`);
      if (pattern.test(lower) && (!best || alias.length > best.length)) {
        best = { place, length: alias.length };
      }
    }
  }
  return best?.place ?? null;
}

export function findKnownPlaceById(placeId: string): KnownPlace | null {
  return KNOWN_PLACES.find((place) => place.placeId === placeId) ?? null;
}

export function findKnownArea(text: string): { label: string } | null {
  const lower = text.toLowerCase();
  let best: { label: string; length: number } | null = null;
  for (const area of KNOWN_MALANG_AREAS) {
    for (const alias of area.aliases) {
      const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegExp(alias)}([^a-z0-9]|$)`);
      if (pattern.test(lower) && (!best || alias.length > best.length)) {
        best = { label: area.label, length: alias.length };
      }
    }
  }
  return best ? { label: best.label } : null;
}

export function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
