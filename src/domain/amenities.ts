export type AmenityCategory = "ROOM" | "BATHROOM" | "BUILDING" | "PARKING" | "BILLS";

export type AmenityDefinition = {
  key: string;
  label: string;
  category: AmenityCategory;
  aliases: readonly string[];
};

// Canonical facility dictionary used by seed, owner forms and the importer.
export const AMENITIES: readonly AmenityDefinition[] = [
  { key: "WIFI", label: "Wi-Fi", category: "ROOM", aliases: ["wifi", "wi-fi", "internet"] },
  { key: "AC", label: "AC", category: "ROOM", aliases: ["ac", "air conditioner"] },
  { key: "BED", label: "Kasur", category: "ROOM", aliases: ["kasur", "springbed", "bed"] },
  { key: "BEDDING", label: "Bantal & guling", category: "ROOM", aliases: ["bantal", "guling"] },
  { key: "WARDROBE", label: "Lemari", category: "ROOM", aliases: ["lemari", "lemari pakaian", "storage"] },
  { key: "DESK", label: "Meja", category: "ROOM", aliases: ["meja", "meja belajar", "meja makan"] },
  { key: "CHAIR", label: "Kursi", category: "ROOM", aliases: ["kursi"] },
  { key: "WINDOW", label: "Jendela", category: "ROOM", aliases: ["jendela"] },
  { key: "TV", label: "TV", category: "ROOM", aliases: ["tv"] },
  { key: "FAN", label: "Kipas angin", category: "ROOM", aliases: ["kipas angin"] },
  { key: "REFRIGERATOR", label: "Kulkas", category: "ROOM", aliases: ["kulkas", "fridge"] },
  { key: "DISPENSER", label: "Dispenser", category: "ROOM", aliases: ["dispenser"] },
  { key: "PRIVATE_BATHROOM", label: "Kamar mandi dalam", category: "BATHROOM", aliases: ["kamar mandi dalam", "km dalam", "k. mandi dalam"] },
  { key: "SHARED_BATHROOM", label: "Kamar mandi luar", category: "BATHROOM", aliases: ["kamar mandi luar", "km luar", "k. mandi luar"] },
  { key: "WATER_HEATER", label: "Air panas", category: "BATHROOM", aliases: ["air panas", "water heater"] },
  { key: "SHOWER", label: "Shower", category: "BATHROOM", aliases: ["shower"] },
  { key: "SITTING_TOILET", label: "Kloset duduk", category: "BATHROOM", aliases: ["kloset duduk"] },
  { key: "SQUAT_TOILET", label: "Kloset jongkok", category: "BATHROOM", aliases: ["kloset jongkok"] },
  { key: "KITCHEN", label: "Dapur", category: "BUILDING", aliases: ["dapur", "kitchen"] },
  { key: "LAUNDRY", label: "Laundry / mesin cuci", category: "BUILDING", aliases: ["laundry", "mesin cuci"] },
  { key: "ACCESS_24H", label: "Akses 24 jam", category: "BUILDING", aliases: ["akses 24 jam"] },
  { key: "SECURITY", label: "Penjaga / keamanan", category: "BUILDING", aliases: ["penjaga", "security", "satpam"] },
  { key: "PARKING", label: "Parkir", category: "PARKING", aliases: ["parkir", "parkiran", "garasi"] },
  { key: "GARAGE", label: "Garasi", category: "PARKING", aliases: ["garasi"] },
  { key: "ELECTRICITY_INCLUDED", label: "Listrik termasuk", category: "BILLS", aliases: ["termasuk listrik", "listrik termasuk"] },
] as const;

export const AMENITY_KEYS = AMENITIES.map((amenity) => amenity.key) as [string, ...string[]];
const AMENITY_BY_KEY = new Map(AMENITIES.map((amenity) => [amenity.key, amenity] as const));

export function amenityLabel(key: string): string {
  return AMENITY_BY_KEY.get(key)?.label ?? key;
}

export function isKnownAmenityKey(key: string): boolean {
  return AMENITY_BY_KEY.has(key);
}
