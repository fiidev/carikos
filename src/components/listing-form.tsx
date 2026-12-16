import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { AMENITIES } from "@/domain/amenities";
import { KNOWN_PLACES } from "@/domain/places";
import { MALANG_AREA_ENUM } from "@/lib/validation/marketplace";
import type { CurfewPolicy, GenderPolicy, GuestPolicy, ListingRow } from "@/server/db/schema";

export type ListingFormDefaults = {
  title: string;
  description: string;
  addressLabel: string;
  areaName: string;
  placeId: string;
  genderPolicy: GenderPolicy | "";
  ownerLivesOnSite: "" | "true" | "false";
  curfewPolicy: CurfewPolicy;
  curfewTime: string;
  guestPolicy: GuestPolicy;
  bathroomType: "PRIVATE" | "SHARED" | "";
  amenities: string[];
};

export function listingToFormDefaults(listing: ListingRow, amenityKeys: string[]): ListingFormDefaults {
  return {
    title: listing.title,
    description: listing.description,
    addressLabel: listing.addressLabel ?? "",
    areaName: listing.areaName,
    placeId: listing.placeId ?? "",
    genderPolicy: listing.genderPolicy === "UNKNOWN" ? "" : listing.genderPolicy,
    ownerLivesOnSite:
      listing.ownerLivesOnSite === null ? "" : listing.ownerLivesOnSite ? "true" : "false",
    curfewPolicy: listing.curfewPolicy,
    curfewTime: listing.curfewTime ? listing.curfewTime.slice(0, 5) : "",
    guestPolicy: listing.guestPolicy,
    bathroomType: listing.bathroomType === "UNKNOWN" ? "" : listing.bathroomType,
    amenities: amenityKeys,
  };
}

const AREA_OPTIONS = MALANG_AREA_ENUM.options;

