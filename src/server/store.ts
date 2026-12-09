import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  generateSeatGridConfig,
  isSeatHoldExpired,
} from '../shared/bookingLogic.ts';
import type {
  Booking,
  BookingSummaryEnriched,
  Bus,
  BusClass,
  DatabaseSchema,
  Schedule,
  ScheduleEnriched,
  Seat,
  User,
} from '../shared/types.ts';
import { hashPassword } from './auth.ts';

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'danuartrans-db.json');

let txChain: Promise<unknown> = Promise.resolve();

function localDateTimeIso(dayOffset: number, hour: number, minute: number): string {
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  base.setDate(base.getDate() + dayOffset);
  base.setHours(hour, minute, 0, 0);
  return base.toISOString();
}

function createInitialSeed(): DatabaseSchema {
  const demoPassHash = hashPassword('DanuarTrans#2026');
  const nowIso = new Date().toISOString();

  const users = [
    {
      id: 1,
      name: 'Raka Pratama',
      email: 'customer@danuartrans.id',
      phone: '081288901122',
      passwordHash: demoPassHash,
      role: 'customer' as const,
      createdAt: nowIso,
    },
    {
      id: 2,
      name: 'Siti Wulandari',
      email: 'admin@danuartrans.id',
      phone: '081122334455',
      passwordHash: demoPassHash,
      role: 'admin' as const,
      createdAt: nowIso,
    },
    {
      id: 3,
      name: 'Dimas Saputra',
      email: 'petugas@danuartrans.id',
      phone: '081355667788',
      passwordHash: demoPassHash,
      role: 'petugas' as const,
      createdAt: nowIso,
    },
  ];

  const busClasses: BusClass[] = [
    {
      id: 1,
      name: 'Executive',
      seatLayout: '2-2',
      baseMultiplier: 1.0,
      facilities: [
        'AC Dual Zone',
        'Reclining Seat & Leg Rest',
        'USB-C Fast Charging',
        'Wi-Fi Kabin',
        'Air Mineral & Snack',
        'Toilet',
      ],
      description:
        'Konfigurasi 2-2 ergonomis dengan ruang kaki lapang untuk perjalanan antarkota yang nyaman dan efisien.',
    },
    {
      id: 2,
      name: 'Super Executive',
      seatLayout: '2-1',
      baseMultiplier: 1.35,
      facilities: [
        'Kursi Jumbo 2-1',
        'AVOD Layar Sentuh',
        'Selimut & Bantal Premium',
        'Makan Malam Prasmanan',
        'Wi-Fi High-Speed',
        'Toilet & Pantry',
      ],
      description:
        'Kabin lega 2-1 dengan kursi ekstra lebar, hiburan personal AVOD, dan servis makan malam eksklusif.',
    },
    {
      id: 3,
      name: 'Sleeper Suite',
      seatLayout: '1-1',
      baseMultiplier: 1.75,
      facilities: [
        'Kabin Rebah 160° Privat',
        'Tirai & Sekat Privasi',
        'Layanan Pramugari',
        'Makan Hangat + Kopi',
        'Smart TV & Headphone',
        'Stopkontak 220V + USB-C',
      ],
      description:
        'Pengalaman perjalanan malam setara kabin kelas bisnis dengan tempat tidur privat bersekat.',
    },
  ];

  const buses: Bus[] = [
    {
      id: 1,
      busClassId: 1,
      code: 'DT-101',
      plateNumber: 'B 7101 DTR',
      name: 'DanuarTrans Srikandi',
      totalSeats: 32,
      status: 'active',
    },
    {
      id: 2,
      busClassId: 2,
      code: 'DT-201',
      plateNumber: 'B 7201 DTR',
      name: 'DanuarTrans Bima',
      totalSeats: 21,
      status: 'active',
    },
    {
      id: 3,
      busClassId: 3,
      code: 'DT-301',
      plateNumber: 'B 7301 DTR',
      name: 'DanuarTrans Jayabaya',
      totalSeats: 16,
      status: 'active',
    },
    {
      id: 4,
      busClassId: 1,
      code: 'DT-102',
      plateNumber: 'B 7102 DTR',
      name: 'DanuarTrans Arjuna',
      totalSeats: 32,
      status: 'active',
    },
    {
      id: 5,
      busClassId: 2,
      code: 'DT-202',
      plateNumber: 'B 7202 DTR',
      name: 'DanuarTrans Nakula',
      totalSeats: 21,
      status: 'active',
    },
    {
      id: 6,
      busClassId: 3,
      code: 'DT-302',
      plateNumber: 'B 7302 DTR',
      name: 'DanuarTrans Sadewa',
      totalSeats: 16,
      status: 'active',
    },
  ];

  const terminals = [
    {
      id: 1,
      city: 'Jakarta',
      name: 'Terminal Terpadu Pulo Gebang',
      code: 'JKT-PGB',
      address: 'Jl. Sejajar Sisi Tol Timur, Cakung, Jakarta Timur',
    },
    {
      id: 2,
      city: 'Jakarta',
      name: 'Terminal Kampung Rambutan',
      code: 'JKT-KPR',
      address: 'Jl. TB Simatupang, Ciracas, Jakarta Timur',
    },
    {
      id: 3,
      city: 'Bandung',
      name: 'Terminal Leuwipanjang',
      code: 'BDG-LWP',
      address: 'Jl. Soekarno Hatta No. 205, Bandung',
    },
    {
      id: 4,
      city: 'Semarang',
      name: 'Terminal Mangkang',
      code: 'SMG-MKN',
      address: 'Jl. Raya Semarang-Kendal Km 17, Semarang',
    },
    {
      id: 5,
      city: 'Yogyakarta',
      name: 'Terminal Giwangan',
      code: 'YOG-GWG',
      address: 'Jl. Imogiri Timur Km 6, Umbulharjo, Yogyakarta',
    },
    {
      id: 6,
      city: 'Surabaya',
      name: 'Terminal Purabaya (Bungurasih)',
      code: 'SBY-PBR',
      address: 'Jl. Letjen Sutoyo, Waru, Sidoarjo / Surabaya',
    },
  ];

  const routes = [
    {
      id: 1,
      originTerminalId: 1,
      destinationTerminalId: 5,
      distanceKm: 560,
      estimatedMinutes: 480,
      basePrice: 245000,
      isPopular: true,
    },
    {
      id: 2,
      originTerminalId: 1,
      destinationTerminalId: 3,
      distanceKm: 155,
      estimatedMinutes: 165,
      basePrice: 125000,
      isPopular: true,
    },
    {
      id: 3,
      originTerminalId: 1,
      destinationTerminalId: 6,
      distanceKm: 780,
      estimatedMinutes: 600,
      basePrice: 340000,
      isPopular: true,
    },
    {
      id: 4,
      originTerminalId: 1,
      destinationTerminalId: 4,
      distanceKm: 445,
      estimatedMinutes: 360,
      basePrice: 215000,
      isPopular: false,
    },
    {
      id: 5,
      originTerminalId: 3,
      destinationTerminalId: 5,
      distanceKm: 410,
      estimatedMinutes: 420,
      basePrice: 210000,
      isPopular: false,
    },
    {
      id: 6,
      originTerminalId: 5,
      destinationTerminalId: 6,
      distanceKm: 325,
      estimatedMinutes: 300,
      basePrice: 185000,
      isPopular: false,
    },
  ];

  const schedules: Schedule[] = [];
  let schedId = 1;

  // Create rich schedules for dayOffset 0..4 (hari ini + 4 hari ke depan)
  for (let d = 0; d < 5; d++) {
    // Route 1: Jakarta -> Yogyakarta (3 departures/day)
    schedules.push(
      {
        id: schedId++,
        routeId: 1,
        busId: 1,
        departureTime: localDateTimeIso(d, 7, 30),
        arrivalTime: localDateTimeIso(d, 15, 30),
        price: 245000,
        status: 'scheduled',
      },
      {
        id: schedId++,
        routeId: 1,
        busId: 2,
        departureTime: localDateTimeIso(d, 18, 30),
        arrivalTime: localDateTimeIso(d + 1, 2, 30),
        price: 330000,
        status: 'scheduled',
      },
      {
        id: schedId++,
        routeId: 1,
        busId: 3,
        departureTime: localDateTimeIso(d, 20, 0),
        arrivalTime: localDateTimeIso(d + 1, 4, 0),
        price: 430000,
        status: 'scheduled',
      }
    );

    // Route 2: Jakarta -> Bandung (2 departures/day)
    schedules.push(
      {
        id: schedId++,
        routeId: 2,
        busId: 4,
        departureTime: localDateTimeIso(d, 8, 0),
        arrivalTime: localDateTimeIso(d, 10, 45),
        price: 125000,
        status: 'scheduled',
      },
      {
        id: schedId++,
        routeId: 2,
        busId: 5,
        departureTime: localDateTimeIso(d, 15, 30),
        arrivalTime: localDateTimeIso(d, 18, 15),
        price: 170000,
        status: 'scheduled',
      }
    );

    // Route 3: Jakarta -> Surabaya (2 departures/day)
    schedules.push(
      {
        id: schedId++,
        routeId: 3,
        busId: 2,
        departureTime: localDateTimeIso(d, 17, 0),
        arrivalTime: localDateTimeIso(d + 1, 3, 0),
        price: 450000,
        status: 'scheduled',
      },
      {
        id: schedId++,
        routeId: 3,
        busId: 6,
        departureTime: localDateTimeIso(d, 19, 30),
        arrivalTime: localDateTimeIso(d + 1, 5, 30),
        price: 590000,
        status: 'scheduled',
      }
    );

    // Route 4: Jakarta -> Semarang
    schedules.push({
      id: schedId++,
      routeId: 4,
      busId: 1,
      departureTime: localDateTimeIso(d, 9, 0),
      arrivalTime: localDateTimeIso(d, 15, 0),
      price: 215000,
      status: 'scheduled',
    });

    // Route 5: Bandung -> Yogyakarta
    schedules.push({
      id: schedId++,
      routeId: 5,
      busId: 4,
      departureTime: localDateTimeIso(d, 19, 0),
      arrivalTime: localDateTimeIso(d + 1, 2, 0),
      price: 210000,
      status: 'scheduled',
    });

    // Route 6: Yogyakarta -> Surabaya
    schedules.push({
      id: schedId++,
      routeId: 6,
      busId: 5,
      departureTime: localDateTimeIso(d, 10, 30),
      arrivalTime: localDateTimeIso(d, 15, 30),
      price: 240000,
      status: 'scheduled',
    });
  }

  const seats: Seat[] = [];
  let seatId = 1;
  const busMap = new Map(buses.map((b) => [b.id, b]));
  const classMap = new Map(busClasses.map((c) => [c.id, c]));

  for (const sched of schedules) {
    const bus = busMap.get(sched.busId)!;
    const busClass = classMap.get(bus.busClassId)!;
    const specs = generateSeatGridConfig(busClass.seatLayout, bus.totalSeats);
    specs.forEach((spec, idx) => {
      // Pre-occupy a couple of seats realistically on early schedules (except seat 1A/1B so testing is clean)
      let status: 'available' | 'booked' = 'available';
      if (sched.id <= 4 && (idx === 4 || idx === 5 || idx === 9)) {
        status = 'booked';
      }
      seats.push({
        id: seatId++,
        scheduleId: sched.id,
        seatNumber: spec.seatNumber,
        row: spec.row,
        col: spec.col,
        aisleAfterCol: spec.aisleAfterCol,
        status,
        reservedByUserId: null,
        reservedBySession: null,
        reservedUntil: null,
      });
    });
  }

  // Seed one active confirmed booking + e-ticket for Demo Customer (for testing E-Ticket, Customer Dashboard & Petugas Check-In!)
  const sampleSched = schedules[0];
  const sampleSeats = seats.filter((s) => s.scheduleId === sampleSched.id);
  const bookedSeatA = sampleSeats[0]; // 1A
  const bookedSeatB = sampleSeats[1]; // 1B
  bookedSeatA.status = 'booked';
  bookedSeatB.status = 'booked';

  const bookings: Booking[] = [
    {
      id: 1,
      bookingCode: 'DT-20261124-8801',
      userId: 1,
      scheduleId: sampleSched.id,
      contactName: 'Raka Pratama',
      contactEmail: 'customer@danuartrans.id',
      contactPhone: '081288901122',
      voucherId: 1,
      voucherCode: 'DANUARHEMAT',
      subtotal: 490000,
      discountAmount: 45000,
      pointsRedeemed: 0,
      pointsDiscount: 0,
      totalAmount: 445000,
      status: 'confirmed',
      expiresAt: localDateTimeIso(0, 23, 59),
      createdAt: nowIso,
    },
  ];

  const bookingDetails = [
    {
      id: 1,
      bookingId: 1,
      seatId: bookedSeatA.id,
      seatNumber: bookedSeatA.seatNumber,
      passengerName: 'Raka Pratama',
      passengerIdType: 'KTP' as const,
      passengerIdNumber: '3175041205950002',
      passengerPhone: '081288901122',
      fare: sampleSched.price,
    },
    {
      id: 2,
      bookingId: 1,
      seatId: bookedSeatB.id,
      seatNumber: bookedSeatB.seatNumber,
      passengerName: 'Nadia Kusuma',
      passengerIdType: 'KTP' as const,
      passengerIdNumber: '3175045508970004',
      passengerPhone: '081299887766',
      fare: sampleSched.price,
    },
  ];

  const payments = [
    {
      id: 1,
      bookingId: 1,
      paymentCode: 'PAY-DT-8801',
      method: 'QRIS' as const,
      amount: 445000,
      status: 'paid' as const,
      paidAt: nowIso,
      expiresAt: localDateTimeIso(0, 23, 59),
      createdAt: nowIso,
    },
  ];

  const tickets = [
    {
      id: 1,
      bookingId: 1,
      ticketNumber: 'TKT-DT-20261124-8801',
      qrToken: 'DTR-QR-8801-VALID-CHECKIN',
      status: 'active' as const,
      issuedAt: nowIso,
    },
  ];

  const vouchers = [
    {
      id: 1,
      code: 'DANUARHEMAT',
      title: 'Diskon Perjalanan Antarkota 15%',
      description: 'Hemat hingga Rp 45.000 untuk semua kelas bus DanuarTrans.',
      discountType: 'percent' as const,
      discountValue: 15,
      maxDiscount: 45000,
      minPurchase: 150000,
      quota: 200,
      usedCount: 14,
      validUntil: localDateTimeIso(90, 23, 59),
      isActive: true,
    },
    {
      id: 2,
      code: 'AWALPEKAN',
      title: 'Potongan Langsung Rp 30.000',
      description: 'Berlaku untuk pembelian minimal Rp 200.000 di rute Pulau Jawa.',
      discountType: 'fixed' as const,
      discountValue: 30000,
      maxDiscount: 30000,
      minPurchase: 200000,
      quota: 150,
      usedCount: 9,
      validUntil: localDateTimeIso(60, 23, 59),
      isActive: true,
    },
    {
      id: 3,
      code: 'SLEEPERVIP',
      title: 'Eksklusif Sleeper & Super Executive 20%',
      description: 'Diskon hingga Rp 80.000 untuk transaksi mulai Rp 350.000.',
      discountType: 'percent' as const,
      discountValue: 20,
      maxDiscount: 80000,
      minPurchase: 350000,
      quota: 80,
      usedCount: 5,
      validUntil: localDateTimeIso(45, 23, 59),
      isActive: true,
    },
  ];

  const reviews = [
    {
      id: 1,
      userId: 1,
      userName: 'Raka Pratama',
      bookingId: 1,
      routeId: 1,
      routeLabel: 'Jakarta → Yogyakarta',
      busClassName: 'Executive',
      rating: 5,
      comment:
        'Keberangkatan dari Pulo Gebang tepat waktu, kabin sangat bersih, dan leg rest membuat perjalanan malam tetap nyaman.',
      createdAt: nowIso,
    },
    {
      id: 2,
      userId: 1,
      userName: 'Dewi Anggraini',
      bookingId: 1,
      routeId: 3,
      routeLabel: 'Jakarta → Surabaya',
      busClassName: 'Sleeper Suite',
      rating: 5,
      comment:
        'Kabin Sleeper Suite 1-1 sangat privat, pramugari ramah, dan proses boarding dengan scan QR di terminal cepat sekali.',
      createdAt: nowIso,
    },
    {
      id: 3,
      userId: 1,
      userName: 'Hendra Wijaya',
      bookingId: 1,
      routeId: 2,
      routeLabel: 'Jakarta → Bandung',
      busClassName: 'Super Executive',
      rating: 4,
      comment:
        'Kursi 2-1 lega dan AC sejuk. Fitur pilih kursi langsung di website memudahkan perjalanan keluarga.',
      createdAt: nowIso,
    },
  ];

  const loyaltyPoints = [
    {
      id: 1,
      userId: 1,
      bookingId: null,
      points: 350,
      type: 'bonus' as const,
      description: 'Bonus bergabung anggota DanuarTrans Priority',
      createdAt: nowIso,
    },
    {
      id: 2,
      userId: 1,
      bookingId: 1,
      points: 44,
      type: 'earn' as const,
      description: 'Poin perjalanan booking DT-20261124-8801',
      createdAt: nowIso,
    },
  ];

  const notifications = [
    {
      id: 1,
      userId: 1,
      title: 'E-Ticket Aktif Tersedia',
      message:
        'Booking DT-20261124-8801 (Jakarta → Yogyakarta) siap digunakan. Tunjukkan QR Code saat boarding.',
      type: 'booking' as const,
      isRead: false,
      createdAt: nowIso,
    },
    {
      id: 2,
      userId: 1,
      title: 'Poin Reward Bertambah',
      message: 'Anda mendapatkan +44 poin reward dari transaksi terbaru.',
      type: 'promo' as const,
      isRead: false,
      createdAt: nowIso,
    },
  ];

  return {
    users,
    busClasses,
    buses,
    terminals,
    routes,
    schedules,
    seats,
    bookings,
    bookingDetails,
    payments,
    tickets,
    vouchers,
    reviews,
    loyaltyPoints,
    checkIns: [],
    notifications,
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadDbRaw(): DatabaseSchema {
  ensureDataDir();
  if (!fs.existsSync(DB_PATH)) {
    const initial = createInitialSeed();
    saveDbRaw(initial);
    return initial;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  return JSON.parse(raw) as DatabaseSchema;
}

function saveDbRaw(db: DatabaseSchema): void {
  ensureDataDir();
  const tmpPath = `${DB_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

/**
 * Releases expired temporary seat reservations and marks expired pending bookings/payments.
 * Returns true if any record was modified.
 */
function sweepExpirations(db: DatabaseSchema, nowMs: number = Date.now()): boolean {
  let changed = false;

  for (const seat of db.seats) {
    if (seat.status === 'reserved' && isSeatHoldExpired(seat, nowMs)) {
      seat.status = 'available';
      seat.reservedByUserId = null;
      seat.reservedBySession = null;
      seat.reservedUntil = null;
      changed = true;
    }
  }

  for (const booking of db.bookings) {
    if (
      booking.status === 'pending' &&
      new Date(booking.expiresAt).getTime() <= nowMs
    ) {
      booking.status = 'expired';
      changed = true;

      const payment = db.payments.find((p) => p.bookingId === booking.id);
      if (payment && payment.status === 'pending') {
        payment.status = 'expired';
      }

      const details = db.bookingDetails.filter((d) => d.bookingId === booking.id);
      for (const detail of details) {
        const seat = db.seats.find((s) => s.id === detail.seatId);
        if (seat && seat.status === 'reserved') {
          seat.status = 'available';
          seat.reservedByUserId = null;
          seat.reservedBySession = null;
          seat.reservedUntil = null;
        }
      }
    }
  }

  return changed;
}

export async function readDb(): Promise<DatabaseSchema> {
  return withTransaction((db) => {
    // sweepExpirations already runs inside withTransaction
    return db;
  }, true);
}

export async function withTransaction<T>(
  fn: (db: DatabaseSchema) => T | Promise<T>,
  readOnly: boolean = false
): Promise<T> {
  const run = txChain.then(async () => {
    const db = loadDbRaw();
    const expiredChanged = sweepExpirations(db);
    if (readOnly) {
      if (expiredChanged) saveDbRaw(db);
      return await fn(db);
    }
    const clone = structuredClone(db);
    const result = await fn(clone);
    saveDbRaw(clone);
    return result;
  });
  txChain = run.catch(() => undefined);
  return run;
}

export function sanitizeUser(user: User & { passwordHash?: string }): User {
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}

export function nextId(items: { id: number }[]): number {
  return items.reduce((max, item) => (item.id > max ? item.id : max), 0) + 1;
}

export function enrichSchedule(
  db: DatabaseSchema,
  schedule: Schedule
): ScheduleEnriched | null {
  const route = db.routes.find((r) => r.id === schedule.routeId);
  const bus = db.buses.find((b) => b.id === schedule.busId);
  if (!route || !bus) return null;

  const originTerminal = db.terminals.find((t) => t.id === route.originTerminalId);
  const destinationTerminal = db.terminals.find(
    (t) => t.id === route.destinationTerminalId
  );
  const busClass = db.busClasses.find((c) => c.id === bus.busClassId);
  if (!originTerminal || !destinationTerminal || !busClass) return null;

  const scheduleSeats = db.seats.filter((s) => s.scheduleId === schedule.id);
  const availableSeatsCount = scheduleSeats.filter(
    (s) => s.status === 'available'
  ).length;

  return {
    ...schedule,
    originTerminal,
    destinationTerminal,
    bus,
    busClass,
    distanceKm: route.distanceKm,
    estimatedMinutes: route.estimatedMinutes,
    availableSeatsCount,
    totalSeatsCount: scheduleSeats.length,
  };
}

export function enrichBooking(
  db: DatabaseSchema,
  booking: Booking
): BookingSummaryEnriched | null {
  const schedRaw = db.schedules.find((s) => s.id === booking.scheduleId);
  if (!schedRaw) return null;
  const schedule = enrichSchedule(db, schedRaw);
  if (!schedule) return null;

  const details = db.bookingDetails.filter((d) => d.bookingId === booking.id);
  const payment = db.payments.find((p) => p.bookingId === booking.id) ?? null;
  const ticket = db.tickets.find((t) => t.bookingId === booking.id) ?? null;
  const checkIn = ticket
    ? db.checkIns.find((c) => c.ticketId === ticket.id) ?? null
    : null;

  return {
    booking,
    schedule,
    details,
    payment,
    ticket,
    checkIn,
  };
}

export function getUserLoyaltyBalance(db: DatabaseSchema, userId: number): number {
  return db.loyaltyPoints
    .filter((lp) => lp.userId === userId)
    .reduce((sum, lp) => sum + lp.points, 0);
}
