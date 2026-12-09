import type {
  Booking,
  CheckIn,
  Seat,
  SeatLayoutType,
  Ticket,
  Voucher,
} from './types';

export const SEAT_HOLD_MINUTES = 10;
export const POINT_VALUE_IDR = 100; // 1 poin = Rp 100
export const MAX_POINT_DISCOUNT_RATIO = 0.3; // Maksimal 30% dari tagihan setelah voucher
export const EARN_IDR_PER_POINT = 10000; // 1 poin per Rp 10.000

export interface GeneratedSeatSpec {
  seatNumber: string;
  row: number;
  col: number;
  aisleAfterCol: number;
}

export function generateSeatGridConfig(
  layout: SeatLayoutType,
  totalSeats: number
): GeneratedSeatSpec[] {
  const colsPerRow = layout === '2-2' ? 4 : layout === '2-1' ? 3 : 2;
  const aisleAfterCol = layout === '2-2' ? 2 : layout === '2-1' ? 2 : 1;
  const colLetters = ['A', 'B', 'C', 'D'];
  const specs: GeneratedSeatSpec[] = [];

  for (let i = 0; i < totalSeats; i++) {
    const row = Math.floor(i / colsPerRow) + 1;
    const col = (i % colsPerRow) + 1;
    specs.push({
      seatNumber: `${row}${colLetters[col - 1]}`,
      row,
      col,
      aisleAfterCol,
    });
  }
  return specs;
}

export function isSeatHoldExpired(seat: Seat, nowMs: number = Date.now()): boolean {
  if (seat.status !== 'reserved') return false;
  if (!seat.reservedUntil) return true;
  return new Date(seat.reservedUntil).getTime() <= nowMs;
}

export function getEffectiveSeatStatus(
  seat: Seat,
  nowMs: number = Date.now()
): 'available' | 'reserved' | 'booked' {
  if (seat.status === 'booked') return 'booked';
  if (seat.status === 'reserved') {
    return isSeatHoldExpired(seat, nowMs) ? 'available' : 'reserved';
  }
  return 'available';
}

export interface SeatReservationValidation {
  ok: boolean;
  error?: string;
}

export function canReserveSeats(
  scheduleSeats: Seat[],
  requestedSeatIds: number[],
  actorKey: string,
  nowMs: number = Date.now()
): SeatReservationValidation {
  if (requestedSeatIds.length === 0) {
    return { ok: false, error: 'Pilih minimal 1 kursi untuk melanjutkan.' };
  }
  if (requestedSeatIds.length > 6) {
    return { ok: false, error: 'Maksimal 6 kursi per transaksi pemesanan.' };
  }

  const uniqueIds = new Set(requestedSeatIds);
  if (uniqueIds.size !== requestedSeatIds.length) {
    return { ok: false, error: 'Terdapat duplikasi nomor kursi dalam permintaan.' };
  }

  const seatMap = new Map(scheduleSeats.map((s) => [s.id, s]));

  for (const seatId of requestedSeatIds) {
    const seat = seatMap.get(seatId);
    if (!seat) {
      return { ok: false, error: `Kursi ID ${seatId} tidak ditemukan pada jadwal ini.` };
    }
    const effective = getEffectiveSeatStatus(seat, nowMs);
    if (effective === 'booked') {
      return {
        ok: false,
        error: `Kursi ${seat.seatNumber} sudah terisi oleh penumpang lain.`,
      };
    }
    if (effective === 'reserved') {
      const holder =
        seat.reservedByUserId !== null
          ? `user:${seat.reservedByUserId}`
          : `session:${seat.reservedBySession ?? ''}`;
      if (holder !== actorKey) {
        return {
          ok: false,
          error: `Kursi ${seat.seatNumber} sedang direservasi penumpang lain.`,
        };
      }
    }
  }

  return { ok: true };
}

