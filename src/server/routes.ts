import crypto from 'node:crypto';
import express from 'express';
import {
  SEAT_HOLD_MINUTES,
  calculateBookingPricing,
  canCheckInTicket,
  canReserveSeats,
  generateSeatGridConfig,
  getEffectiveSeatStatus,
} from '../shared/bookingLogic.ts';
import type {
  BookingDetail,
  Bus,
  IdDocumentType,
  PaymentMethod,
  Schedule,
  UserRole,
} from '../shared/types.ts';
import {
  type AuthenticatedRequest,
  hashPassword,
  optionalAuth,
  requireAuth,
  requireRole,
  signSessionToken,
  verifyPassword,
} from './auth.ts';
import {
  enrichBooking,
  enrichSchedule,
  getUserLoyaltyBalance,
  nextId,
  readDb,
  sanitizeUser,
  withTransaction,
} from './store.ts';

export const apiRouter = express.Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'danuartrans',
    timestamp: new Date().toISOString(),
  });
});

function resolveActorKey(
  req: AuthenticatedRequest,
  holdSessionId?: string
): { actorKey: string; userId: number | null; sessionId: string | null } {
  if (req.auth) {
    return {
      actorKey: `user:${req.auth.userId}`,
      userId: req.auth.userId,
      sessionId: holdSessionId ?? null,
    };
  }
  const safeSession = (holdSessionId ?? 'guest').slice(0, 80);
  return {
    actorKey: `session:${safeSession}`,
    userId: null,
    sessionId: safeSession,
  };
}

// ---------------------------------------------------------------------------
// PUBLIC META & SCHEDULE SEARCH
// ---------------------------------------------------------------------------

apiRouter.get('/meta', async (_req, res) => {
  try {
    const db = await readDb();
    const popularRoutes = db.routes
      .filter((r) => r.isPopular)
      .map((r) => {
        const origin = db.terminals.find((t) => t.id === r.originTerminalId)!;
        const destination = db.terminals.find((t) => t.id === r.destinationTerminalId)!;
        return { ...r, origin, destination };
      });
    const activeVouchers = db.vouchers.filter(
      (v) => v.isActive && new Date(v.validUntil).getTime() > Date.now()
    );
    res.json({
      terminals: db.terminals,
      busClasses: db.busClasses,
      routes: db.routes,
      popularRoutes,
      vouchers: activeVouchers,
      reviews: db.reviews.slice(0, 6),
    });
  } catch (err) {
    console.error('GET /api/meta failed:', err);
    res.status(500).json({ error: 'Gagal memuat data referensi DanuarTrans.' });
  }
});

apiRouter.get('/schedules', async (req, res) => {
  try {
    const db = await readDb();
    const originCity = String(req.query.originCity ?? '').trim().toLowerCase();
    const destinationCity = String(req.query.destinationCity ?? '').trim().toLowerCase();
    const dateStr = String(req.query.date ?? '').trim(); // YYYY-MM-DD
    const busClassId = req.query.busClassId ? Number(req.query.busClassId) : null;
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const timeSlot = String(req.query.timeSlot ?? '').trim(); // pagi | siang | malam
    const minSeats = req.query.minSeats ? Number(req.query.minSeats) : 1;

    const results = db.schedules
      .filter((s) => s.status === 'scheduled' || s.status === 'boarding')
      .map((s) => enrichSchedule(db, s))
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .filter((item) => {
        if (
          originCity &&
          !item.originTerminal.city.toLowerCase().includes(originCity) &&
          !item.originTerminal.name.toLowerCase().includes(originCity)
        ) {
          return false;
        }
        if (
          destinationCity &&
          !item.destinationTerminal.city.toLowerCase().includes(destinationCity) &&
          !item.destinationTerminal.name.toLowerCase().includes(destinationCity)
        ) {
          return false;
        }
        if (dateStr) {
          const depLocal = new Date(item.departureTime);
          const y = depLocal.getFullYear();
          const m = String(depLocal.getMonth() + 1).padStart(2, '0');
          const d = String(depLocal.getDate()).padStart(2, '0');
          if (`${y}-${m}-${d}` !== dateStr) return false;
        }
        if (busClassId && item.busClass.id !== busClassId) return false;
        if (minPrice !== null && !Number.isNaN(minPrice) && item.price < minPrice) return false;
        if (maxPrice !== null && !Number.isNaN(maxPrice) && item.price > maxPrice) return false;
        if (timeSlot) {
          const hour = new Date(item.departureTime).getHours();
          if (timeSlot === 'pagi' && (hour < 5 || hour >= 12)) return false;
          if (timeSlot === 'siang' && (hour < 12 || hour >= 17)) return false;
          if (timeSlot === 'malam' && hour >= 5 && hour < 17) return false;
        }
        if (item.availableSeatsCount < minSeats) return false;
        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()
      );

    res.json({ schedules: results });
  } catch (err) {
    console.error('GET /api/schedules failed:', err);
    res.status(500).json({ error: 'Gagal mencari jadwal bus.' });
  }
});

apiRouter.get('/schedules/:id/seats', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const scheduleId = Number(req.params.id);
    const holdSessionId = String(req.query.holdSessionId ?? '');
    const actor = resolveActorKey(req, holdSessionId);
    const db = await readDb();
    const rawSched = db.schedules.find((s) => s.id === scheduleId);
    if (!rawSched) {
      res.status(404).json({ error: 'Jadwal keberangkatan tidak ditemukan.' });
      return;
    }
    const schedule = enrichSchedule(db, rawSched);
    const nowMs = Date.now();
    const seats = db.seats
      .filter((s) => s.scheduleId === scheduleId)
      .sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col))
      .map((seat) => {
        const eff = getEffectiveSeatStatus(seat, nowMs);
        const holder =
          seat.reservedByUserId !== null
            ? `user:${seat.reservedByUserId}`
            : `session:${seat.reservedBySession ?? ''}`;
        const ownedByMe =
          eff === 'reserved' &&
          (holder === actor.actorKey ||
            (holdSessionId && seat.reservedBySession === holdSessionId));
        return {
          ...seat,
          status: eff,
          ownedByMe,
        };
      });

    res.json({ schedule, seats });
  } catch (err) {
    console.error('GET /api/schedules/:id/seats failed:', err);
    res.status(500).json({ error: 'Gagal memuat peta kursi.' });
  }
});

