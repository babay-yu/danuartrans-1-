export type UserRole = 'customer' | 'admin' | 'petugas';

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  createdAt: string;
}

export interface UserRecord extends User {
  passwordHash: string;
}

export type SeatLayoutType = '2-2' | '2-1' | '1-1';

export interface BusClass {
  id: number;
  name: string;
  seatLayout: SeatLayoutType;
  baseMultiplier: number;
  facilities: string[];
  description: string;
}

export interface Bus {
  id: number;
  busClassId: number;
  code: string;
  plateNumber: string;
  name: string;
  totalSeats: number;
  status: 'active' | 'maintenance';
}

export interface Terminal {
  id: number;
  city: string;
  name: string;
  code: string;
  address: string;
}

export interface Route {
  id: number;
  originTerminalId: number;
  destinationTerminalId: number;
  distanceKm: number;
  estimatedMinutes: number;
  basePrice: number;
  isPopular: boolean;
}

export type ScheduleStatus = 'scheduled' | 'boarding' | 'departed' | 'cancelled';

export interface Schedule {
  id: number;
  routeId: number;
  busId: number;
  departureTime: string;
  arrivalTime: string;
  price: number;
  status: ScheduleStatus;
}

export type SeatStatus = 'available' | 'reserved' | 'booked';

export interface Seat {
  id: number;
  scheduleId: number;
  seatNumber: string;
  row: number;
  col: number;
  aisleAfterCol: number;
  status: SeatStatus;
  reservedByUserId: number | null;
  reservedBySession: string | null;
  reservedUntil: string | null;
}

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'expired';

export interface Booking {
  id: number;
  bookingCode: string;
  userId: number;
  scheduleId: number;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  voucherId: number | null;
  voucherCode: string | null;
  subtotal: number;
  discountAmount: number;
  pointsRedeemed: number;
  pointsDiscount: number;
  totalAmount: number;
  status: BookingStatus;
  expiresAt: string;
  createdAt: string;
}

export type IdDocumentType = 'KTP' | 'SIM' | 'Paspor';

export interface BookingDetail {
  id: number;
  bookingId: number;
  seatId: number;
  seatNumber: string;
  passengerName: string;
  passengerIdType: IdDocumentType;
  passengerIdNumber: string;
  passengerPhone: string;
  fare: number;
}

export type PaymentMethod =
  | 'QRIS'
  | 'VA_BCA'
  | 'VA_MANDIRI'
  | 'VA_BNI'
  | 'EWALLET_GOPAY'
  | 'EWALLET_OVO';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'expired';

export interface Payment {
  id: number;
  bookingId: number;
  paymentCode: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  paidAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export type TicketStatus = 'active' | 'checked_in' | 'cancelled';

export interface Ticket {
  id: number;
  bookingId: number;
  ticketNumber: string;
  qrToken: string;
  status: TicketStatus;
  issuedAt: string;
}

export interface Voucher {
  id: number;
  code: string;
  title: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  maxDiscount: number;
  minPurchase: number;
  quota: number;
  usedCount: number;
  validUntil: string;
  isActive: boolean;
}

export interface Review {
  id: number;
  userId: number;
  userName: string;
  bookingId: number;
  routeId: number;
  routeLabel: string;
  busClassName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface LoyaltyPoint {
  id: number;
  userId: number;
  bookingId: number | null;
  points: number;
  type: 'earn' | 'redeem' | 'bonus';
  description: string;
  createdAt: string;
}

export interface CheckIn {
  id: number;
  ticketId: number;
  officerId: number;
  officerName: string;
  checkedInAt: string;
  terminalNote: string;
}

export interface NotificationItem {
  id: number;
  userId: number;
  title: string;
  message: string;
  type: 'booking' | 'payment' | 'promo' | 'checkin';
  isRead: boolean;
  createdAt: string;
}

export interface ScheduleEnriched {
  id: number;
  routeId: number;
  busId: number;
  departureTime: string;
  arrivalTime: string;
  price: number;
  status: ScheduleStatus;
  originTerminal: Terminal;
  destinationTerminal: Terminal;
  bus: Bus;
  busClass: BusClass;
  distanceKm: number;
  estimatedMinutes: number;
  availableSeatsCount: number;
  totalSeatsCount: number;
}

export interface BookingSummaryEnriched {
  booking: Booking;
  schedule: ScheduleEnriched;
  details: BookingDetail[];
  payment: Payment | null;
  ticket: Ticket | null;
  checkIn: CheckIn | null;
}

export interface DatabaseSchema {
  users: UserRecord[];
  busClasses: BusClass[];
  buses: Bus[];
  terminals: Terminal[];
  routes: Route[];
  schedules: Schedule[];
  seats: Seat[];
  bookings: Booking[];
  bookingDetails: BookingDetail[];
  payments: Payment[];
  tickets: Ticket[];
  vouchers: Voucher[];
  reviews: Review[];
  loyaltyPoints: LoyaltyPoint[];
  checkIns: CheckIn[];
  notifications: NotificationItem[];
}
