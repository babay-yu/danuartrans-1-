# Entity Relationship Diagram (ERD) & Arsitektur Basis Data — DanuarTrans

Dokumen ini merupakan cetak biru resmi rancangan basis data relasional dan arsitektur sistem **DanuarTrans** (sistem pemesanan tiket bus online untuk **satu Perusahaan Otobus / Single-PO**, bukan marketplace multi-PO).

Seluruh struktur tabel di bawah ini selaras 100% dengan:
- Skema PostgreSQL DDL: [`database/schema.sql`](../database/schema.sql)
- Skema DBML (`dbdiagram.io`): [`database/danuartrans.dbml`](../database/danuartrans.dbml)
- Model TypeScript & Transaksi Server: [`src/shared/types.ts`](../src/shared/types.ts) & [`src/server/store.ts`](../src/server/store.ts)

---

## 1. Entity Relationship Diagram (Mermaid Crow's Foot)

Diagram berikut dapat langsung dirender menggunakan Markdown Viewer modern, GitHub, VS Code Mermaid Preview, atau [Mermaid Live Editor](https://mermaid.live).

```mermaid
erDiagram
    users ||--o{ bookings : "membuat"
    users ||--o{ seats : "menahan sementara"
    users ||--o{ loyalty_points : "memiliki mutasi"
    users ||--o{ reviews : "menulis"
    users ||--o{ notifications : "menerima"
    users ||--o{ check_ins : "memverifikasi (officer)"

    bus_classes ||--o{ buses : "mengelompokkan"
    buses ||--o{ schedules : "bertugas pada"

    terminals ||--o{ routes : "terminal asal (origin)"
    terminals ||--o{ routes : "terminal tujuan (destination)"
    routes ||--o{ schedules : "memiliki jadwal"
    routes ||--o{ reviews : "diulas pada"

    schedules ||--o{ seats : "menghasilkan peta kursi"
    schedules ||--o{ bookings : "dipesan pada"

    vouchers ||--o{ bookings : "diterapkan pada"

    bookings ||--|{ booking_details : "memiliki rincian penumpang"
    seats ||--o{ booking_details : "dialokasikan ke"

    bookings ||--o| payments : "memiliki pembayaran (1:1)"
    bookings ||--o| tickets : "menerbitkan e-ticket (1:1)"
    bookings ||--o| reviews : "menghasilkan ulasan (1:1)"
    bookings ||--o{ loyalty_points : "memicu poin"

    tickets ||--o| check_ins : "divalidasi satu kali (1:1)"

    users {
        bigint id PK
        varchar name
        varchar email UK
        varchar phone
        text password_hash
        varchar role "customer | admin | petugas"
        timestamptz created_at
    }

    bus_classes {
        bigint id PK
        varchar name UK "Executive | Super Executive | Sleeper Suite"
        varchar seat_layout "2-2 | 2-1 | 1-1"
        numeric base_multiplier
        jsonb facilities
        text description
    }

    buses {
        bigint id PK
        bigint bus_class_id FK
        varchar code UK
        varchar plate_number UK
        varchar name
        integer total_seats
        varchar status "active | maintenance"
    }

    terminals {
        bigint id PK
        varchar city
        varchar name
        varchar code UK
        text address
    }

    routes {
        bigint id PK
        bigint origin_terminal_id FK
        bigint destination_terminal_id FK
        integer distance_km
        integer estimated_minutes
        integer base_price
        boolean is_popular
    }

    schedules {
        bigint id PK
        bigint route_id FK
        bigint bus_id FK
        timestamptz departure_time
        timestamptz arrival_time
        integer price
        varchar status "scheduled | boarding | departed | cancelled"
    }

    seats {
        bigint id PK
        bigint schedule_id FK
        varchar seat_number
        integer row_num
        integer col_num
        integer aisle_after_col
        varchar status "available | reserved | booked"
        bigint reserved_by_user_id FK
        varchar reserved_by_session
        timestamptz reserved_until
    }

    vouchers {
        bigint id PK
        varchar code UK
        varchar title
        text description
        varchar discount_type "percent | fixed"
        integer discount_value
        integer max_discount
        integer min_purchase
        integer quota
        integer used_count
        timestamptz valid_until
        boolean is_active
    }

    bookings {
        bigint id PK
        varchar booking_code UK
        bigint user_id FK
        bigint schedule_id FK
        varchar contact_name
        varchar contact_email
        varchar contact_phone
        bigint voucher_id FK
        varchar voucher_code
        integer subtotal
        integer discount_amount
        integer points_redeemed
        integer points_discount
        integer total_amount
        varchar status "pending | confirmed | cancelled | expired"
        timestamptz expires_at
        timestamptz created_at
    }

    booking_details {
        bigint id PK
        bigint booking_id FK
        bigint seat_id FK
        varchar seat_number
        varchar passenger_name
        varchar passenger_id_type "KTP | SIM | Paspor"
        varchar passenger_id_number
        varchar passenger_phone
        integer fare
    }

    payments {
        bigint id PK
        bigint booking_id FK "UNIQUE (1:1)"
        varchar payment_code UK
        varchar method "QRIS | VA_BCA | VA_MANDIRI | VA_BNI | EWALLET_GOPAY | EWALLET_OVO"
        integer amount
        varchar status "pending | paid | failed | expired"
        timestamptz paid_at
        timestamptz expires_at
        timestamptz created_at
    }

    tickets {
        bigint id PK
        bigint booking_id FK "UNIQUE (1:1)"
        varchar ticket_number UK
        varchar qr_token UK
        varchar status "active | checked_in | cancelled"
        timestamptz issued_at
    }

    check_ins {
        bigint id PK
        bigint ticket_id FK "UNIQUE (1:1)"
        bigint officer_id FK
        timestamptz checked_in_at
        text terminal_note
    }

    loyalty_points {
        bigint id PK
        bigint user_id FK
        bigint booking_id FK
        integer points
        varchar type "earn | redeem | bonus"
        text description
        timestamptz created_at
    }

    reviews {
        bigint id PK
        bigint user_id FK
        bigint booking_id FK "UNIQUE (1:1)"
        bigint route_id FK
        integer rating "1..5"
        text comment
        timestamptz created_at
    }

    notifications {
        bigint id PK
        bigint user_id FK
        varchar title
        text message
        varchar type "booking | payment | promo | checkin"
        boolean is_read
        timestamptz created_at
    }
```

---

## 2. Matriks Relasi & Kardinalitas

| Relasi Entitas | Kardinalitas | Foreign Key & Constraint | Aturan Bisnis |
|---|---|---|---|
| `bus_classes` → `buses` | `1 : N` | `buses.bus_class_id` (`ON DELETE RESTRICT`) | Satu kelas kabin menaungi banyak unit armada PO DanuarTrans. |
| `terminals` → `routes` | `1 : N` (2 peran) | `origin_terminal_id` & `destination_terminal_id` | Terminal asal dan tujuan wajib berbeda (`CHECK origin <> destination`). |
| `routes` → `schedules` | `1 : N` | `schedules.route_id` (`ON DELETE RESTRICT`) | Satu rute memiliki banyak jadwal keberangkatan harian. |
| `buses` → `schedules` | `1 : N` | `schedules.bus_id` (`ON DELETE RESTRICT`) | **Single-PO**: Satu jadwal keberangkatan menggunakan tepat satu unit armada bus. |
| `schedules` → `seats` | `1 : N` | `seats.schedule_id` (`ON DELETE CASCADE`) | Kursi otomatis di-generate sesuai kapasitas bus dan layout kelas (`2-2`, `2-1`, `1-1`), unik per `(schedule_id, seat_number)`. |
| `users` → `bookings` | `1 : N` | `bookings.user_id` (`ON DELETE RESTRICT`) | Satu pelanggan dapat memiliki banyak riwayat pemesanan. |
| `schedules` → `bookings` | `1 : N` | `bookings.schedule_id` (`ON DELETE RESTRICT`) | Satu jadwal menampung banyak transaksi pemesanan hingga kursi penuh. |
| `bookings` ↔ `seats` | `M : N` via `booking_details` | `booking_details(booking_id, seat_id)` (`UNIQUE`) | Satu pemesanan dapat memesan beberapa kursi; riwayat kursi yang pernah dibatalkan/kedaluwarsa dapat dipesan kembali di booking baru. |
| `vouchers` → `bookings` | `1 : N` (opsional) | `bookings.voucher_id` (`ON DELETE SET NULL`) | Satu promo voucher dapat digunakan di banyak transaksi selama kuota dan masa berlaku aktif. |
| `bookings` → `payments` | `1 : 1` | `payments.booking_id` (`UNIQUE`, `ON DELETE CASCADE`) | Setiap booking memiliki tepat satu catatan pembayaran terhubung. |
| `bookings` → `tickets` | `1 : 1` | `tickets.booking_id` (`UNIQUE`, `ON DELETE CASCADE`) | E-Ticket QR unik diterbitkan hanya setelah pembayaran berstatus `paid`. |
| `tickets` → `check_ins` | `1 : 1` | `check_ins.ticket_id` (`UNIQUE`, `ON DELETE RESTRICT`) | **Single-Use Enforcement**: Constraint `UNIQUE (ticket_id)` menjamin satu tiket hanya bisa check-in tepat 1 kali. |
| `users` → `check_ins` | `1 : N` | `check_ins.officer_id` (`ON DELETE RESTRICT`) | Mencatat petugas terminal (`role = 'petugas'`) yang melakukan validasi boarding. |
| `bookings` → `reviews` | `1 : 1` | `reviews.booking_id` (`UNIQUE`, `ON DELETE CASCADE`) | Satu transaksi terkonfirmasi maksimal menghasilkan satu ulasan penumpang. |
| `users` → `loyalty_points` | `1 : N` | `loyalty_points.user_id` (`ON DELETE CASCADE`) | Ledger mutasi poin (`earn`, `redeem`, `bonus`) untuk perhitungan saldo poin real-time. |
| `users` → `notifications` | `1 : N` | `notifications.user_id` (`ON DELETE CASCADE`) | Riwayat notifikasi transaksi booking, pembayaran, promo, dan check-in. |

---

## 3. Kamus Data (Data Dictionary)

### 3.1 `users`
Menyimpan seluruh akun pengguna dengan pemisahan hak akses berbasis peran (*Role-Based Access Control*).

| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | ID unik pengguna |
| `name` | `VARCHAR(120)` | `NOT NULL` | Nama lengkap pengguna |
| `email` | `VARCHAR(160)` | `NOT NULL, UNIQUE` | Alamat email untuk autentikasi |
| `phone` | `VARCHAR(30)` | `NOT NULL` | Nomor WhatsApp / telepon aktif |
| `password_hash` | `TEXT` | `NOT NULL` | Hash kata sandi (`scrypt` + salt / Bcrypt) |
| `role` | `VARCHAR(20)` | `NOT NULL, DEFAULT 'customer', CHECK` | Peran: `customer`, `admin`, `petugas` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL, DEFAULT NOW()` | Waktu registrasi |

### 3.2 `bus_classes`
Master kelas layanan armada resmi PO DanuarTrans.

| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | ID unik kelas kabin |
| `name` | `VARCHAR(80)` | `NOT NULL, UNIQUE` | Nama kelas (Executive, Super Executive, Sleeper Suite) |
| `seat_layout` | `VARCHAR(10)` | `NOT NULL, CHECK` | Konfigurasi kolom kursi: `2-2`, `2-1`, atau `1-1` |
| `base_multiplier` | `NUMERIC(5,2)` | `NOT NULL, DEFAULT 1.00` | Pengali harga terhadap tarif dasar rute |
| `facilities` | `JSONB` | `NOT NULL, DEFAULT '[]'` | Daftar fasilitas kabin (AC, AVOD, Wi-Fi, dll.) |
| `description` | `TEXT` | `NOT NULL, DEFAULT ''` | Deskripsi singkat keunggulan kelas |

### 3.3 `buses`
Master unit fisik armada bus PO DanuarTrans.

| Kolom | Tipe PostgreSQL | Constraint | Keterangan |
|---|---|---|---|
| `id` | `BIGSERIAL` | `PRIMARY KEY` | ID unik armada bus |
| `bus_class_id` | `BIGINT` | `NOT NULL, FK -> bus_classes(id)` | Kelas kabin armada |
| `code` | `VARCHAR(30)` | `NOT NULL, UNIQUE` | Kode internal lambung bus (mis. `DT-101`, `DT-301`) |
| `plate_number` | `VARCHAR(25)` | `NOT NULL, UNIQUE` | Nomor polisi kendaraan (mis. `B 7101 DTR`) |
| `name` | `VARCHAR(120)` | `NOT NULL` | Nama julukan armada (mis. `DanuarTrans Srikandi`) |
| `total_seats` | `INTEGER` | `NOT NULL, CHECK (> 0)` | Kapasitas kursi total armada |
| `status` | `VARCHAR(20)` | `NOT NULL, DEFAULT 'active', CHECK` | Status operasional: `active`, `maintenance` |

### 3.4 `terminals` & `routes`
- **`terminals`**: `id (PK)`, `city`, `name`, `code (UNIQUE)`, `address`.
- **`routes`**: `id (PK)`, `origin_terminal_id (FK)`, `destination_terminal_id (FK)`, `distance_km`, `estimated_minutes`, `base_price`, `is_popular`.

### 3.5 `schedules` & `seats`
- **`schedules`**: `id (PK)`, `route_id (FK)`, `bus_id (FK)`, `departure_time`, `arrival_time`, `price`, `status` (`scheduled | boarding | departed | cancelled`).
- **`seats`**: `id (PK)`, `schedule_id (FK)`, `seat_number`, `row_num`, `col_num`, `aisle_after_col`, `status` (`available | reserved | booked`), `reserved_by_user_id (FK)`, `reserved_by_session`, `reserved_until`.

### 3.6 `vouchers`
Menyimpan kode promo dan kuota pemakaian.
- Kolom: `id (PK)`, `code (UNIQUE)`, `title`, `description`, `discount_type` (`percent | fixed`), `discount_value`, `max_discount`, `min_purchase`, `quota`, `used_count`, `valid_until`, `is_active`.

### 3.7 `bookings` & `booking_details`
- **`bookings`**: `id (PK)`, `booking_code (UNIQUE)`, `user_id (FK)`, `schedule_id (FK)`, `contact_name`, `contact_email`, `contact_phone`, `voucher_id (FK)`, `voucher_code`, `subtotal`, `discount_amount`, `points_redeemed`, `points_discount`, `total_amount`, `status` (`pending | confirmed | cancelled | expired`), `expires_at`, `created_at`.
- **`booking_details`**: `id (PK)`, `booking_id (FK)`, `seat_id (FK)`, `seat_number`, `passenger_name`, `passenger_id_type` (`KTP | SIM | Paspor`), `passenger_id_number`, `passenger_phone`, `fare`.

### 3.8 `payments`, `tickets`, `check_ins`
- **`payments`**: `id (PK)`, `booking_id (FK, UNIQUE)`, `payment_code (UNIQUE)`, `method`, `amount`, `status` (`pending | paid | failed | expired`), `paid_at`, `expires_at`, `created_at`.
- **`tickets`**: `id (PK)`, `booking_id (FK, UNIQUE)`, `ticket_number (UNIQUE)`, `qr_token (UNIQUE)`, `status` (`active | checked_in | cancelled`), `issued_at`.
- **`check_ins`**: `id (PK)`, `ticket_id (FK, UNIQUE)`, `officer_id (FK)`, `checked_in_at`, `terminal_note`.

### 3.9 `loyalty_points`, `reviews`, `notifications`
- **`loyalty_points`**: `id (PK)`, `user_id (FK)`, `booking_id (FK)`, `points`, `type` (`earn | redeem | bonus`), `description`, `created_at`.
- **`reviews`**: `id (PK)`, `user_id (FK)`, `booking_id (FK, UNIQUE)`, `route_id (FK)`, `rating` (`1..5`), `comment`, `created_at`.
- **`notifications`**: `id (PK)`, `user_id (FK)`, `title`, `message`, `type` (`booking | payment | promo | checkin`), `is_read`, `created_at`.

---

## 4. Mekanisme Integritas Transaksi (Anti Double-Booking)

1. **Penguncian Kursi Sementara (10 Menit)**:
   - Saat pengguna mengklik kursi, server membuka transaksi atomik (pada PostgreSQL memakai `SELECT ... FOR UPDATE`).
   - Jika `status = 'available'` atau (`status = 'reserved'` dan `reserved_until < NOW()`), kursi dikunci atas nama `reserved_by_session` / `reserved_by_user_id`.
2. **Pembersihan Otomatis (*Expiry Sweeper*)**:
   - Reservasi kursi yang melewati `reserved_until` atau pembayaran `pending` yang melewati `expires_at` otomatis diubah ke `expired` dan kursi dibebaskan kembali menjadi `available`.
3. **Konfirmasi Pembayaran & Penerbitan Tiket**:
   - Hanya status `paid` yang mengubah `bookings.status = 'confirmed'`, mengubah kursi ke `booked`, mengurangi kuota voucher, mencatat poin reward (`1 poin / Rp 10.000`), dan menerbitkan `tickets` beserta `qr_token` kriptografis.
4. **Check-In Satu Kali (*Single-Use QR*)**:
   - Endpoint petugas mengecek `tickets.status === 'active'` dan memastikan tidak ada baris di `check_ins` untuk `ticket_id` tersebut. Percobaan scan ulang ditolak dengan HTTP `409 Conflict`.