apiRouter.post('/vouchers/validate', async (req, res) => {
  try {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const subtotal = Number(req.body?.subtotal ?? 0);
    if (!code) {
      res.status(400).json({ error: 'Masukkan kode voucher terlebih dahulu.' });
      return;
    }
    const db = await readDb();
    const voucher = db.vouchers.find((v) => v.code.toUpperCase() === code) ?? null;
    if (!voucher) {
      res.status(404).json({ error: `Kode voucher "${code}" tidak ditemukan.` });
      return;
    }
    const pricing = calculateBookingPricing({
      seatPrice: subtotal,
      seatCount: 1,
      voucher,
      availableUserPoints: 0,
      requestedRedeemPoints: 0,
    });
    if (!pricing.voucherApplied) {
      res.status(400).json({ error: pricing.voucherReason ?? 'Voucher tidak memenuhi syarat.' });
      return;
    }
    res.json({ voucher, discountAmount: pricing.voucherDiscount });
  } catch (err) {
    console.error('POST /api/vouchers/validate failed:', err);
    res.status(500).json({ error: 'Gagal memvalidasi voucher.' });
  }
});

// ---------------------------------------------------------------------------
// AUTHENTICATION & PROFILE
// ---------------------------------------------------------------------------

apiRouter.post('/auth/register', async (req, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const phone = String(req.body?.phone ?? '').trim();
    const password = String(req.body?.password ?? '');

    if (name.length < 2) {
      res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Format email tidak valid.' });
      return;
    }
    if (phone.length < 8) {
      res.status(400).json({ error: 'Nomor HP tidak valid.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Kata sandi minimal 6 karakter.' });
      return;
    }

    const result = await withTransaction((db) => {
      if (db.users.some((u) => u.email.toLowerCase() === email)) {
        throw new Error('EMAIL_EXISTS');
      }
      const nowIso = new Date().toISOString();
      const newUser = {
        id: nextId(db.users),
        name,
        email,
        phone,
        passwordHash: hashPassword(password),
        role: 'customer' as const,
        createdAt: nowIso,
      };
      db.users.push(newUser);
      db.loyaltyPoints.push({
        id: nextId(db.loyaltyPoints),
        userId: newUser.id,
        bookingId: null,
        points: 100,
        type: 'bonus',
        description: 'Bonus selamat datang anggota baru DanuarTrans',
        createdAt: nowIso,
      });
      db.notifications.push({
        id: nextId(db.notifications),
        userId: newUser.id,
        title: 'Selamat Datang di DanuarTrans',
        message: 'Akun Anda aktif dengan bonus +100 poin reward perjalanan.',
        type: 'promo',
        isRead: false,
        createdAt: nowIso,
      });
      return sanitizeUser(newUser);
    });

    const token = signSessionToken(result);
    res.status(201).json({ token, user: result });
  } catch (err: unknown) {
    if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
      res.status(409).json({ error: 'Email sudah terdaftar. Silakan login.' });
      return;
    }
    console.error('POST /api/auth/register failed:', err);
    res.status(500).json({ error: 'Gagal mendaftarkan akun.' });
  }
});

apiRouter.post('/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!email || !password) {
      res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
      return;
    }
    const db = await readDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
      return;
    }
    const safe = sanitizeUser(user);
    const token = signSessionToken(safe);
    res.json({ token, user: safe });
  } catch (err) {
    console.error('POST /api/auth/login failed:', err);
    res.status(500).json({ error: 'Gagal melakukan login.' });
  }
});

apiRouter.post('/auth/demo-login', async (req, res) => {
  try {
    const role = String(req.body?.role ?? '') as UserRole;
    if (!['customer', 'admin', 'petugas'].includes(role)) {
      res.status(400).json({ error: 'Peran demo tidak valid.' });
      return;
    }
    const db = await readDb();
    const user = db.users.find((u) => u.role === role);
    if (!user) {
      res.status(404).json({ error: 'Akun demo tidak tersedia.' });
      return;
    }
    const safe = sanitizeUser(user);
    const token = signSessionToken(safe);
    res.json({ token, user: safe });
  } catch (err) {
    console.error('POST /api/auth/demo-login failed:', err);
    res.status(500).json({ error: 'Gagal masuk dengan akun demo.' });
  }
});

apiRouter.get('/auth/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = await readDb();
    const user = db.users.find((u) => u.id === req.auth!.userId);
    if (!user) {
      res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
      return;
    }
    const pointsBalance = getUserLoyaltyBalance(db, user.id);
    const unreadNotifications = db.notifications.filter(
      (n) => n.userId === user.id && !n.isRead
    ).length;
    res.json({
      user: sanitizeUser(user),
      pointsBalance,
      unreadNotifications,
    });
  } catch (err) {
    console.error('GET /api/auth/me failed:', err);
    res.status(500).json({ error: 'Gagal memuat profil pengguna.' });
  }
});

apiRouter.patch('/auth/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const name = String(req.body?.name ?? '').trim();
    const phone = String(req.body?.phone ?? '').trim();
    if (name.length < 2 || phone.length < 8) {
      res.status(400).json({ error: 'Nama dan nomor HP wajib diisi dengan benar.' });
      return;
    }
    const updated = await withTransaction((db) => {
      const user = db.users.find((u) => u.id === req.auth!.userId);
      if (!user) throw new Error('USER_NOT_FOUND');
      user.name = name;
      user.phone = phone;
      return sanitizeUser(user);
    });
    res.json({ user: updated });
  } catch (err) {
    console.error('PATCH /api/auth/profile failed:', err);
    res.status(500).json({ error: 'Gagal memperbarui profil.' });
  }
});

// ---------------------------------------------------------------------------
// SEAT RESERVATION & BOOKING CHECKOUT (ATOMIC TRANSACTION)
// ---------------------------------------------------------------------------

