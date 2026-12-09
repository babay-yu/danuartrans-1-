import { AlertTriangle, CheckCircle2, Clock, QrCode, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatRupiah } from '../shared/bookingLogic';
import type { BookingSummaryEnriched } from '../shared/types';

interface PaymentViewProps {
  summary: BookingSummaryEnriched;
  onUpdated: (updated: BookingSummaryEnriched) => void;
  onOpenETicket: (summary: BookingSummaryEnriched) => void;
  onBackHome: () => void;
}

export function PaymentView({
  summary,
  onUpdated,
  onOpenETicket,
  onBackHome,
}: PaymentViewProps) {
  const [loadingOutcome, setLoadingOutcome] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [countdownText, setCountdownText] = useState('--:--');

  const payment = summary.payment;
  const booking = summary.booking;

  useEffect(() => {
    if (!payment || payment.status !== 'pending') return;
    const tick = () => {
      const diff = new Date(payment.expiresAt).getTime() - Date.now();
      if (diff <= 0) {
        setCountdownText('00:00');
        return;
      }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setCountdownText(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [payment]);

  if (!payment) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12 text-center">
        <p className="text-sm text-slate-600">Data pembayaran tidak ditemukan.</p>
      </main>
    );
  }

  const handleSimulate = async (outcome: 'paid' | 'failed' | 'expired') => {
    setLoadingOutcome(outcome);
    setError(null);
    try {
      const updated = await api.simulatePayment(payment.paymentCode, outcome);
      onUpdated(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memproses pembayaran.');
    } finally {
      setLoadingOutcome(null);
    }
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#101B35] sm:p-8">
        {/* Status Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
          <div>
            <p className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-slate-400">
              Kode Booking: {booking.bookingCode} · Ref: {payment.paymentCode}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#101B35] dark:text-white">
              {payment.status === 'pending' && 'Menunggu Pembayaran'}
              {payment.status === 'paid' && 'Pembayaran Berhasil'}
              {payment.status === 'failed' && 'Pembayaran Gagal'}
              {payment.status === 'expired' && 'Pembayaran Kedaluwarsa'}
            </h1>
          </div>

          {payment.status === 'pending' && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
              <Clock className="h-4 w-4" />
              <span className="font-mono-tabular">{countdownText}</span>
            </div>
          )}
        </div>

        {/* Status Body */}
        {payment.status === 'pending' && (
          <div className="mt-6 space-y-6">
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-[#F5F7FB] p-5 sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-900">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Metode Pembayaran
                </span>
                <p className="mt-1 font-mono-tabular text-base font-bold text-[#101B35] dark:text-white">
                  {payment.method.replace('_', ' ')}
                </p>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Nomor Referensi / VA
                </p>
                <p className="font-mono-tabular text-sm font-bold text-[#2457D6] dark:text-[#60A5FA]">
                  8808{booking.id.toString().padStart(8, '0')}
                </p>
              </div>
              <div className="sm:text-right">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Total Tagihan
                </span>
                <p className="mt-1 font-mono-tabular text-2xl font-extrabold text-[#101B35] dark:text-white">
                  {formatRupiah(payment.amount)}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {summary.schedule.originTerminal.city} →{' '}
                  {summary.schedule.destinationTerminal.city} ({summary.details.length} kursi)
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
              >
                {error}
              </div>
            )}

            {/* Payment Gateway Simulation Controls */}
            <div className="rounded-xl border border-slate-200 p-5 dark:border-slate-700">
              <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
                Simulasi Pembayaran Gateway
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                Uji seluruh alur transaksi: konfirmasi instan untuk menerbitkan e-ticket QR, atau
                simulasikan gagal/kedaluwarsa untuk membebaskan kursi kembali.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={loadingOutcome !== null}
                  onClick={() => handleSimulate('paid')}
                  className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {loadingOutcome === 'paid' ? 'Memproses...' : 'Simulasikan Berhasil'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={loadingOutcome !== null}
                  onClick={() => handleSimulate('failed')}
                  className="flex items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-700 transition-colors hover:bg-red-100 disabled:opacity-50 dark:border-red-800 dark:bg-red-950/50 dark:text-red-300"
                >
                  <XCircle className="h-4 w-4" />
                  <span>Simulasikan Gagal</span>
                </button>
                <button
                  type="button"
                  disabled={loadingOutcome !== null}
                  onClick={() => handleSimulate('expired')}
                  className="flex items-center justify-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-800 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                >
                  <AlertTriangle className="h-4 w-4" />
                  <span>Simulasikan Kedaluwarsa</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {payment.status === 'paid' && (
          <div className="mt-6 space-y-5">
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-bold">
                  Pembayaran diterima & kursi Anda telah dikonfirmasi!
                </p>
                <p className="mt-1 text-xs">
                  Nomor Tiket:{' '}
                  <strong className="font-mono-tabular">
                    {summary.ticket?.ticketNumber}
                  </strong>
                  . Tunjukkan QR Code di terminal keberangkatan untuk check-in.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onOpenETicket(summary)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#2457D6] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1D47B5]"
              >
                <QrCode className="h-4 w-4" />
                <span>Buka E-Ticket & QR Code</span>
              </button>
              <button
                type="button"
                onClick={onBackHome}
                className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Kembali ke Beranda
              </button>
            </div>
          </div>
        )}

        {(payment.status === 'failed' || payment.status === 'expired') && (
          <div className="mt-6 space-y-5">
            <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="text-sm font-bold">
                  {payment.status === 'expired'
                    ? 'Batas waktu pembayaran telah habis.'
                    : 'Transaksi pembayaran gagal diproses.'}
                </p>
                <p className="mt-1 text-xs">
                  Seluruh kursi yang sebelumnya ditahan telah otomatis dibebaskan kembali ke sistem.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onBackHome}
              className="rounded-lg bg-[#2457D6] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1D47B5]"
            >
              Cari Jadwal Lainnya
            </button>
          </div>
        )}
      </div>
    </main>
  );
}
