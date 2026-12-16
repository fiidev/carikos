import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import type { RoomRow } from "@/server/db/schema";

export function RoomForm({
  action,
  room,
  submitLabel,
  listingId,
  redirectTo,
}: {
  action: (formData: FormData) => void | Promise<void>;
  room?: Pick<
    RoomRow,
    "id" | "roomName" | "monthlyPrice" | "depositAmount" | "roomSizeM2" | "capacity" | "availabilityStatus"
  >;
  submitLabel: string;
  listingId: string;
  redirectTo: string;
}) {
  const availability = room?.availabilityStatus === "UNKNOWN" ? "AVAILABLE" : (room?.availabilityStatus ?? "AVAILABLE");
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="listingId" value={listingId} />
      {room ? <input type="hidden" name="roomId" value={room.id} /> : null}
      <input type="hidden" name="redirectTo" value={redirectTo} />
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        <Label>
          Nama kamar
          <Input name="roomName" defaultValue={room?.roomName ?? ""} required maxLength={40} />
        </Label>
        <Label>
          Harga bulanan (integer rupiah)
          <Input
            name="monthlyPrice"
            type="number"
            min={1}
            step={1}
            defaultValue={room?.monthlyPrice ?? ""}
            required
          />
        </Label>
        <Label>
          Deposit (integer rupiah)
          <Input
            name="depositAmount"
            type="number"
            min={0}
            step={1}
            defaultValue={room?.depositAmount ?? 0}
            required
          />
        </Label>
        <Label>
          Luas (m², opsional)
          <Input
            name="roomSizeM2"
            type="number"
            min={0}
            step="0.01"
            defaultValue={room?.roomSizeM2 ?? ""}
          />
        </Label>
        <Label>
          Kapasitas (opsional)
          <Input name="capacity" type="number" min={1} max={10} step={1} defaultValue={room?.capacity ?? ""} />
        </Label>
        <Label>
          Status ketersediaan
          <Select name="availabilityStatus" defaultValue={availability}>
            <option value="AVAILABLE">Tersedia</option>
            <option value="UNAVAILABLE">Tidak tersedia</option>
            <option value="MAINTENANCE">Perawatan</option>
          </Select>
        </Label>
      </div>
      <FieldHint>
        Isi 0 jika tanpa deposit. Harga dan deposit dalam rupiah penuh.
      </FieldHint>
      <Button type="submit" variant={room ? "outline" : "default"} size="sm">
        {submitLabel}
      </Button>
    </form>
  );
}