apiRouter.post('/seats/reserve', optionalAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const scheduleId = Number(req.body?.scheduleId);
    const seatIds = Array.isArray(req.body?.seatIds)
      ? req.body.seatIds.map(Number)
      : [];
    const holdSessionId = String(req.body?.holdSessionId ?? '').trim();

    if (!scheduleId || !holdSessionId) {
      res.status(400).json({ error: 'Jadwal dan sesi reservasi wajib disertakan.' });
      return;
    }

    const actor = resolveActorKey(req, holdSessionId);
    const reservedUntil = new Date(
      Date.now() + SEAT_HOLD_MINUTES * 60 * 1000
    ).toISOString();

    const seatsResult = await withTransaction((db) => {
      const sched = db.schedules.find((s) => s.id === scheduleId);
      if (!sched) throw new Error('NOT_FOUND:Jadwal tidak ditemukan.');

      const scheduleSeats = db.seats.filter((s) => s.scheduleId === scheduleId);

      // Release previous temporary holds owned by this actor on this schedule that are not in active bookings
      const pendingBookingSeatIds = new Set(
        db.bookings
          .filter((b) => b.status === 'pending')
          .flatMap((b) =>
            db.bookingDetails
              .filter((d) => d.bookingId === b.id)
              .map((d) => d.seatId)
          )
      );

      for (const s of scheduleSeats) {
        const holder =
          s.reservedByUserId !== null
            ? `user:${s.reservedByUserId}`
            : `session:${s.reservedBySession ?? ''}`;
        if (
          s.status === 'reserved' &&
          (holder === actor.actorKey || s.reservedBySession === holdSessionId) &&
          !pendingBookingSeatIds.has(s.id) &&
          !seatIds.includes(s.id)
        ) {
          s.status = 'available';
          s.reservedByUserId = null;
          s.reservedBySession = null;
          s.reservedUntil = null;
        }
      }

      if (seatIds.length === 0) {
        return { reservedUntil: null, reservedSeats: [] };
      }

      const check = canReserveSeats(scheduleSeats, seatIds, actor.actorKey);
      if (!check.ok) {
        throw new Error(`CONFLICT:${check.error}`);
      }

      const reservedSeats = [];
      for (const sid of seatIds) {
        const seat = scheduleSeats.find((s) => s.id === sid)!;
        seat.status = 'reserved';
        seat.reservedByUserId = actor.userId;
        seat.reservedBySession = actor.sessionId;
        seat.reservedUntil = reservedUntil;
        reservedSeats.push(seat);
      }

      return { reservedUntil, reservedSeats };
    });

    res.json(seatsResult);
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      res.status(409).json({ error: err.message.slice(9) });
      return;
    }
    if (err instanceof Error && err.message.startsWith('NOT_FOUND:')) {
      res.status(404).json({ error: err.message.slice(10) });
      return;
    }
    console.error('POST /api/seats/reserve failed:', err);
    res.status(500).json({ error: 'Gagal mengunci kursi sementara.' });
  }
});

apiRouter.post('/bookings', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const scheduleId = Number(req.body?.scheduleId);
    const holdSessionId = String(req.body?.holdSessionId ?? '');
    const contactName = String(req.body?.contactName ?? '').trim();
    const contactEmail = String(req.body?.contactEmail ?? '').trim();
    const contactPhone = String(req.body?.contactPhone ?? '').trim();
    const voucherCode = String(req.body?.voucherCode ?? '').trim().toUpperCase();
    const redeemPoints = Number(req.body?.redeemPoints ?? 0);
    const paymentMethod = String(req.body?.paymentMethod ?? 'QRIS') as PaymentMethod;
    const passengers = Array.isArray(req.body?.passengers) ? req.body.passengers : [];

    if (!scheduleId || passengers.length === 0) {
      res.status(400).json({ error: 'Jadwal dan data penumpang wajib diisi.' });
      return;
    }
    if (!contactName || !contactEmail || !contactPhone) {
      res.status(400).json({ error: 'Data kontak pemesan wajib lengkap.' });
      return;
    }

    const validMethods: PaymentMethod[] = [
      'QRIS',
      'VA_BCA',
      'VA_MANDIRI',
      'VA_BNI',
      'EWALLET_GOPAY',
      'EWALLET_OVO',
    ];
    if (!validMethods.includes(paymentMethod)) {
      res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
      return;
    }

    const userId = req.auth!.userId;
    const seatIds = passengers.map((p: { seatId: number }) => Number(p.seatId));

    for (const p of passengers) {
      if (!p.passengerName || String(p.passengerName).trim().length < 2) {
        res.status(400).json({ error: 'Setiap penumpang wajib memiliki nama lengkap.' });
        return;
      }
      if (!p.passengerIdNumber || String(p.passengerIdNumber).trim().length < 5) {
        res.status(400).json({ error: 'Nomor identitas penumpang wajib diisi minimal 5 karakter.' });
        return;
      }
    }

    const summary = await withTransaction((db) => {
      const sched = db.schedules.find((s) => s.id === scheduleId);
      if (!sched) throw new Error('BAD:Jadwal tidak ditemukan.');

      const scheduleSeats = db.seats.filter((s) => s.scheduleId === scheduleId);

      // Allow seat held either by user:<id> OR by matching holdSessionId
      for (const sid of seatIds) {
        const s = scheduleSeats.find((item) => item.id === sid);
        if (!s) throw new Error(`BAD:Kursi ID ${sid} tidak valid.`);
        if (s.status === 'reserved' && holdSessionId && s.reservedBySession === holdSessionId) {
          s.reservedByUserId = userId;
        }
      }

      const check = canReserveSeats(scheduleSeats, seatIds, `user:${userId}`);
      if (!check.ok) {
        throw new Error(`CONFLICT:${check.error}`);
      }

      const voucher = voucherCode
        ? db.vouchers.find((v) => v.code.toUpperCase() === voucherCode) ?? null
        : null;
      if (voucherCode && !voucher) {
        throw new Error(`BAD:Kode voucher "${voucherCode}" tidak ditemukan.`);
      }

      const availablePoints = getUserLoyaltyBalance(db, userId);
      const pricing = calculateBookingPricing({
        seatPrice: sched.price,
        seatCount: seatIds.length,
        voucher,
        availableUserPoints: availablePoints,
        requestedRedeemPoints: redeemPoints,
      });

      if (voucher && !pricing.voucherApplied) {
        throw new Error(`BAD:${pricing.voucherReason ?? 'Voucher tidak berlaku.'}`);
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const expiresAt = new Date(
        now.getTime() + SEAT_HOLD_MINUTES * 60 * 1000
      ).toISOString();
      const dateCompact = nowIso.slice(0, 10).replace(/-/g, '');
      const randSuffix = crypto.randomInt(1000, 9999);
      const bookingId = nextId(db.bookings);
      const bookingCode = `DT-${dateCompact}-${randSuffix}`;

      // Lock seats for this booking until payment expires
      for (const sid of seatIds) {
        const seat = scheduleSeats.find((s) => s.id === sid)!;
        seat.status = 'reserved';
        seat.reservedByUserId = userId;
        seat.reservedBySession = holdSessionId || null;
        seat.reservedUntil = expiresAt;
      }

      if (voucher && pricing.voucherApplied) {
        voucher.usedCount += 1;
      }

      if (pricing.pointsRedeemed > 0) {
        db.loyaltyPoints.push({
          id: nextId(db.loyaltyPoints),
          userId,
          bookingId,
          points: -pricing.pointsRedeemed,
          type: 'redeem',
          description: `Penukaran poin untuk booking ${bookingCode}`,
          createdAt: nowIso,
        });
      }

      const booking = {
        id: bookingId,
        bookingCode,
        userId,
        scheduleId,
        contactName,
        contactEmail,
        contactPhone,
        voucherId: voucher && pricing.voucherApplied ? voucher.id : null,
        voucherCode: voucher && pricing.voucherApplied ? voucher.code : null,
        subtotal: pricing.subtotal,
        discountAmount: pricing.voucherDiscount,
        pointsRedeemed: pricing.pointsRedeemed,
        pointsDiscount: pricing.pointsDiscount,
        totalAmount: pricing.totalAmount,
        status: 'pending' as const,
        expiresAt,
        createdAt: nowIso,
      };
      db.bookings.push(booking);

      for (const p of passengers) {
        const seat = scheduleSeats.find((s) => s.id === Number(p.seatId))!;
        const detail: BookingDetail = {
          id: nextId(db.bookingDetails),
          bookingId,
          seatId: seat.id,
          seatNumber: seat.seatNumber,
          passengerName: String(p.passengerName).trim(),
          passengerIdType: (['KTP', 'SIM', 'Paspor'].includes(p.passengerIdType)
            ? p.passengerIdType
            : 'KTP') as IdDocumentType,
          passengerIdNumber: String(p.passengerIdNumber).trim(),
          passengerPhone: String(p.passengerPhone ?? contactPhone).trim(),
          fare: sched.price,
        };
        db.bookingDetails.push(detail);
      }

      const payment = {
        id: nextId(db.payments),
        bookingId,
        paymentCode: `PAY-${bookingCode}-${crypto.randomInt(10, 99)}`,
        method: paymentMethod,
        amount: pricing.totalAmount,
        status: 'pending' as const,
        paidAt: null,
        expiresAt,
        createdAt: nowIso,
      };
      db.payments.push(payment);

      db.notifications.push({
        id: nextId(db.notifications),
        userId,
        title: 'Menunggu Pembayaran',
        message: `Booking ${bookingCode} berhasil dibuat. Selesaikan pembayaran sebelum ${new Date(
          expiresAt
        ).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}.`,
        type: 'payment',
        isRead: false,
        createdAt: nowIso,
      });

      return enrichBooking(db, booking)!;
    });

    res.status(201).json(summary);
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      res.status(409).json({ error: err.message.slice(9) });
      return;
    }
    if (err instanceof Error && err.message.startsWith('BAD:')) {
      res.status(400).json({ error: err.message.slice(4) });
      return;
    }
    console.error('POST /api/bookings failed:', err);
    res.status(500).json({ error: 'Gagal membuat pemesanan.' });
  }
});

