import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingPricing,
  canCheckInTicket,
  canReserveSeats,
  generateSeatGridConfig,
  getEffectiveSeatStatus,
} from './bookingLogic';
import type { Booking, CheckIn, Seat, Ticket, Voucher } from './types';

test('generateSeatGridConfig creates expected 2-2 seat numbers', () => {
  const seats = generateSeatGridConfig('2-2', 8);
  assert.equal(seats.length, 8);
  assert.deepEqual(
    seats.map((s) => s.seatNumber),
    ['1A', '1B', '1C', '1D', '2A', '2B', '2C', '2D']
  );
  assert.equal(seats[0].aisleAfterCol, 2);
});

test('canReserveSeats blocks double-booking and active foreign holds but allows expired holds', () => {
  const now = new Date('2026-11-24T10:00:00Z').getTime();
  const seats: Seat[] = [
    {
      id: 1,
      scheduleId: 1,
      seatNumber: '1A',
      row: 1,
      col: 1,
      aisleAfterCol: 2,
      status: 'booked',
      reservedByUserId: 9,
      reservedBySession: null,
      reservedUntil: null,
    },
    {
      id: 2,
      scheduleId: 1,
      seatNumber: '1B',
      row: 1,
      col: 2,
      aisleAfterCol: 2,
      status: 'reserved',
      reservedByUserId: 2,
      reservedBySession: null,
      reservedUntil: '2026-11-24T10:05:00Z',
    },
    {
      id: 3,
      scheduleId: 1,
      seatNumber: '1C',
      row: 1,
      col: 3,
      aisleAfterCol: 2,
      status: 'reserved',
      reservedByUserId: 2,
      reservedBySession: null,
      reservedUntil: '2026-11-24T09:59:00Z', // expired
    },
  ];

  assert.equal(getEffectiveSeatStatus(seats[2], now), 'available');
  assert.equal(canReserveSeats(seats, [1], 'user:5', now).ok, false);
  assert.equal(canReserveSeats(seats, [2], 'user:5', now).ok, false);
  assert.equal(canReserveSeats(seats, [2], 'user:2', now).ok, true);
  assert.equal(canReserveSeats(seats, [3], 'user:5', now).ok, true);
});

test('calculateBookingPricing applies percentage voucher cap and loyalty points cap correctly', () => {
  const voucher: Voucher = {
    id: 1,
    code: 'DANUAR20',
    title: 'Diskon 20%',
    description: 'Diskon spesial',
    discountType: 'percent',
    discountValue: 20,
    maxDiscount: 50000,
    minPurchase: 150000,
    quota: 100,
    usedCount: 5,
    validUntil: '2027-01-01T00:00:00Z',
    isActive: true,
  };

  const result = calculateBookingPricing({
    seatPrice: 200000,
    seatCount: 2, // 400.000
    voucher, // 20% = 80.000 -> capped at 50.000 -> afterVoucher = 350.000
    availableUserPoints: 2000, // worth 200.000, capped at 30% of 350.000 = 105.000 (1050 pts)
    requestedRedeemPoints: 1500,
    nowMs: new Date('2026-11-24T00:00:00Z').getTime(),
  });

  assert.equal(result.subtotal, 400000);
  assert.equal(result.voucherApplied, true);
  assert.equal(result.voucherDiscount, 50000);
  assert.equal(result.pointsRedeemed, 1050);
  assert.equal(result.pointsDiscount, 105000);
  assert.equal(result.totalAmount, 245000);
  assert.equal(result.earnedPoints, 24);
});

test('canCheckInTicket enforces confirmed booking and single-use check-in', () => {
  const booking: Booking = {
    id: 1,
    bookingCode: 'DT-20261124-1001',
    userId: 1,
    scheduleId: 1,
    contactName: 'Budi',
    contactEmail: 'budi@example.com',
    contactPhone: '08123',
    voucherId: null,
    voucherCode: null,
    subtotal: 250000,
    discountAmount: 0,
    pointsRedeemed: 0,
    pointsDiscount: 0,
    totalAmount: 250000,
    status: 'confirmed',
    expiresAt: '2026-11-24T10:10:00Z',
    createdAt: '2026-11-24T10:00:00Z',
  };

  const ticket: Ticket = {
    id: 10,
    bookingId: 1,
    ticketNumber: 'TKT-DT-1001',
    qrToken: 'QR-SECRET-123',
    status: 'active',
    issuedAt: '2026-11-24T10:02:00Z',
  };

  assert.equal(canCheckInTicket(ticket, booking, []).ok, true);

  const priorCheckIns: CheckIn[] = [
    {
      id: 1,
      ticketId: 10,
      officerId: 3,
      officerName: 'Petugas Terminal',
      checkedInAt: '2026-11-24T14:00:00Z',
      terminalNote: 'Gate 2',
    },
  ];

  const secondAttempt = canCheckInTicket(
    { ...ticket, status: 'checked_in' },
    booking,
    priorCheckIns
  );
  assert.equal(secondAttempt.ok, false);
  assert.match(secondAttempt.error ?? '', /Check-in ganda ditolak/);
});