export function ListingForm({
  action,
  defaults,
  submitLabel,
  listingId,
  redirectTo,
  includeInitialRoom = false,
  disabled = false,
}: {
  action: (formData: FormData) => void | Promise<void>;
  defaults?: Partial<ListingFormDefaults>;
  submitLabel: string;
  listingId?: string;
  redirectTo?: string;
  includeInitialRoom?: boolean;
  disabled?: boolean;
}) {
  const value: ListingFormDefaults = {
    title: "",
    description: "",
    addressLabel: "",
    areaName: "Lowokwaru",
    placeId: "",
    genderPolicy: "",
    ownerLivesOnSite: "",
    curfewPolicy: "UNKNOWN",
    curfewTime: "",
    guestPolicy: "UNKNOWN",
    bathroomType: "",
    amenities: [],
    ...defaults,
  };

  return (
    <form action={action} className="space-y-5">
      {listingId ? <input type="hidden" name="listingId" value={listingId} /> : null}
      {redirectTo ? <input type="hidden" name="redirectTo" value={redirectTo} /> : null}
      <fieldset disabled={disabled} className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Label className="md:col-span-2">
            Judul listing
            <Input name="title" defaultValue={value.title} required minLength={4} maxLength={160} />
          </Label>
          <Label className="md:col-span-2">
            Deskripsi
            <Textarea name="description" defaultValue={value.description} maxLength={4000} rows={4} />
          </Label>
          <Label>
            Area (kota Malang)
            <Select name="areaName" defaultValue={value.areaName}>
              {AREA_OPTIONS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </Select>
          </Label>
          <Label>
            Label alamat (opsional)
            <Input name="addressLabel" defaultValue={value.addressLabel} maxLength={255} />
          </Label>
          <Label>
            Tempat acuan (opsional)
            <Select name="placeId" defaultValue={value.placeId}>
              <option value="">Tidak ada</option>
              {KNOWN_PLACES.map((place) => (
                <option key={place.placeId} value={place.placeId}>
                  {place.name}
                </option>
              ))}
            </Select>
            <FieldHint>Hanya label direktori; tidak ada koordinat yang diverifikasi.</FieldHint>
          </Label>
          <Label>
            Kebijakan gender
            <Select name="genderPolicy" defaultValue={value.genderPolicy} required>
              <option value="" disabled>
                Pilih kebijakan gender
              </option>
              <option value="MALE_ONLY">Putra</option>
              <option value="FEMALE_ONLY">Putri</option>
              <option value="MIXED">Campur</option>
            </Select>
            <FieldHint>Listing pemilik wajib menyatakan kebijakan gender secara eksplisit.</FieldHint>
          </Label>
          <Label>
            Pemilik tinggal di lokasi
            <Select name="ownerLivesOnSite" defaultValue={value.ownerLivesOnSite}>
              <option value="">Belum diketahui</option>
              <option value="true">Ya</option>
              <option value="false">Tidak</option>
            </Select>
          </Label>
          <Label>
            Kebijakan jam malam
            <Select name="curfewPolicy" defaultValue={value.curfewPolicy}>
              <option value="UNKNOWN">Belum diketahui</option>
              <option value="NO_CURFEW">Tanpa jam malam</option>
              <option value="CURFEW">Ada jam malam</option>
              <option value="CASE_BY_CASE">Kasus per kasus</option>
            </Select>
          </Label>
          <Label>
            Jam malam (HH:MM, hanya jika kebijakan &quot;Ada jam malam&quot;)
            <Input name="curfewTime" type="time" defaultValue={value.curfewTime} />
          </Label>
          <Label>
            Kebijakan tamu
            <Select name="guestPolicy" defaultValue={value.guestPolicy}>
              <option value="UNKNOWN">Belum diketahui</option>
              <option value="ALLOWED">Tamu diperbolehkan</option>
              <option value="RESTRICTED">Tamu dibatasi</option>
              <option value="NOT_ALLOWED">Tamu tidak diperbolehkan</option>
            </Select>
          </Label>
          <Label>
            Kamar mandi
            <Select name="bathroomType" defaultValue={value.bathroomType} required>
              <option value="" disabled>
                Pilih tipe kamar mandi
              </option>
              <option value="PRIVATE">Dalam</option>
              <option value="SHARED">Luar</option>
            </Select>
          </Label>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Fasilitas tercantum</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {AMENITIES.map((amenity) => (
              <label key={amenity.key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="amenities"
                  value={amenity.key}
                  defaultChecked={value.amenities.includes(amenity.key)}
                />
                {amenity.label}
              </label>
            ))}
          </div>
          <FieldHint>Fasilitas yang tidak dicentang dianggap tidak tercantum/tidak ada pada listing pemilik.</FieldHint>
        </fieldset>

        {includeInitialRoom ? (
          <fieldset className="space-y-3 rounded-lg border p-3">
            <legend className="px-1 text-sm font-medium">Kamar pertama (opsional)</legend>
            <div className="grid gap-3 md:grid-cols-2">
              <Label>
                Nama kamar
                <Input name="initialRoomName" placeholder="Contoh: Kamar A-01" maxLength={40} />
              </Label>
              <Label>
                Harga bulanan (integer rupiah)
                <Input name="initialRoomPrice" type="number" min={1} step={1} placeholder="1150000" />
              </Label>
              <Label>
                Deposit (integer rupiah, 0 bila tanpa deposit)
                <Input name="initialRoomDeposit" type="number" min={0} step={1} defaultValue="0" />
              </Label>
              <Label>
                Luas (m², opsional)
                <Input name="initialRoomSize" type="number" min={0} step="0.01" />
              </Label>
              <Label>
                Kapasitas (opsional)
                <Input name="initialRoomCapacity" type="number" min={1} max={10} step={1} />
              </Label>
              <Label>
                Status ketersediaan
                <Select name="initialRoomAvailability" defaultValue="AVAILABLE">
                  <option value="AVAILABLE">Tersedia</option>
                  <option value="UNAVAILABLE">Tidak tersedia</option>
                  <option value="MAINTENANCE">Perawatan</option>
                </Select>
              </Label>
            </div>
            <FieldHint>Jika nama kamar diisi, harga bulanan dan deposit wajib valid. Listing tetap dapat disimpan tanpa kamar.</FieldHint>
          </fieldset>
        ) : null}

        <Button type="submit">{submitLabel}</Button>
      </fieldset>
    </form>
  );
}