apiRouter.get('/bookings/:bookingCode', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const bookingCode = String(req.params.bookingCode).trim();
    const db = await readDb();
    const booking = db.bookings.find((b) => b.bookingCode === bookingCode);
    if (!booking) {
      res.status(404).json({ error: 'Kode booking tidak ditemukan.' });
      return;
    }
    if (
      booking.userId !== req.auth!.userId &&
      req.auth!.role !== 'admin' &&
      req.auth!.role !== 'petugas'
    ) {
      res.status(403).json({ error: 'Anda tidak memiliki akses ke booking ini.' });
      return;
    }
    res.json(enrichBooking(db, booking));
  } catch (err) {
    console.error('GET /api/bookings/:bookingCode failed:', err);
    res.status(500).json({ error: 'Gagal memuat detail booking.' });
  }
});

// ---------------------------------------------------------------------------
// PAYMENT SIMULATION (ATOMIC CONFIRMATION OR SEAT RELEASE)
// ---------------------------------------------------------------------------

apiRouter.post(
  '/payments/:paymentCode/simulate',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      const paymentCode = String(req.params.paymentCode).trim();
      const outcome = String(req.body?.outcome ?? '') as 'paid' | 'failed' | 'expired';

      if (!['paid', 'failed', 'expired'].includes(outcome)) {
        res.status(400).json({ error: 'Status simulasi pembayaran tidak valid.' });
        return;
      }

      const result = await withTransaction((db) => {
        const payment = db.payments.find((p) => p.paymentCode === paymentCode);
        if (!payment) throw new Error('NOT_FOUND:Transaksi pembayaran tidak ditemukan.');

        const booking = db.bookings.find((b) => b.id === payment.bookingId);
        if (!booking) throw new Error('NOT_FOUND:Booking tidak ditemukan.');

        if (booking.userId !== req.auth!.userId && req.auth!.role !== 'admin') {
          throw new Error('FORBIDDEN:Akses transaksi ditolak.');
        }

        if (payment.status !== 'pending' || booking.status !== 'pending') {
          return enrichBooking(db, booking)!;
        }

        const nowIso = new Date().toISOString();
        const details = db.bookingDetails.filter((d) => d.bookingId === booking.id);

        if (outcome === 'paid') {
          payment.status = 'paid';
          payment.paidAt = nowIso;
          booking.status = 'confirmed';

          for (const d of details) {
            const seat = db.seats.find((s) => s.id === d.seatId);
            if (seat) {
              seat.status = 'booked';
              seat.reservedUntil = null;
            }
          }

          const existingTicket = db.tickets.find((t) => t.bookingId === booking.id);
          if (!existingTicket) {
            const qrToken = `DTR-QR-${booking.bookingCode}-${crypto
              .randomBytes(6)
              .toString('hex')
              .toUpperCase()}`;
            db.tickets.push({
              id: nextId(db.tickets),
              bookingId: booking.id,
              ticketNumber: `TKT-${booking.bookingCode}`,
              qrToken,
              status: 'active',
              issuedAt: nowIso,
            });
          }

          const earnedPoints = Math.floor(booking.totalAmount / 10000);
          if (earnedPoints > 0) {
            db.loyaltyPoints.push({
              id: nextId(db.loyaltyPoints),
              userId: booking.userId,
              bookingId: booking.id,
              points: earnedPoints,
              type: 'earn',
              description: `Poin perjalanan booking ${booking.bookingCode}`,
              createdAt: nowIso,
            });
          }

          db.notifications.push({
            id: nextId(db.notifications),
            userId: booking.userId,
            title: 'Pembayaran Berhasil — E-Ticket Terbit',
            message: `Booking ${booking.bookingCode} telah dikonfirmasi. Anda memperoleh +${earnedPoints} poin reward.`,
            type: 'booking',
            isRead: false,
            createdAt: nowIso,
          });
        } else {
          // failed or expired -> release seats, refund redeemed points, restore voucher quota
          payment.status = outcome;
          booking.status = outcome === 'expired' ? 'expired' : 'cancelled';

          for (const d of details) {
            const seat = db.seats.find((s) => s.id === d.seatId);
            if (seat && seat.status === 'reserved') {
              seat.status = 'available';
              seat.reservedByUserId = null;
              seat.reservedBySession = null;
              seat.reservedUntil = null;
            }
          }

          if (booking.voucherId) {
            const voucher = db.vouchers.find((v) => v.id === booking.voucherId);
            if (voucher && voucher.usedCount > 0) voucher.usedCount -= 1;
          }

          if (booking.pointsRedeemed > 0) {
            db.loyaltyPoints.push({
              id: nextId(db.loyaltyPoints),
              userId: booking.userId,
              bookingId: booking.id,
              points: booking.pointsRedeemed,
              type: 'bonus',
              description: `Pengembalian poin pembatalan ${booking.bookingCode}`,
              createdAt: nowIso,
            });
          }

          db.notifications.push({
            id: nextId(db.notifications),
            userId: booking.userId,
            title:
              outcome === 'expired'
                ? 'Waktu Pembayaran Kedaluwarsa'
                : 'Pembayaran Gagal',
            message: `Transaksi ${booking.bookingCode} tidak selesai. Kursi telah dibebaskan kembali.`,
            type: 'payment',
            isRead: false,
            createdAt: nowIso,
          });
        }

        return enrichBooking(db, booking)!;
      });

      res.json(result);
    } catch (err: unknown) {
      if (err instanceof Error && err.message.startsWith('NOT_FOUND:')) {
        res.status(404).json({ error: err.message.slice(10) });
        return;
      }
      if (err instanceof Error && err.message.startsWith('FORBIDDEN:')) {
        res.status(403).json({ error: err.message.slice(10) });
        return;
      }
      console.error('POST /api/payments/:paymentCode/simulate failed:', err);
      res.status(500).json({ error: 'Gagal memproses simulasi pembayaran.' });
    }
  }
);

