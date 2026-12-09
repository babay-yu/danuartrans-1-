# Use Case, Data Flow Diagram (DFD), Sequence Diagram & Flowchart — DanuarTrans

Dokumen ini melengkapi ERD pada [`docs/ERD_DAN_ARSITEKTUR.md`](./ERD_DAN_ARSITEKTUR.md) dengan diagram perilaku sistem dan alur data untuk seluruh aktor **DanuarTrans**.

---

## 1. Use Case & Aktor Sistem

```mermaid
flowchart LR
    subgraph Aktor
        P((Pelanggan))
        PT((Petugas Terminal))
        AD((Admin PO))
        SYS((Sweeper Sistem))
    end

    subgraph Sistem_DanuarTrans["Sistem Tiket Bus DanuarTrans (Single-PO)"]
        UC1([Cari Jadwal & Filter Armada])
        UC2([Pilih Kursi & Lock 10 Menit])
        UC3([Checkout, Voucher & Poin Reward])
        UC4([Pembayaran & Unduh E-Ticket QR PDF])
        UC5([Kelola Tiket, Profil & Beri Ulasan])
        UC6([Scan / Verifikasi QR & Check-In Tunggal])
        UC7([CRUD Bus, Terminal, Rute, Jadwal & Voucher])
        UC8([Statistik Penjualan & Ekspor Laporan CSV])
        UC9([Bebaskan Kursi & Booking Kedaluwarsa])
    end

    P --> UC1
    P --> UC2
    P --> UC3
    P --> UC4
    P --> UC5
    PT --> UC6
    AD --> UC7
    AD --> UC8
    SYS --> UC9
```

---

## 2. Data Flow Diagram (DFD Level 1)

```mermaid
flowchart TB
    P[Pelanggan]
    AD[Admin PO]
    PT[Petugas Terminal]

    P1((1.0<br/>Pencarian &<br/>Kunci Kursi))
    P2((2.0<br/>Checkout &<br/>Pembayaran))
    P3((3.0<br/>E-Ticket &<br/>Check-In QR))
    P4((4.0<br/>Manajemen PO &<br/>Pelaporan))

    DS1[(D1: Master Armada,<br/>Terminal, Rute, Jadwal)]
    DS2[(D2: Kursi &<br/>Reservasi)]
    DS3[(D3: Booking,<br/>Pembayaran & Voucher)]
    DS4[(D4: E-Ticket, Check-In,<br/>Poin & Ulasan)]

    P -->|Kriteria rute, tanggal, kursi| P1
    P1 -->|Daftar jadwal & peta kursi| P
    DS1 -->|Data armada & jadwal| P1
    P1 <-->|Lock / cek ketersediaan| DS2

    P -->|Data penumpang, voucher, metode bayar| P2
    P2 -->|Tagihan & status pembayaran| P
    DS2 -->|Kursi terkunci| P2
    P2 <-->|Validasi voucher & simpan order| DS3

    DS3 -->|Status bayar = paid| P3
    P3 -->|E-Ticket QR & PDF| P
    PT -->|Input QR token / kode booking| P3
    P3 -->|Status valid / tolak ganda| PT
    P3 <-->|Terbit tiket & catat check-in| DS4

    AD -->|Kelola master & promo| P4
    P4 -->|KPI, grafik, CSV laporan| AD
    P4 <--> DS1
    P4 <--> DS3
    P4 <--> DS4
```

---

## 3. Sequence Diagram — Booking, Seat Locking & Pembayaran

```mermaid
sequenceDiagram
    actor User as Pelanggan
    participant UI as Frontend React
    participant API as Backend Express / Laravel
    participant DB as Transaksi Database

    User->>UI: Pilih jadwal & klik kursi (mis. 1A, 1B)
    UI->>API: POST /api/seats/reserve {scheduleId, seatIds, holdSessionId}
    API->>DB: BEGIN TRANSACTION + Sweep expired holds
    DB-->>API: Pastikan status seat = 'available' (atau hold milik sendiri)
    API->>DB: UPDATE seats SET status='reserved', reserved_until = NOW + 10m
    DB-->>API: COMMIT
    API-->>UI: 200 OK (Countdown 10:00 aktif)

    User->>UI: Isi data penumpang, kode voucher, tukar poin -> Submit
    UI->>API: POST /api/bookings (Bearer Token)
    API->>DB: BEGIN TRANSACTION
    API->>DB: Validasi ulang kepemilikan hold kursi, voucher, saldo poin
    API->>DB: INSERT bookings (pending), booking_details, payments (pending)
    DB-->>API: COMMIT
    API-->>UI: Detail tagihan & kode pembayaran

    User->>UI: Pilih simulasi "Paid"
    UI->>API: POST /api/payments/:id/simulate {outcome: "paid"}
    API->>DB: BEGIN TRANSACTION
    API->>DB: UPDATE payments='paid', bookings='confirmed', seats='booked'
    API->>DB: UPDATE vouchers.used_count + 1, INSERT loyalty_points (earn/redeem)
    API->>DB: INSERT tickets (qr_token unik) & notifications
    DB-->>API: COMMIT
    API-->>UI: E-Ticket QR siap dicetak / diunduh PDF
```

---

## 4. Sequence Diagram — Verifikasi QR & Check-In Tunggal (Petugas)

```mermaid
sequenceDiagram
    actor Officer as Petugas Terminal
    participant UI as Portal Petugas
    participant API as Backend Auth & Check-In
    participant DB as Transaksi Database

    Officer->>UI: Masukkan / pindai QR Token atau Kode Booking
    UI->>API: POST /api/petugas/verify (Role: petugas/admin)
    API->>DB: Cari ticket + booking + schedule + check_ins
    alt Tiket tidak ditemukan atau belum lunas
        API-->>UI: valid: false ("Tiket tidak ditemukan / belum lunas")
    else Sudah ada record di check_ins (status = checked_in)
        API-->>UI: valid: false ("Tiket sudah digunakan check-in. Ganda ditolak.")
    else Tiket aktif & booking confirmed
        API-->>UI: valid: true + ringkasan penumpang & kursi
        Officer->>UI: Klik "Konfirmasi Check-In"
        UI->>API: POST /api/petugas/checkin {qrToken, terminalNote}
        API->>DB: BEGIN TRANSACTION (Cek ulang single-use constraint)
        API->>DB: INSERT check_ins (UNIQUE ticket_id) & UPDATE tickets='checked_in'
        API->>DB: INSERT notifications untuk penumpang
        DB-->>API: COMMIT
        API-->>UI: 200 OK (Boarding disetujui)
    end
```

---

## 5. Flowchart Siklus Status Kursi & Pemesanan

```mermaid
flowchart TD
    A[Kursi: available] -->|Pelanggan pilih kursi| B[Kursi: reserved<br/>Terkunci 10 menit]
    B -->|Pelanggan lepas kursi| A
    B -->|Lewat 10 menit tanpa checkout| A
    B -->|Checkout dibuat| C[Booking & Payment: pending]
    C -->|Simulasi Paid| D[Booking: confirmed<br/>Kursi: booked<br/>Ticket: active]
    C -->|Simulasi Failed / Expired / Lewat Batas| E[Booking & Payment: expired/cancelled<br/>Kursi dibebaskan -> available]
    D -->|Scan QR Petugas 1x| F[Ticket: checked_in<br/>Check-In tercatat]
    F -->|Scan QR ke-2x| G[Ditolak 409 Conflict:<br/>Check-in ganda tidak diizinkan]
```
