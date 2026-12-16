import type { ListingSource } from "@/server/db/schema";

export type DemoPropertyMedia = {
  primary: string;
  secondary: string;
  alt: string;
};

const FICTIONAL_MEDIA_BY_SLUG: Record<string, DemoPropertyMedia> = {
  "kos-01-melati-putra": {
    primary: "/images/demo-kos/room-bright-ac.jpg",
    secondary: "/images/demo-kos/exterior-courtyard.jpg",
    alt: "Kamar kos putra dengan AC dan meja belajar di Malang",
  },
  "kos-02-kenanga-putra": {
    primary: "/images/demo-kos/room-compact-cozy.jpg",
    secondary: "/images/demo-kos/exterior-courtyard.jpg",
    alt: "Kamar kos pelajar rapi dengan cahaya alami",
  },
  "kos-03-anggrek-putra": {
    primary: "/images/demo-kos/room-bright-ac.jpg",
    secondary: "/images/demo-kos/room-compact-cozy.jpg",
    alt: "Kamar kos putra ber-AC dan meja kerja",
  },
  "kos-04-dahlia-putri": {
    primary: "/images/demo-kos/room-warm-minimal.jpg",
    secondary: "/images/demo-kos/exterior-courtyard.jpg",
    alt: "Kamar kos putri minimalis dengan cahaya pagi",
  },
  "kos-05-bougenville-campur": {
    primary: "/images/demo-kos/room-warm-minimal.jpg",
    secondary: "/images/demo-kos/room-bright-ac.jpg",
    alt: "Kamar kos campur modern di Lowokwaru",
  },
  "kos-06-kamboja-putra": {
    primary: "/images/demo-kos/room-compact-cozy.jpg",
    secondary: "/images/demo-kos/exterior-courtyard.jpg",
    alt: "Kamar kos pelajar nyaman dengan jendela taman",
  },
  "kos-07-cempaka-putra": {
    primary: "/images/demo-kos/exterior-courtyard.jpg",
    secondary: "/images/demo-kos/room-bright-ac.jpg",
    alt: "Lingkungan kos dua lantai di Malang",
  },
  "kos-08-flamboyan-putra": {
    primary: "/images/demo-kos/room-compact-cozy.jpg",
    secondary: "/images/demo-kos/room-warm-minimal.jpg",
    alt: "Kamar kos pelajar dengan rak dinding rapi",
  },
};

/**
 * Returns local curated imagery only for CariKos seeded listings.
 * Publicly imported listings and owner listings without uploaded photos return null.
 */
export function getDemoPropertyMedia(slug: string, source: ListingSource): DemoPropertyMedia | null {
  if (source !== "FICTIONAL_SEED") {
    return null;
  }
  return (
    FICTIONAL_MEDIA_BY_SLUG[slug] ?? {
      primary: "/images/demo-kos/room-bright-ac.jpg",
      secondary: "/images/demo-kos/exterior-courtyard.jpg",
      alt: "Kamar kos pelajar CariKos Malang",
    }
  );
}