// ---------------------------------------------------------------------------
// CUSTOMER DASHBOARD, REVIEWS & NOTIFICATIONS
// ---------------------------------------------------------------------------

apiRouter.get('/customer/dashboard', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = await readDb();
    const userId = req.auth!.userId;
    const bookings = db.bookings
      .filter((b) => b.userId === userId)
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .map((b) => enrichBooking(db, b))
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const pointsHistory = db.loyaltyPoints
      .filter((lp) => lp.userId === userId)
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    const pointsBalance = getUserLoyaltyBalance(db, userId);

    const notifications = db.notifications
      .filter((n) => n.userId === userId)
      .sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );

    const reviewedBookingIds = db.reviews
      .filter((r) => r.userId === userId)
      .map((r) => r.bookingId);

    res.json({
      bookings,
      pointsBalance,
      pointsHistory,
      notifications,
      reviewedBookingIds,
    });
  } catch (err) {
    console.error('GET /api/customer/dashboard failed:', err);
    res.status(500).json({ error: 'Gagal memuat dashboard pelanggan.' });
  }
});

apiRouter.post('/reviews', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const bookingId = Number(req.body?.bookingId);
    const rating = Number(req.body?.rating);
    const comment = String(req.body?.comment ?? '').trim();

    if (!bookingId || rating < 1 || rating > 5 || comment.length < 5) {
      res.status(400).json({ error: 'Pilih rating 1-5 dan tulis ulasan minimal 5 karakter.' });
      return;
    }

    const review = await withTransaction((db) => {
      const user = db.users.find((u) => u.id === req.auth!.userId);
      const booking = db.bookings.find((b) => b.id === bookingId);
      if (!user || !booking) throw new Error('NOT_FOUND:Booking tidak ditemukan.');
      if (booking.userId !== user.id) {
        throw new Error('FORBIDDEN:Booking ini bukan milik Anda.');
      }
      if (booking.status !== 'confirmed') {
        throw new Error('BAD:Ulasan hanya dapat diberikan untuk tiket yang terkonfirmasi.');
      }
      if (db.reviews.some((r) => r.bookingId === bookingId && r.userId === user.id)) {
        throw new Error('BAD:Anda sudah memberikan ulasan untuk perjalanan ini.');
      }
      const sched = enrichSchedule(db, db.schedules.find((s) => s.id === booking.scheduleId)!);
      if (!sched) throw new Error('NOT_FOUND:Jadwal tidak ditemukan.');

      const item = {
        id: nextId(db.reviews),
        userId: user.id,
        userName: user.name,
        bookingId,
        routeId: sched.routeId,
        routeLabel: `${sched.originTerminal.city} → ${sched.destinationTerminal.city}`,
        busClassName: sched.busClass.name,
        rating,
        comment,
        createdAt: new Date().toISOString(),
      };
      db.reviews.unshift(item);
      return item;
    });

    res.status(201).json({ review });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('BAD:')) {
      res.status(400).json({ error: err.message.slice(4) });
      return;
    }
    if (err instanceof Error && err.message.startsWith('FORBIDDEN:')) {
      res.status(403).json({ error: err.message.slice(10) });
      return;
    }
    console.error('POST /api/reviews failed:', err);
    res.status(500).json({ error: 'Gagal mengirim ulasan.' });
  }
});

apiRouter.post(
  '/notifications/read-all',
  requireAuth,
  async (req: AuthenticatedRequest, res) => {
    try {
      await withTransaction((db) => {
        for (const n of db.notifications) {
          if (n.userId === req.auth!.userId) n.isRead = true;
        }
      });
      res.json({ ok: true });
    } catch (err) {
      console.error('POST /api/notifications/read-all failed:', err);
      res.status(500).json({ error: 'Gagal memperbarui notifikasi.' });
    }
  }
);

// ---------------------------------------------------------------------------
// PETUGAS (TERMINAL OFFICER) QR VERIFICATION & SINGLE-USE CHECK-IN
// ---------------------------------------------------------------------------

