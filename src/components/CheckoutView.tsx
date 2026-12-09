import { ArrowLeft, CheckCircle2, Clock, CreditCard, Tag } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { api, type MetaResponse, type SeatWithHold } from '../lib/api';
import { calculateBookingPricing, formatRupiah } from '../shared/bookingLogic';
import type {
  BookingSummaryEnriched,
  IdDocumentType,
  PaymentMethod,
  ScheduleEnriched,
  User,
  Voucher,
} from '../shared/types';

interface CheckoutViewProps {
  meta: MetaResponse | null;
  user: User | null;
  userPoints: number;
  schedule: ScheduleEnriched;
  selectedSeats: SeatWithHold[];
  reservedUntil: string | null;
  prefilledVoucherCode?: string;
  onBackToSeats: () => void;
  onRequireAuth: () => void;
  onBookingCreated: (summary: BookingSummaryEnriched) => void;
}

interface PassengerFormState {
  seatId: number;
  seatNumber: string;
  passengerName: string;
  passengerIdType: IdDocumentType;
  passengerIdNumber: string;
  passengerPhone: string;
}

const PAYMENT_METHODS: { id: PaymentMethod; label: string; desc: string }[] = [
  { id: 'QRIS', label: 'QRIS Instan', desc: 'Scan via semua aplikasi bank & e-wallet' },
  { id: 'VA_BCA', label: 'BCA Virtual Account', desc: 'Verifikasi otomatis nomor VA BCA' },
  { id: 'VA_MANDIRI', label: 'Mandiri Virtual Account', desc: 'Pembayaran via Livin Mandiri' },
  { id: 'VA_BNI', label: 'BNI Virtual Account', desc: 'Pembayaran via BNI Mobile Banking' },
  { id: 'EWALLET_GOPAY', label: 'GoPay', desc: 'Saldo GoPay terhubung langsung' },
  { id: 'EWALLET_OVO', label: 'OVO', desc: 'Konfirmasi instan melalui aplikasi OVO' },
];

