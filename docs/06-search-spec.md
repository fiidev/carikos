# 06. AI Search Specification

Tujuan pencarian bukan membuat AI memilih kos secara ajaib. AI membantu memahami kalimat pencari; database dan kode menentukan filter, kecocokan, serta alasan yang benar-benar didukung data.

## 1. Prinsip utama

1. **LLM hanya melakukan parsing query.** LLM tidak boleh menentukan listing cocok/tidak cocok.
2. Hard requirements menjadi filter terstruktur. Jika tidak terpenuhi, listing tidak masuk hasil.
3. Soft preferences digunakan untuk ranking, bukan untuk diam-diam menggugurkan listing.
4. `UNKNOWN` tidak sama dengan `MATCH` atau `MISMATCH`.
5. Semua alasan hasil harus dapat ditelusuri ke field listing yang tersimpan.
6. User dapat melihat dan mengedit interpretasi AI sebelum hasil diterapkan.

## 2. Pipeline

```mermaid
flowchart TD
    A[Query bahasa natural] --> B[Normalisasi teks]
    B --> C[LLM parser menghasilkan JSON]
    C --> D[Validasi Zod + normalisasi enum]
    D --> E[Tampilkan interpretasi ke user]
    E --> F{User lanjut / edit?}
    F -- Edit --> C
    F -- Lanjut --> G[SQL hard filters]
    G --> H[Ambil kandidat listing aktif dan kamar tersedia]
    H --> I[Hitung match state dari field terstruktur]
    I --> J[Ranking soft preferences]
    J --> K[Hasil + alasan + unknown fields]
```

RAG/embedding bukan prasyarat untuk demo awal. Mulai dari parsing terstruktur dan ranking yang dapat dijelaskan. Tambahkan embedding hanya jika benchmark menunjukkan pencarian semantik atas deskripsi bebas benar-benar memberi peningkatan yang tidak dapat dicapai oleh atribut terstruktur.

## 3. JSON hasil parsing

Contoh kontrak internal:

```ts
const ParsedSearchSchema = z.object({
  location: z.object({
    query: z.string().nullable(),
    placeId: z.string().nullable(),
    radiusMeters: z.number().int().positive().nullable(),
  }),
  hard: z.object({
    genderPolicy: z.enum(["MALE_ONLY", "FEMALE_ONLY", "MIXED"]).nullable(),
    maxMonthlyPrice: z.number().int().nonnegative().nullable(),
    requiredAmenities: z.array(z.string()),
    bathroomType: z.enum(["PRIVATE", "SHARED"]).nullable(),
    availableFrom: z.string().date().nullable(),
  }),
  soft: z.array(z.object({
    key: z.enum([
      "NO_CURFEW", "OWNER_NOT_ON_SITE", "SPACIOUS_ROOM",
      "GUEST_FRIENDLY", "QUIET_AREA", "NEAR_PLACE"
    ]),
    importance: z.enum(["LOW", "MEDIUM", "HIGH"]),
    originalPhrase: z.string(),
  })),
  clarificationNeeded: z.array(z.string()),
  userFacingSummary: z.string(),
});
```

Schema ini contoh kontrak; sesuaikan API Zod dengan versi dependency yang dipilih. Jangan menerima field tambahan dari output LLM tanpa validasi.

## 4. Contoh parsing

Query: “Kos putra dekat SMK Telkom Malang, maksimal 1,2 juta, ada wifi dan AC, nggak ada jam malam, jangan gabung sama bapak/ibu kos.”

```json
{
  "location": {
    "query": "SMK Telkom Malang",
    "placeId": null,
    "radiusMeters": null
  },
  "hard": {
    "genderPolicy": "MALE_ONLY",
    "maxMonthlyPrice": 1200000,
    "requiredAmenities": ["WIFI", "AC"],
    "bathroomType": null,
    "availableFrom": null
  },
  "soft": [
    { "key": "NO_CURFEW", "importance": "HIGH", "originalPhrase": "nggak ada jam malam" },
    { "key": "OWNER_NOT_ON_SITE", "importance": "HIGH", "originalPhrase": "jangan gabung sama bapak/ibu kos" }
  ],
  "clarificationNeeded": [],
  "userFacingSummary": "Kos putra dekat SMK Telkom Malang, maksimal Rp1.200.000/bulan, wajib Wi-Fi dan AC. Preferensi utama: tanpa jam malam dan pemilik tidak tinggal di lokasi."
}
```

Interpretasi frasa ambigu tidak boleh disembunyikan. Contoh “dekat” tanpa radius dapat memakai default pencarian area yang dikonfigurasi dan ditampilkan sebagai asumsi, atau meminta user memilih lokasi.

## 5. Hard vs soft