apiRouter.get(
  '/petugas/tickets',
  requireAuth,
  requireRole('petugas', 'admin'),
  async (_req, res) => {
    try {
      const db = await readDb();
      const tickets = db.tickets
        .slice()
        .sort(
          (a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime()
        )
        .map((ticket) => {
          const booking = db.bookings.find((b) => b.id === ticket.bookingId)!;
          const summary = enrichBooking(db, booking);
          return summary;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const checkIns = db.checkIns
        .slice()
        .sort(
          (a, b) =>
            new Date(b.checkedInAt).getTime() - new Date(a.checkedInAt).getTime()
        );

      res.json({ tickets, checkIns });
    } catch (err) {
      console.error('GET /api/petugas/tickets failed:', err);
      res.status(500).json({ error: 'Gagal memuat daftar tiket terminal.' });
    }
  }
);

apiRouter.post(
  '/petugas/verify',
  requireAuth,
  requireRole('petugas', 'admin'),
  async (req, res) => {
    try {
      const code = String(req.body?.code ?? '').trim();
      if (!code) {
        res.status(400).json({ error: 'Masukkan kode QR, nomor tiket, atau kode booking.' });
        return;
      }
      const db = await readDb();
      const ticket = db.tickets.find(
        (t) =>
          t.qrToken.toLowerCase() === code.toLowerCase() ||
          t.ticketNumber.toLowerCase() === code.toLowerCase()
      );
      let booking = ticket
        ? db.bookings.find((b) => b.id === ticket.bookingId)
        : db.bookings.find((b) => b.bookingCode.toLowerCase() === code.toLowerCase());

      const resolvedTicket =
        ticket ??
        (booking ? db.tickets.find((t) => t.bookingId === booking!.id) : undefined);

      const check = canCheckInTicket(resolvedTicket, booking, db.checkIns);
      const summary = booking ? enrichBooking(db, booking) : null;

      res.json({
        valid: check.ok,
        message: check.ok
          ? 'Tiket terverifikasi sah dan siap untuk check-in.'
          : check.error,
        summary,
      });
    } catch (err) {
      console.error('POST /api/petugas/verify failed:', err);
      res.status(500).json({ error: 'Gagal memverifikasi tiket.' });
    }
  }
);

apiRouter.post(
  '/petugas/check-in',
  requireAuth,
  requireRole('petugas', 'admin'),
  async (req: AuthenticatedRequest, res) => {
    try {
      const code = String(req.body?.code ?? '').trim();
      const terminalNote = String(req.body?.terminalNote ?? 'Gate Keberangkatan Utama').trim();
      if (!code) {
        res.status(400).json({ error: 'Kode tiket atau QR wajib disertakan.' });
        return;
      }

      const result = await withTransaction((db) => {
        const officer = db.users.find((u) => u.id === req.auth!.userId)!;
        const matchedTicket = db.tickets.find(
          (t) =>
            t.qrToken.toLowerCase() === code.toLowerCase() ||
            t.ticketNumber.toLowerCase() === code.toLowerCase()
        );
        const booking = matchedTicket
          ? db.bookings.find((b) => b.id === matchedTicket.bookingId)
          : db.bookings.find((b) => b.bookingCode.toLowerCase() === code.toLowerCase());
        const ticket =
          matchedTicket ??
          (booking ? db.tickets.find((t) => t.bookingId === booking.id) : undefined);

        const check = canCheckInTicket(ticket, booking, db.checkIns);
        if (!check.ok) {
          throw new Error(`CONFLICT:${check.error}`);
        }

        const nowIso = new Date().toISOString();
        ticket!.status = 'checked_in';
        const checkIn = {
          id: nextId(db.checkIns),
          ticketId: ticket!.id,
          officerId: officer.id,
          officerName: officer.name,
          checkedInAt: nowIso,
          terminalNote,
        };
        db.checkIns.push(checkIn);

        db.notifications.push({
          id: nextId(db.notifications),
          userId: booking!.userId,
          title: 'Check-In Berhasil',
          message: `Tiket ${ticket!.ticketNumber} telah diverifikasi di terminal (${terminalNote}). Selamat menikmati perjalanan!`,
          type: 'checkin',
          isRead: false,
          createdAt: nowIso,
        });

        return {
          checkIn,
          summary: enrichBooking(db, booking!)!,
        };
      });

      res.json(result);
    } catch (err: unknown) {
      if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
        res.status(409).json({ error: err.message.slice(9) });
        return;
      }
      console.error('POST /api/petugas/check-in failed:', err);
      res.status(500).json({ error: 'Gagal memproses check-in tiket.' });
    }
  }
);

// ---------------------------------------------------------------------------
// ADMIN PO DASHBOARD & FULL MASTER CRUD
// ---------------------------------------------------------------------------

apiRouter.get(
  '/admin/overview',
  requireAuth,
  requireRole('admin'),
  async (_req, res) => {
    try {
      const db = await readDb();
      const confirmedBookings = db.bookings.filter((b) => b.status === 'confirmed');
      const totalRevenue = confirmedBookings.reduce((sum, b) => sum + b.totalAmount, 0);
      const totalPassengers = db.bookingDetails.filter((d) =>
        confirmedBookings.some((b) => b.id === d.bookingId)
      ).length;
      const totalSeatsCapacity = db.seats.length;
      const bookedSeatsCount = db.seats.filter((s) => s.status === 'booked').length;
      const occupancyRate =
        totalSeatsCapacity > 0
          ? Math.round((bookedSeatsCount / totalSeatsCapacity) * 100)
          : 0;

      // Chart 1: Revenue by bus class
      const revenueByClassMap = new Map<string, number>();
      for (const b of confirmedBookings) {
        const sched = enrichSchedule(
          db,
          db.schedules.find((s) => s.id === b.scheduleId)!
        );
        if (sched) {
          const prev = revenueByClassMap.get(sched.busClass.name) ?? 0;
          revenueByClassMap.set(sched.busClass.name, prev + b.totalAmount);
        }
      }

      // Chart 2: Bookings by route
      const routeStatsMap = new Map<string, { bookings: number; revenue: number }>();
      for (const b of confirmedBookings) {
        const sched = enrichSchedule(
          db,
          db.schedules.find((s) => s.id === b.scheduleId)!
        );
        if (sched) {
          const label = `${sched.originTerminal.city} → ${sched.destinationTerminal.city}`;
          const cur = routeStatsMap.get(label) ?? { bookings: 0, revenue: 0 };
          cur.bookings += 1;
          cur.revenue += b.totalAmount;
          routeStatsMap.set(label, cur);
        }
      }

      const enrichedSchedules = db.schedules
        .map((s) => enrichSchedule(db, s))
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .sort(
          (a, b) =>
            new Date(a.departureTime).getTime() - new Date(b.departureTime).getTime()
        );

      const enrichedBookings = db.bookings
        .slice()
        .sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
        .map((b) => enrichBooking(db, b))
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const customers = db.users
        .filter((u) => u.role === 'customer')
        .map((u) => ({
          ...sanitizeUser(u),
          pointsBalance: getUserLoyaltyBalance(db, u.id),
          totalBookings: db.bookings.filter((b) => b.userId === u.id).length,
        }));

      res.json({
        kpis: {
          totalRevenue,
          confirmedCount: confirmedBookings.length,
          totalPassengers,
          occupancyRate,
          activeBuses: db.buses.filter((b) => b.status === 'active').length,
          activeSchedules: db.schedules.filter((s) => s.status === 'scheduled').length,
        },
        charts: {
          revenueByClass: Array.from(revenueByClassMap.entries()).map(
            ([label, value]) => ({ label, value })
          ),
          routeStats: Array.from(routeStatsMap.entries()).map(([label, val]) => ({
            label,
            ...val,
          })),
        },
        busClasses: db.busClasses,
        buses: db.buses,
        terminals: db.terminals,
        routes: db.routes,
        schedules: enrichedSchedules,
        vouchers: db.vouchers,
        bookings: enrichedBookings,
        customers,
        reviews: db.reviews,
      });
    } catch (err) {
      console.error('GET /api/admin/overview failed:', err);
      res.status(500).json({ error: 'Gagal memuat dashboard admin.' });
    }
  }
);

// CRUD Buses
apiRouter.post('/admin/buses', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const busClassId = Number(req.body?.busClassId);
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const plateNumber = String(req.body?.plateNumber ?? '').trim().toUpperCase();
    const name = String(req.body?.name ?? '').trim();
    const totalSeats = Number(req.body?.totalSeats);
    const status = req.body?.status === 'maintenance' ? 'maintenance' : 'active';

    if (!busClassId || !code || !plateNumber || !name || !totalSeats || totalSeats < 8) {
      res.status(400).json({ error: 'Data armada bus tidak lengkap atau jumlah kursi minimal 8.' });
      return;
    }

    const bus = await withTransaction((db) => {
      if (db.buses.some((b) => b.code === code || b.plateNumber === plateNumber)) {
        throw new Error('CONFLICT:Kode armada atau nomor polisi sudah terdaftar.');
      }
      const created: Bus = {
        id: nextId(db.buses),
        busClassId,
        code,
        plateNumber,
        name,
        totalSeats,
        status,
      };
      db.buses.push(created);
      return created;
    });
    res.status(201).json({ bus });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      res.status(409).json({ error: err.message.slice(9) });
      return;
    }
    res.status(500).json({ error: 'Gagal menambahkan armada.' });
  }
});