export function CheckoutView({
  meta,
  user,
  userPoints,
  schedule,
  selectedSeats,
  reservedUntil,
  prefilledVoucherCode,
  onBackToSeats,
  onRequireAuth,
  onBookingCreated,
}: CheckoutViewProps) {
  const [contactName, setContactName] = useState(user?.name ?? '');
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [contactPhone, setContactPhone] = useState(user?.phone ?? '');

  const [passengers, setPassengers] = useState<PassengerFormState[]>(() =>
    selectedSeats.map((seat, idx) => ({
      seatId: seat.id,
      seatNumber: seat.seatNumber,
      passengerName: idx === 0 && user ? user.name : '',
      passengerIdType: 'KTP',
      passengerIdNumber: '',
      passengerPhone: idx === 0 && user ? user.phone : '',
    }))
  );

  const [voucherInput, setVoucherInput] = useState(prefilledVoucherCode ?? '');
  const [appliedVoucher, setAppliedVoucher] = useState<Voucher | null>(null);
  const [voucherMsg, setVoucherMsg] = useState<string | null>(null);
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('QRIS');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdownText, setCountdownText] = useState('--:--');

  useEffect(() => {
    if (user) {
      if (!contactName) setContactName(user.name);
      if (!contactEmail) setContactEmail(user.email);
      if (!contactPhone) setContactPhone(user.phone);
    }
  }, [user, contactName, contactEmail, contactPhone]);

  useEffect(() => {
    if (!reservedUntil) return;
    const tick = () => {
      const diff = new Date(reservedUntil).getTime() - Date.now();
      if (diff <= 0) {
        setCountdownText('00:00');
        return;
      }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setCountdownText(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [reservedUntil]);

  const subtotal = schedule.price * selectedSeats.length;

  const pricing = useMemo(
    () =>
      calculateBookingPricing({
        seatPrice: schedule.price,
        seatCount: selectedSeats.length,
        voucher: appliedVoucher,
        availableUserPoints: userPoints,
        requestedRedeemPoints: useLoyaltyPoints ? userPoints : 0,
      }),
    [schedule.price, selectedSeats.length, appliedVoucher, userPoints, useLoyaltyPoints]
  );

  const handleApplyVoucher = async (codeOverride?: string) => {
    const code = (codeOverride ?? voucherInput).trim().toUpperCase();
    if (!code) return;
    setVoucherInput(code);
    setVoucherMsg(null);
    try {
      const res = await api.validateVoucher(code, subtotal);
      setAppliedVoucher(res.voucher);
      setVoucherMsg(`Voucher ${res.voucher.code} diterapkan (-${formatRupiah(res.discountAmount)})`);
    } catch (err: unknown) {
      setAppliedVoucher(null);
      setVoucherMsg(err instanceof Error ? err.message : 'Voucher tidak valid.');
    }
  };

  const updatePassenger = (
    index: number,
    field: keyof PassengerFormState,
    value: string
  ) => {
    setPassengers((prev) =>
      prev.map((p, i) => (i === index ? { ...p, [field]: value } : p))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const summary = await api.createBooking({
        scheduleId: schedule.id,
        contactName,
        contactEmail,
        contactPhone,
        voucherCode: appliedVoucher?.code,
        redeemPoints: useLoyaltyPoints ? pricing.pointsRedeemed : 0,
        paymentMethod,
        passengers: passengers.map((p) => ({
          seatId: p.seatId,
          passengerName: p.passengerName,
          passengerIdType: p.passengerIdType,
          passengerIdNumber: p.passengerIdNumber,
          passengerPhone: p.passengerPhone || contactPhone,
        })),
      });
      onBookingCreated(summary);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal membuat pesanan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToSeats}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#101B35] dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Ubah Pemilihan Kursi</span>
        </button>

        {reservedUntil && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
            <Clock className="h-4 w-4" />
            <span>
              Batas waktu reservasi: <span className="font-mono-tabular">{countdownText}</span>
            </span>
          </div>
        )}
      </div>

      {!user && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#2457D6]/30 bg-[#2457D6]/5 p-4 dark:bg-[#2457D6]/15">
          <p className="text-sm font-medium text-[#101B35] dark:text-white">
            Silakan masuk ke akun pelanggan untuk menyelesaikan pemesanan dan mendapatkan poin reward.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="rounded-lg bg-[#2457D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D47B5]"
          >
            Masuk / Daftar Sekarang
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Contact + Passengers + Payment */}
        <div className="space-y-6 lg:col-span-7">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {/* Data Pemesan */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-base font-bold text-[#101B35] dark:text-white">
              1. Data Kontak Pemesan
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              E-Ticket QR Code dan bukti pembayaran akan dikirim ke kontak ini.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="co-contact-name"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Nama Pemesan
                </label>
                <input
                  id="co-contact-name"
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-[#101B35] focus:border-[#2457D6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="co-contact-email"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  Email
                </label>
                <input
                  id="co-contact-email"
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-[#101B35] focus:border-[#2457D6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="co-contact-phone"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  No. WhatsApp / HP
                </label>
                <input
                  id="co-contact-phone"
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-[#101B35] focus:border-[#2457D6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>
          </section>

          {/* Data Penumpang Per Kursi */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-base font-bold text-[#101B35] dark:text-white">
              2. Data Penumpang ({passengers.length} Kursi)
            </h2>

            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {passengers.map((pax, idx) => (
                <div key={pax.seatId} className={idx > 0 ? 'pt-5 mt-5' : ''}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-bold text-[#2457D6] dark:text-[#60A5FA]">
                      Penumpang {idx + 1} · Kursi {pax.seatNumber}
                    </span>
                    {idx === 0 && contactName && (
                      <button
                        type="button"
                        onClick={() => {
                          updatePassenger(0, 'passengerName', contactName);
                          updatePassenger(0, 'passengerPhone', contactPhone);
                        }}
                        className="text-xs font-semibold text-[#2457D6] hover:underline dark:text-[#60A5FA]"
                      >
                        Samakan dengan Pemesan
                      </button>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <label
                        htmlFor={`pax-name-${idx}`}
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Nama Lengkap (Sesuai KTP/Identitas)
                      </label>
                      <input
                        id={`pax-name-${idx}`}
                        type="text"
                        required
                        value={pax.passengerName}
                        onChange={(e) =>
                          updatePassenger(idx, 'passengerName', e.target.value)
                        }
                        placeholder="Nama penumpang"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`pax-idtype-${idx}`}
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Identitas
                      </label>
                      <select
                        id={`pax-idtype-${idx}`}
                        value={pax.passengerIdType}
                        onChange={(e) =>
                          updatePassenger(
                            idx,
                            'passengerIdType',
                            e.target.value as IdDocumentType
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        <option value="KTP">KTP</option>
                        <option value="SIM">SIM</option>
                        <option value="Paspor">Paspor</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`pax-idnum-${idx}`}
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Nomor Identitas
                      </label>
                      <input
                        id={`pax-idnum-${idx}`}
                        type="text"
                        required
                        minLength={5}
                        value={pax.passengerIdNumber}
                        onChange={(e) =>
                          updatePassenger(idx, 'passengerIdNumber', e.target.value)
                        }
                        placeholder="317504..."
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono-tabular text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Metode Pembayaran */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#101B35] dark:text-white">
              <CreditCard className="h-4 w-4 text-[#2457D6]" />
              <span>3. Metode Pembayaran</span>
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {PAYMENT_METHODS.map((pm) => {
                const active = paymentMethod === pm.id;
                return (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-[#2457D6] bg-[#2457D6]/5 dark:bg-[#2457D6]/20'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
                    }`}
                  >
                    <p className="text-sm font-bold text-[#101B35] dark:text-white">
                      {pm.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {pm.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Voucher, Loyalty & Total */}
        <aside className="lg:col-span-5">
          <div className="sticky top-24 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-base font-bold text-[#101B35] dark:text-white">
              Rincian Pembayaran
            </h2>

            <div className="text-xs text-slate-600 dark:text-slate-300">
              <p className="font-semibold text-[#101B35] dark:text-white">
                {schedule.originTerminal.city} → {schedule.destinationTerminal.city}
              </p>
              <p className="mt-0.5">
                {schedule.busClass.name} · Kursi{' '}
                <span className="font-mono-tabular font-semibold">
                  {selectedSeats.map((s) => s.seatNumber).join(', ')}
                </span>
              </p>
            </div>

            {/* Voucher Promo */}
            <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <label
                htmlFor="co-voucher"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                <Tag className="h-3.5 w-3.5 text-[#FF8A3D]" />
                <span>Kode Voucher Promo</span>
              </label>
              <div className="mt-2 flex gap-2">
                <input
                  id="co-voucher"
                  type="text"
                  value={voucherInput}
                  onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                  placeholder="Contoh: DANUARHEMAT"
                  className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono-tabular text-xs font-semibold uppercase text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => handleApplyVoucher()}
                  className="rounded-lg bg-[#101B35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2457D6] dark:bg-[#2457D6]"
                >
                  Pakai
                </button>
              </div>
              {voucherMsg && (
                <p
                  className={`mt-2 text-xs font-medium ${
                    appliedVoucher
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {voucherMsg}
                </p>
              )}

              {/* Quick voucher chips */}
              {(meta?.vouchers ?? []).length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {meta!.vouchers.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleApplyVoucher(v.code)}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-1 font-mono-tabular text-[11px] font-semibold text-[#2457D6] hover:border-[#2457D6] dark:border-slate-700 dark:bg-slate-900 dark:text-[#60A5FA]"
                    >
                      {v.code}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Loyalty Points Toggle */}
            {user && userPoints > 0 && (
              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <label className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <span className="block text-xs font-semibold text-[#101B35] dark:text-white">
                      Tukarkan Poin Reward
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Saldo Anda: <strong className="font-mono-tabular">{userPoints}</strong> poin
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={useLoyaltyPoints}
                    onChange={(e) => setUseLoyaltyPoints(e.target.checked)}
                    className="h-4 w-4 accent-[#2457D6]"
                  />
                </label>
              </div>
            )}

            {/* Breakdown */}
            <div className="space-y-2 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  Subtotal ({selectedSeats.length} kursi)
                </span>
                <span className="font-mono-tabular font-medium text-[#101B35] dark:text-white">
                  {formatRupiah(pricing.subtotal)}
                </span>
              </div>
              {pricing.voucherDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Diskon Voucher</span>
                  <span className="font-mono-tabular font-semibold">
                    -{formatRupiah(pricing.voucherDiscount)}
                  </span>
                </div>
              )}
              {pricing.pointsDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                  <span>Tukar {pricing.pointsRedeemed} Poin</span>
                  <span className="font-mono-tabular font-semibold">
                    -{formatRupiah(pricing.pointsDiscount)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
                <span className="font-bold text-[#101B35] dark:text-white">
                  Total Pembayaran
                </span>
                <span className="font-mono-tabular text-2xl font-extrabold text-[#2457D6] dark:text-[#60A5FA]">
                  {formatRupiah(pricing.totalAmount)}
                </span>
              </div>
              <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>
                  Estimasi perolehan +{pricing.earnedPoints} poin reward setelah lunas
                </span>
              </p>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-[#FF8A3D] px-5 py-3 text-sm font-bold text-[#101B35] transition-colors hover:bg-[#f47a2a] disabled:opacity-50"
            >
              {submitting
                ? 'Membuat Pesanan...'
                : user
                ? 'Buat Pesanan & Lanjut Bayar'
                : 'Masuk untuk Lanjut Bayar'}
            </button>
          </div>
        </aside>
      </form>
    </main>
  );
}