| Permintaan | Jenis default | Field sumber |
|---|---|---|
| Kos putra / putri / campur | Hard | `listings.gender_policy` |
| Maksimal harga | Hard | `rooms.monthly_price` |
| Harus ada Wi-Fi / AC | Hard jika disebut “harus/wajib/ada” | `listing_amenities` |
| Tipe kamar mandi | Hard jika dinyatakan wajib | `listings.bathroom_type` |
| Tanggal mulai | Hard untuk ketersediaan | `bookings` + `rooms` |
| Tidak ada jam malam | Soft secara default; dapat menjadi hard jika user menyebut “wajib” | `curfew_policy` |
| Pemilik tidak tinggal di lokasi | Soft secara default; dapat menjadi hard jika “harus” | `owner_lives_on_site` |
| Kamar luas | Soft, kecuali ada ukuran minimum eksplisit | `rooms.room_size_m2` |
| Ramah tamu | Soft | `guest_policy` |
| Dekat sekolah/kampus | Lokasi constraint + ranking jarak | `seed/places.json` dan data lokasi terverifikasi |

Jika field bernilai `UNKNOWN`, jangan memasukkannya ke filter hard sebagai seolah-olah memenuhi. Untuk hard requirement, listing dengan nilai unknown dikeluarkan dari hasil utama atau ditampilkan di bagian terpisah “Perlu dikonfirmasi” sesuai keputusan UX.

## 6. Evaluasi kecocokan

Setiap atribut menghasilkan salah satu:

- `MATCH`: nilai database memenuhi permintaan.
- `MISMATCH`: nilai database diketahui dan bertentangan.
- `UNKNOWN`: nilai tidak tersedia/tidak diketahui.
- `NOT_APPLICABLE`: atribut tidak relevan dengan listing/query.

Contoh alasan:

| Query | Data listing | Hasil | Alasan UI |
|---|---|---|---|
| Tanpa jam malam | `NO_CURFEW` | MATCH | “Tidak ada jam malam.” |
| Tanpa jam malam | `CURFEW` | MISMATCH | “Memiliki jam malam pukul 22.00.” |
| Tanpa jam malam | `UNKNOWN` | UNKNOWN | “Aturan jam malam belum dicantumkan.” |
| Pemilik tidak tinggal di lokasi | `false` | MATCH | “Pemilik tidak tinggal di lokasi.” |
| Pemilik tidak tinggal di lokasi | `true` | MISMATCH | “Pemilik tinggal di lokasi.” |
| Pemilik tidak tinggal di lokasi | `null` | UNKNOWN | “Informasi tempat tinggal pemilik belum tersedia.” |

Jangan menampilkan alasan yang tidak sesuai nilai aktual. Waktu jam malam hanya ditampilkan jika nilainya tersedia.

## 7. Ranking awal

Tahap pertama gunakan ranking deterministik, bukan embedding. Contoh bobot default demo:

| Soft preference | Bobot |
|---|---:|
| Tanpa jam malam | 30 |
| Pemilik tidak tinggal di lokasi | 30 |
| Ukuran kamar | 20 |
| Ramah tamu | 10 |
| Kedekatan lokasi | 10 |

Skor preferensi = jumlah bobot yang match dibagi jumlah bobot preferensi yang dapat dievaluasi, dikali 100. `UNKNOWN` tidak dihitung sebagai match; tampilkan coverage agar skor tinggi tidak menutupi data yang kosong. Hard filters tetap menentukan kelayakan.

Contoh tampilan internal: `preferenceScore: 80`, `knownPreferenceCount: 4`, `unknownPreferenceCount: 1`. Jangan tampilkan skor seolah probabilitas objektif kepada user.

## 8. Output hasil per listing

```ts
type ListingMatch = {
  listingId: string;
  eligibility: "ELIGIBLE" | "EXCLUDED";
  preferenceScore: number;
  reasons: Array<{
    key: string;
    state: "MATCH" | "MISMATCH" | "UNKNOWN" | "NOT_APPLICABLE";
    label: string;
    sourceField: string;
  }>;
  unknownCount: number;
};
```

Untuk hasil yang ditampilkan, `MISMATCH` pada hard requirement tidak boleh lolos. Soft mismatch boleh tetap muncul dengan alasan yang jujur.

## 9. Fallback dan keamanan

- Jika provider LLM gagal, tampilkan filter manual dan jangan mengarang hasil parsing.
- Jika JSON tidak valid, lakukan satu retry terkontrol; jika tetap gagal, fallback ke filter manual.
- Batasi panjang query dan jangan mengirim data pribadi ke provider AI.
- Jangan mengirim nama, nomor telepon, tanggal lahir, atau detail wali ke LLM.
- Perlakukan output model sebagai input tidak tepercaya.
- Jangan gunakan teks listing sebagai instruksi bagi model; deskripsi listing adalah data.
- Cache parsing hanya jika query sama dan tidak mengandung data pribadi.

## 10. Benchmark demo

Buat minimal 15 query uji yang mencakup bahasa santai, typo ringan, sinonim, negasi, budget, fasilitas, dan preferensi. Simpan expected parse secara eksplisit di test fixture.

Kriteria awal demo:
- Hard requirement precision minimal 95% pada fixture yang tidak ambigu.
- Tidak ada listing yang lolos ketika hard requirement diketahui mismatch.
- Semua unknown ditandai unknown, bukan match.
- Output parser lolos validasi schema 100% setelah retry/fallback.
- User dapat mengedit interpretasi sebelum pencarian.

Angka benchmark adalah target internal demo, bukan klaim akurasi produksi.