apiRouter.put('/admin/buses/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const bus = await withTransaction((db) => {
      const target = db.buses.find((b) => b.id === id);
      if (!target) throw new Error('NOT_FOUND');
      target.busClassId = Number(req.body?.busClassId ?? target.busClassId);
      target.code = String(req.body?.code ?? target.code).trim().toUpperCase();
      target.plateNumber = String(req.body?.plateNumber ?? target.plateNumber)
        .trim()
        .toUpperCase();
      target.name = String(req.body?.name ?? target.name).trim();
      target.totalSeats = Number(req.body?.totalSeats ?? target.totalSeats);
      target.status = req.body?.status === 'maintenance' ? 'maintenance' : 'active';
      return target;
    });
    res.json({ bus });
  } catch {
    res.status(404).json({ error: 'Armada tidak ditemukan.' });
  }
});

apiRouter.delete('/admin/buses/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    await withTransaction((db) => {
      if (db.schedules.some((s) => s.busId === id)) {
        throw new Error('CONFLICT:Armada sedang dipakai oleh jadwal aktif.');
      }
      db.buses = db.buses.filter((b) => b.id !== id);
    });
    res.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      res.status(409).json({ error: err.message.slice(9) });
      return;
    }
    res.status(500).json({ error: 'Gagal menghapus armada.' });
  }
});

// CRUD Terminals
apiRouter.post('/admin/terminals', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const city = String(req.body?.city ?? '').trim();
    const name = String(req.body?.name ?? '').trim();
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const address = String(req.body?.address ?? '').trim();
    if (!city || !name || !code) {
      res.status(400).json({ error: 'Kota, nama terminal, dan kode wajib diisi.' });
      return;
    }
    const terminal = await withTransaction((db) => {
      if (db.terminals.some((t) => t.code === code)) {
        throw new Error('CONFLICT:Kode terminal sudah ada.');
      }
      const item = { id: nextId(db.terminals), city, name, code, address };
      db.terminals.push(item);
      return item;
    });
    res.status(201).json({ terminal });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      res.status(409).json({ error: err.message.slice(9) });
      return;
    }
    res.status(500).json({ error: 'Gagal menambah terminal.' });
  }
});

apiRouter.delete('/admin/terminals/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    await withTransaction((db) => {
      if (
        db.routes.some(
          (r) => r.originTerminalId === id || r.destinationTerminalId === id
        )
      ) {
        throw new Error('CONFLICT:Terminal masih dipakai oleh rute aktif.');
      }
      db.terminals = db.terminals.filter((t) => t.id !== id);
    });
    res.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      res.status(409).json({ error: err.message.slice(9) });
      return;
    }
    res.status(500).json({ error: 'Gagal menghapus terminal.' });
  }
});

// CRUD Routes
apiRouter.post('/admin/routes', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const originTerminalId = Number(req.body?.originTerminalId);
    const destinationTerminalId = Number(req.body?.destinationTerminalId);
    const distanceKm = Number(req.body?.distanceKm);
    const estimatedMinutes = Number(req.body?.estimatedMinutes);
    const basePrice = Number(req.body?.basePrice);
    const isPopular = Boolean(req.body?.isPopular);

    if (
      !originTerminalId ||
      !destinationTerminalId ||
      originTerminalId === destinationTerminalId ||
      distanceKm <= 0 ||
      estimatedMinutes <= 0 ||
      basePrice <= 0
    ) {
      res.status(400).json({ error: 'Data rute tidak valid atau terminal asal dan tujuan sama.' });
      return;
    }

    const route = await withTransaction((db) => {
      const item = {
        id: nextId(db.routes),
        originTerminalId,
        destinationTerminalId,
        distanceKm,
        estimatedMinutes,
        basePrice,
        isPopular,
      };
      db.routes.push(item);
      return item;
    });
    res.status(201).json({ route });
  } catch {
    res.status(500).json({ error: 'Gagal menambah rute.' });
  }
});

