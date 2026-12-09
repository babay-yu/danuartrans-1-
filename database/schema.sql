-- ============================================================================
-- DanuarTrans PostgreSQL Relational Schema (Single PO Bus Ticketing System)
-- Compatible with PostgreSQL 15+ & Laravel Migrations
-- ============================================================================

CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(30) NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL DEFAULT 'customer' CHECK (role IN ('customer', 'admin', 'petugas')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE bus_classes (
  id BIGSERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  seat_layout VARCHAR(10) NOT NULL CHECK (seat_layout IN ('2-2', '2-1', '1-1')),
  base_multiplier NUMERIC(5,2) NOT NULL DEFAULT 1.00,
  facilities JSONB NOT NULL DEFAULT '[]'::jsonb,
  description TEXT NOT NULL DEFAULT ''
);

CREATE TABLE buses (
  id BIGSERIAL PRIMARY KEY,
  bus_class_id BIGINT NOT NULL REFERENCES bus_classes(id) ON DELETE RESTRICT,
  code VARCHAR(30) NOT NULL UNIQUE,
  plate_number VARCHAR(25) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  total_seats INTEGER NOT NULL CHECK (total_seats > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance'))
);

CREATE TABLE terminals (
  id BIGSERIAL PRIMARY KEY,
  city VARCHAR(80) NOT NULL,
  name VARCHAR(140) NOT NULL,
  code VARCHAR(10) NOT NULL UNIQUE,
  address TEXT NOT NULL
);

CREATE TABLE routes (
  id BIGSERIAL PRIMARY KEY,
  origin_terminal_id BIGINT NOT NULL REFERENCES terminals(id) ON DELETE RESTRICT,
  destination_terminal_id BIGINT NOT NULL REFERENCES terminals(id) ON DELETE RESTRICT,
  distance_km INTEGER NOT NULL CHECK (distance_km > 0),
  estimated_minutes INTEGER NOT NULL CHECK (estimated_minutes > 0),
  base_price INTEGER NOT NULL CHECK (base_price > 0),
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  CONSTRAINT chk_distinct_terminals CHECK (origin_terminal_id <> destination_terminal_id)
);

CREATE TABLE schedules (
  id BIGSERIAL PRIMARY KEY,
  route_id BIGINT NOT NULL REFERENCES routes(id) ON DELETE RESTRICT,
  bus_id BIGINT NOT NULL REFERENCES buses(id) ON DELETE RESTRICT,
  departure_time TIMESTAMPTZ NOT NULL,
  arrival_time TIMESTAMPTZ NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'boarding', 'departed', 'cancelled')),
  CONSTRAINT chk_valid_times CHECK (arrival_time > departure_time)
);

CREATE TABLE seats (
  id BIGSERIAL PRIMARY KEY,
  schedule_id BIGINT NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
  seat_number VARCHAR(10) NOT NULL,
  row_num INTEGER NOT NULL,
  col_num INTEGER NOT NULL,
  aisle_after_col INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'reserved', 'booked')),
  reserved_by_user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  reserved_by_session VARCHAR(120),
  reserved_until TIMESTAMPTZ,
  UNIQUE (schedule_id, seat_number)
);

CREATE TABLE vouchers (
  id BIGSERIAL PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  title VARCHAR(140) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  discount_type VARCHAR(15) NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value INTEGER NOT NULL CHECK (discount_value > 0),
  max_discount INTEGER NOT NULL DEFAULT 0,
  min_purchase INTEGER NOT NULL DEFAULT 0,
  quota INTEGER NOT NULL DEFAULT 0,
  used_count INTEGER NOT NULL DEFAULT 0,
  valid_until TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE bookings (
  id BIGSERIAL PRIMARY KEY,
  booking_code VARCHAR(32) NOT NULL UNIQUE,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  schedule_id BIGINT NOT NULL REFERENCES schedules(id) ON DELETE RESTRICT,
  contact_name VARCHAR(120) NOT NULL,
  contact_email VARCHAR(160) NOT NULL,
  contact_phone VARCHAR(30) NOT NULL,
  voucher_id BIGINT REFERENCES vouchers(id) ON DELETE SET NULL,
  voucher_code VARCHAR(40),
  subtotal INTEGER NOT NULL,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  points_redeemed INTEGER NOT NULL DEFAULT 0,
  points_discount INTEGER NOT NULL DEFAULT 0,
  total_amount INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE booking_details (
  id BIGSERIAL PRIMARY KEY,
  booking_id BIGINT NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  seat_id BIGINT NOT NULL REFERENCES seats(id) ON DELETE RESTRICT,
  seat_number VARCHAR(10) NOT NULL,
  passenger_name VARCHAR(120) NOT NULL,
  passenger_id_type VARCHAR(20) NOT NULL CHECK (passenger_id_type IN ('KTP', 'SIM', 'Paspor')),
  passenger_id_number VARCHAR(40) NOT NULL,
  passenger_phone VARCHAR(30) NOT NULL,
  fare INTEGER NOT NULL,
  UNIQUE (booking_id, seat_id)
);

CREATE TABLE payments (
  id BIGSERIAL PRIMARY KEY,
  booking_id BIGINT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  payment_code VARCHAR(40) NOT NULL UNIQUE,
  method VARCHAR(30) NOT NULL CHECK (method IN ('QRIS', 'VA_BCA', 'VA_MANDIRI', 'VA_BNI', 'EWALLET_GOPAY', 'EWALLET_OVO')),
  amount INTEGER NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'expired')),
  paid_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tickets (
  id BIGSERIAL PRIMARY KEY,
  booking_id BIGINT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  ticket_number VARCHAR(40) NOT NULL UNIQUE,
  qr_token VARCHAR(120) NOT NULL UNIQUE,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'checked_in', 'cancelled')),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE check_ins (
  id BIGSERIAL PRIMARY KEY,
  ticket_id BIGINT NOT NULL UNIQUE REFERENCES tickets(id) ON DELETE RESTRICT,
  officer_id BIGINT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  terminal_note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE loyalty_points (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id BIGINT REFERENCES bookings(id) ON DELETE SET NULL,
  points INTEGER NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('earn', 'redeem', 'bonus')),
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE reviews (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_id BIGINT NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  route_id BIGINT NOT NULL REFERENCES routes(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(140) NOT NULL,
  message TEXT NOT NULL,
  type VARCHAR(20) NOT NULL CHECK (type IN ('booking', 'payment', 'promo', 'checkin')),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_schedules_route_departure ON schedules (route_id, departure_time);
CREATE INDEX idx_seats_schedule_status ON seats (schedule_id, status);
CREATE INDEX idx_bookings_user ON bookings (user_id, created_at DESC);
CREATE INDEX idx_tickets_qr_token ON tickets (qr_token);
CREATE INDEX idx_check_ins_officer ON check_ins (officer_id, checked_in_at DESC);
CREATE INDEX idx_notifications_user_read ON notifications (user_id, is_read, created_at DESC);
