import type {
  BookingSummaryEnriched,
  Bus,
  BusClass,
  CheckIn,
  LoyaltyPoint,
  NotificationItem,
  PaymentMethod,
  Review,
  Route,
  ScheduleEnriched,
  Seat,
  Terminal,
  User,
  UserRole,
  Voucher,
} from '../shared/types';

let memoryToken: string | null = null;
let holdSessionId: string | null = null;

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getHoldSessionId(): string {
  if (!holdSessionId) {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    holdSessionId = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return holdSessionId;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Terjadi kesalahan (${res.status})`);
  }
  return data as T;
}

export interface MetaResponse {
  terminals: Terminal[];
  busClasses: BusClass[];
  routes: Route[];
  popularRoutes: (Route & { origin: Terminal; destination: Terminal })[];
  vouchers: Voucher[];
  reviews: Review[];
}

export interface SeatWithHold extends Seat {
  ownedByMe: boolean;
}

export const api = {
  getMeta: () => apiFetch<MetaResponse>('/api/meta'),

  searchSchedules: (params: {
    originCity?: string;
    destinationCity?: string;
    date?: string;
    busClassId?: number | '';
    minPrice?: number | '';
    maxPrice?: number | '';
    timeSlot?: string;
    minSeats?: number;
  }) => {
    const qs = new URLSearchParams();
    if (params.originCity) qs.set('originCity', params.originCity);
    if (params.destinationCity) qs.set('destinationCity', params.destinationCity);
    if (params.date) qs.set('date', params.date);
    if (params.busClassId) qs.set('busClassId', String(params.busClassId));
    if (params.minPrice !== '' && params.minPrice !== undefined)
      qs.set('minPrice', String(params.minPrice));
    if (params.maxPrice !== '' && params.maxPrice !== undefined)
      qs.set('maxPrice', String(params.maxPrice));
    if (params.timeSlot) qs.set('timeSlot', params.timeSlot);
    if (params.minSeats) qs.set('minSeats', String(params.minSeats));
    return apiFetch<{ schedules: ScheduleEnriched[] }>(
      `/api/schedules?${qs.toString()}`
    );
  },

  getScheduleSeats: (scheduleId: number) =>
    apiFetch<{ schedule: ScheduleEnriched; seats: SeatWithHold[] }>(
      `/api/schedules/${scheduleId}/seats?holdSessionId=${encodeURIComponent(
        getHoldSessionId()
      )}`
    ),

  reserveSeats: (scheduleId: number, seatIds: number[]) =>
    apiFetch<{ reservedUntil: string | null; reservedSeats: Seat[] }>(
      '/api/seats/reserve',
      {
        method: 'POST',
        body: JSON.stringify({
          scheduleId,
          seatIds,
          holdSessionId: getHoldSessionId(),
        }),
      }
    ),

  validateVoucher: (code: string, subtotal: number) =>
    apiFetch<{ voucher: Voucher; discountAmount: number }>('/api/vouchers/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    }),

  register: (payload: {
    name: string;
    email: string;
    phone: string;
    password: string;
  }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  demoLogin: (role: UserRole) =>
    apiFetch<{ token: string; user: User }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({ role }),
    }),

  getMe: () =>
    apiFetch<{ user: User; pointsBalance: number; unreadNotifications: number }>(
      '/api/auth/me'
    ),

  updateProfile: (payload: { name: string; phone: string }) =>
    apiFetch<{ user: User }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createBooking: (payload: {
    scheduleId: number;
    contactName: string;
    contactEmail: string;
    contactPhone: string;
    voucherCode?: string;
    redeemPoints?: number;
    paymentMethod: PaymentMethod;
    passengers: {
      seatId: number;
      passengerName: string;
      passengerIdType: 'KTP' | 'SIM' | 'Paspor';
      passengerIdNumber: string;
      passengerPhone: string;
    }[];
  }) =>
    apiFetch<BookingSummaryEnriched>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        holdSessionId: getHoldSessionId(),
      }),
    }),

  getBooking: (bookingCode: string) =>
    apiFetch<BookingSummaryEnriched>(
      `/api/bookings/${encodeURIComponent(bookingCode)}`
    ),

  simulatePayment: (paymentCode: string, outcome: 'paid' | 'failed' | 'expired') =>
    apiFetch<BookingSummaryEnriched>(
      `/api/payments/${encodeURIComponent(paymentCode)}/simulate`,
      {
        method: 'POST',
        body: JSON.stringify({ outcome }),
      }
    ),

  getCustomerDashboard: () =>
    apiFetch<{
      bookings: BookingSummaryEnriched[];
      pointsBalance: number;
      pointsHistory: LoyaltyPoint[];
      notifications: NotificationItem[];
      reviewedBookingIds: number[];
    }>('/api/customer/dashboard'),

  submitReview: (payload: { bookingId: number; rating: number; comment: string }) =>
    apiFetch<{ review: Review }>('/api/reviews', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markNotificationsRead: () =>
    apiFetch<{ ok: boolean }>('/api/notifications/read-all', {
      method: 'POST',
    }),

  // Petugas
  getPetugasTickets: () =>
    apiFetch<{ tickets: BookingSummaryEnriched[]; checkIns: CheckIn[] }>(
      '/api/petugas/tickets'
    ),

  verifyTicket: (code: string) =>
    apiFetch<{
      valid: boolean;
      message: string;
      summary: BookingSummaryEnriched | null;
    }>('/api/petugas/verify', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  checkInTicket: (code: string, terminalNote: string) =>
    apiFetch<{ checkIn: CheckIn; summary: BookingSummaryEnriched }>(
      '/api/petugas/check-in',
      {
        method: 'POST',
        body: JSON.stringify({ code, terminalNote }),
      }
    ),

  // Admin
  getAdminOverview: () =>
    apiFetch<{
      kpis: {
        totalRevenue: number;
        confirmedCount: number;
        totalPassengers: number;
        occupancyRate: number;
        activeBuses: number;
        activeSchedules: number;
      };
      charts: {
        revenueByClass: { label: string; value: number }[];
        routeStats: { label: string; bookings: number; revenue: number }[];
      };
      busClasses: BusClass[];
      buses: Bus[];
      terminals: Terminal[];
      routes: Route[];
      schedules: ScheduleEnriched[];
      vouchers: Voucher[];
      bookings: BookingSummaryEnriched[];
      customers: (User & { pointsBalance: number; totalBookings: number })[];
      reviews: Review[];
    }>('/api/admin/overview'),

  createBus: (payload: Partial<Bus>) =>
    apiFetch<{ bus: Bus }>('/api/admin/buses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteBus: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/buses/${id}`, { method: 'DELETE' }),

  createTerminal: (payload: Partial<Terminal>) =>
    apiFetch<{ terminal: Terminal }>('/api/admin/terminals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteTerminal: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/terminals/${id}`, { method: 'DELETE' }),

  createRoute: (payload: Partial<Route>) =>
    apiFetch<{ route: Route }>('/api/admin/routes', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteRoute: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/routes/${id}`, { method: 'DELETE' }),

  createSchedule: (payload: {
    routeId: number;
    busId: number;
    departureTime: string;
    arrivalTime: string;
    price: number;
  }) =>
    apiFetch<{ schedule: ScheduleEnriched }>('/api/admin/schedules', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateSchedule: (id: number, payload: { price?: number; status?: string }) =>
    apiFetch<{ schedule: ScheduleEnriched }>(`/api/admin/schedules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteSchedule: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/schedules/${id}`, { method: 'DELETE' }),

  createVoucher: (payload: Partial<Voucher>) =>
    apiFetch<{ voucher: Voucher }>('/api/admin/vouchers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  toggleVoucher: (id: number, isActive: boolean) =>
    apiFetch<{ voucher: Voucher }>(`/api/admin/vouchers/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ isActive }),
    }),

  deleteVoucher: (id: number) =>
    apiFetch<{ ok: boolean }>(`/api/admin/vouchers/${id}`, { method: 'DELETE' }),
};