apiRouter.delete('/admin/routes/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    await withTransaction((db) => {
      if (db.schedules.some((s) => s.routeId === id)) {
        throw new Error('CONFLICT:Rute masih memiliki jadwal keberangkatan.');
      }
      db.routes = db.routes.filter((r) => r.id !== id);
    });
    res.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      res.status(409).json({ error: err.message.slice(9) });
      return;
    }
    res.status(500).json({ error: 'Gagal menghapus rute.' });
  }
});

// CRUD Schedules (automatically provisions seat map for the assigned bus!)
apiRouter.post('/admin/schedules', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const routeId = Number(req.body?.routeId);
    const busId = Number(req.body?.busId);
    const departureTime = String(req.body?.departureTime ?? '');
    const arrivalTime = String(req.body?.arrivalTime ?? '');
    const price = Number(req.body?.price);

    if (!routeId || !busId || !departureTime || !arrivalTime || price <= 0) {
      res.status(400).json({ error: 'Lengkapi rute, armada, waktu berangkat/tiba, dan tarif.' });
      return;
    }

    const depMs = new Date(departureTime).getTime();
    const arrMs = new Date(arrivalTime).getTime();
    if (Number.isNaN(depMs) || Number.isNaN(arrMs) || arrMs <= depMs) {
      res.status(400).json({ error: 'Waktu tiba harus lebih akhir dari waktu berangkat.' });
      return;
    }

    const enriched = await withTransaction((db) => {
      const bus = db.buses.find((b) => b.id === busId);
      const route = db.routes.find((r) => r.id === routeId);
      if (!bus || !route) throw new Error('BAD:Bus atau rute tidak ditemukan.');
      const busClass = db.busClasses.find((c) => c.id === bus.busClassId)!;

      const schedule: Schedule = {
        id: nextId(db.schedules),
        routeId,
        busId,
        departureTime: new Date(depMs).toISOString(),
        arrivalTime: new Date(arrMs).toISOString(),
        price,
        status: 'scheduled',
      };
      db.schedules.push(schedule);

      const specs = generateSeatGridConfig(busClass.seatLayout, bus.totalSeats);
      let nextSeatId = nextId(db.seats);
      for (const spec of specs) {
        db.seats.push({
          id: nextSeatId++,
          scheduleId: schedule.id,
          seatNumber: spec.seatNumber,
          row: spec.row,
          col: spec.col,
          aisleAfterCol: spec.aisleAfterCol,
          status: 'available',
          reservedByUserId: null,
          reservedBySession: null,
          reservedUntil: null,
        });
      }

      return enrichSchedule(db, schedule)!;
    });

    res.status(201).json({ schedule: enriched });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('BAD:')) {
      res.status(400).json({ error: err.message.slice(4) });
      return;
    }
    res.status(500).json({ error: 'Gagal menambahkan jadwal.' });
  }
});

apiRouter.put('/admin/schedules/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const updated = await withTransaction((db) => {
      const s = db.schedules.find((item) => item.id === id);
      if (!s) throw new Error('NOT_FOUND');
      if (req.body?.price) s.price = Number(req.body.price);
      if (req.body?.status) s.status = req.body.status;
      return enrichSchedule(db, s);
    });
    res.json({ schedule: updated });
  } catch {
    res.status(404).json({ error: 'Jadwal tidak ditemukan.' });
  }
});

apiRouter.delete('/admin/schedules/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    await withTransaction((db) => {
      if (db.bookings.some((b) => b.scheduleId === id && b.status === 'confirmed')) {
        throw new Error('CONFLICT:Jadwal sudah memiliki tiket terkonfirmasi.');
      }
      db.schedules = db.schedules.filter((s) => s.id !== id);
      db.seats = db.seats.filter((seat) => seat.scheduleId !== id);
    });
    res.json({ ok: true });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      res.status(409).json({ error: err.message.slice(9) });
      return;
    }
    res.status(500).json({ error: 'Gagal menghapus jadwal.' });
  }
});

// CRUD Vouchers
apiRouter.post('/admin/vouchers', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const discountType: 'fixed' | 'percent' =
      req.body?.discountType === 'fixed' ? 'fixed' : 'percent';
    const discountValue = Number(req.body?.discountValue);
    const maxDiscount = Number(req.body?.maxDiscount ?? 0);
    const minPurchase = Number(req.body?.minPurchase ?? 0);
    const quota = Number(req.body?.quota ?? 100);
    const validUntil = String(req.body?.validUntil ?? '');

    if (!code || !title || discountValue <= 0 || !validUntil) {
      res.status(400).json({ error: 'Kode, judul, nilai diskon, dan masa berlaku voucher wajib diisi.' });
      return;
    }

    const voucher = await withTransaction((db) => {
      if (db.vouchers.some((v) => v.code === code)) {
        throw new Error('CONFLICT:Kode voucher sudah digunakan.');
      }
      const item = {
        id: nextId(db.vouchers),
        code,
        title,
        description,
        discountType,
        discountValue,
        maxDiscount,
        minPurchase,
        quota,
        usedCount: 0,
        validUntil: new Date(validUntil).toISOString(),
        isActive: true,
      };
      db.vouchers.push(item);
      return item;
    });
    res.status(201).json({ voucher });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('CONFLICT:')) {
      res.status(409).json({ error: err.message.slice(9) });
      return;
    }
    res.status(500).json({ error: 'Gagal membuat voucher.' });
  }
});

apiRouter.put('/admin/vouchers/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const voucher = await withTransaction((db) => {
      const v = db.vouchers.find((item) => item.id === id);
      if (!v) throw new Error('NOT_FOUND');
      if (typeof req.body?.isActive === 'boolean') v.isActive = req.body.isActive;
      return v;
    });
    res.json({ voucher });
  } catch {
    res.status(404).json({ error: 'Voucher tidak ditemukan.' });
  }
});

apiRouter.delete('/admin/vouchers/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const id = Number(req.params.id);
    await withTransaction((db) => {
      db.vouchers = db.vouchers.filter((v) => v.id !== id);
    });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal menghapus voucher.' });
  }
});