export interface PricingInput {
  seatPrice: number;
  seatCount: number;
  voucher: Voucher | null;
  availableUserPoints: number;
  requestedRedeemPoints: number;
  nowMs?: number;
}

export interface PricingBreakdown {
  subtotal: number;
  voucherDiscount: number;
  voucherApplied: boolean;
  voucherReason?: string;
  pointsRedeemed: number;
  pointsDiscount: number;
  totalAmount: number;
  earnedPoints: number;
}

export function calculateBookingPricing(input: PricingInput): PricingBreakdown {
  const nowMs = input.nowMs ?? Date.now();
  const subtotal = Math.max(0, Math.round(input.seatPrice * input.seatCount));

  let voucherDiscount = 0;
  let voucherApplied = false;
  let voucherReason: string | undefined;

  if (input.voucher) {
    const v = input.voucher;
    if (!v.isActive) {
      voucherReason = 'Voucher tidak aktif.';
    } else if (new Date(v.validUntil).getTime() < nowMs) {
      voucherReason = 'Voucher sudah kedaluwarsa.';
    } else if (v.usedCount >= v.quota) {
      voucherReason = 'Kuota voucher sudah habis.';
    } else if (subtotal < v.minPurchase) {
      voucherReason = `Minimal transaksi Rp ${v.minPurchase.toLocaleString('id-ID')}.`;
    } else {
      voucherApplied = true;
      if (v.discountType === 'percent') {
        const raw = Math.round((subtotal * v.discountValue) / 100);
        voucherDiscount = v.maxDiscount > 0 ? Math.min(raw, v.maxDiscount) : raw;
      } else {
        voucherDiscount = Math.min(v.discountValue, subtotal);
      }
    }
  }

  const afterVoucher = Math.max(0, subtotal - voucherDiscount);
  const maxPointDiscount = Math.floor(afterVoucher * MAX_POINT_DISCOUNT_RATIO);
  const maxAllowedPointsByRatio = Math.floor(maxPointDiscount / POINT_VALUE_IDR);
  const safeRequested = Math.max(0, Math.floor(input.requestedRedeemPoints));
  const pointsRedeemed = Math.min(
    safeRequested,
    Math.max(0, input.availableUserPoints),
    maxAllowedPointsByRatio
  );
  const pointsDiscount = pointsRedeemed * POINT_VALUE_IDR;
  const totalAmount = Math.max(0, afterVoucher - pointsDiscount);
  const earnedPoints = Math.floor(totalAmount / EARN_IDR_PER_POINT);

  return {
    subtotal,
    voucherDiscount,
    voucherApplied,
    voucherReason,
    pointsRedeemed,
    pointsDiscount,
    totalAmount,
    earnedPoints,
  };
}

export interface CheckInValidationResult {
  ok: boolean;
  error?: string;
}

export function canCheckInTicket(
  ticket: Ticket | undefined,
  booking: Booking | undefined,
  existingCheckIns: CheckIn[]
): CheckInValidationResult {
  if (!ticket) {
    return { ok: false, error: 'Kode QR atau nomor tiket tidak ditemukan.' };
  }
  if (!booking) {
    return { ok: false, error: 'Data pemesanan terkait tiket tidak ditemukan.' };
  }
  if (booking.status !== 'confirmed') {
    return {
      ok: false,
      error: `Tiket belum dapat digunakan karena status booking adalah "${booking.status}".`,
    };
  }
  if (ticket.status === 'cancelled') {
    return { ok: false, error: 'Tiket telah dibatalkan.' };
  }
  const prior = existingCheckIns.find((c) => c.ticketId === ticket.id);
  if (ticket.status === 'checked_in' || prior) {
    const timeText = prior
      ? new Date(prior.checkedInAt).toLocaleString('id-ID')
      : 'sebelumnya';
    return {
      ok: false,
      error: `Tiket sudah digunakan untuk check-in pada ${timeText}. Check-in ganda ditolak.`,
    };
  }
  return { ok: true };
}

export function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}
