import { CheckCircle2, QrCode, Search, ShieldAlert, UserCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { BookingSummaryEnriched, CheckIn, User } from '../shared/types';

interface PetugasDashboardProps {
  user: User;
  onLogout: () => void;
}

export function PetugasDashboard({ user, onLogout }: PetugasDashboardProps) {
  const [codeInput, setCodeInput] = useState('');
  const [terminalNote, setTerminalNote] = useState('Gate 2 · Terminal Pulo Gebang');
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    message: string;
    summary: BookingSummaryEnriched | null;
  } | null>(null);
  const [tickets, setTickets] = useState<BookingSummaryEnriched[]>([]);
  const [checkIns, setCheckIns] = useState<CheckIn[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const loadTickets = useCallback(async () => {
    try {
      const res = await api.getPetugasTickets();
      setTickets(res.tickets);
      setCheckIns(res.checkIns);
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const handleVerify = async (codeOverride?: string) => {
    const targetCode = (codeOverride ?? codeInput).trim();
    if (!targetCode) return;
    setCodeInput(targetCode);
    setActionMsg(null);
    setLoading(true);
    try {
      const res = await api.verifyTicket(targetCode);
      setVerifyResult(res);
    } catch (err: unknown) {
      setVerifyResult({
        valid: false,
        message: err instanceof Error ? err.message : 'Verifikasi gagal.',
        summary: null,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleCheckIn = async () => {
    if (!codeInput.trim()) return;
    setLoading(true);
    setActionMsg(null);
    try {
      const res = await api.checkInTicket(codeInput.trim(), terminalNote);
      setActionMsg({
        ok: true,
        text: `Check-in berhasil untuk ${res.summary.ticket?.ticketNumber}. Kursi ${res.summary.details
          .map((d) => d.seatNumber)
          .join(', ')} telah masuk manifest keberangkatan.`,
      });
      setVerifyResult({
        valid: false,
        message: `Tiket sudah digunakan untuk check-in pada ${new Date(
          res.checkIn.checkedInAt
        ).toLocaleString('id-ID')}. Check-in ganda ditolak.`,
        summary: res.summary,
      });
      await loadTickets();
    } catch (err: unknown) {
      setActionMsg({
        ok: false,
        text: err instanceof Error ? err.message : 'Check-in ditolak.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Portal Petugas Terminal · {user.email}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#101B35] dark:text-white">
            Verifikasi QR & Check-In Penumpang
          </h1>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
        >
          Keluar Akun
        </button>
      </div>

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Scanner / Verification Input */}
        <section className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="flex items-center gap-2 text-base font-bold text-[#101B35] dark:text-white">
              <QrCode className="h-5 w-5 text-[#2457D6]" />
              <span>Pindai / Masukkan Kode QR atau Booking</span>
            </h2>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                aria-label="Kode QR atau kode booking"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Contoh: DTR-QR-8801-VALID-CHECKIN atau DT-20261124-8801"
                className="flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 font-mono-tabular text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={loading || !codeInput.trim()}
                onClick={() => handleVerify()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#2457D6] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#1D47B5] disabled:opacity-50"
              >
                <Search className="h-4 w-4" />
                <span>Verifikasi Tiket</span>
              </button>
            </div>

            <div className="mt-4">
              <label
                htmlFor="petugas-gate"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Lokasi Gate / Catatan Petugas
              </label>
              <input
                id="petugas-gate"
                type="text"
                value={terminalNote}
                onChange={(e) => setTerminalNote(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {actionMsg && (
              <div
                role="alert"
                className={`mt-4 flex items-start gap-2.5 rounded-xl border p-4 text-xs font-semibold ${
                  actionMsg.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300'
                }`}
              >
                {actionMsg.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                )}
                <span>{actionMsg.text}</span>
              </div>
            )}

            {/* Verification Result Card */}
            {verifyResult && (
              <div className="mt-5 rounded-xl border border-slate-200 bg-[#F5F7FB] p-5 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-start gap-3">
                  {verifyResult.valid ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                  )}
                  <div className="flex-1">
                    <p
                      className={`text-sm font-bold ${
                        verifyResult.valid
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-700 dark:text-red-400'
                      }`}
                    >
                      {verifyResult.message}
                    </p>

                    {verifyResult.summary && (
                      <div className="mt-4 space-y-2 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
                        <p className="font-semibold text-[#101B35] dark:text-white">
                          {verifyResult.summary.schedule.originTerminal.city} →{' '}
                          {verifyResult.summary.schedule.destinationTerminal.city} (
                          {verifyResult.summary.schedule.bus.code})
                        </p>
                        <p className="text-slate-600 dark:text-slate-300">
                          Penumpang:{' '}
                          {verifyResult.summary.details
                            .map((d) => `${d.passengerName} (${d.seatNumber})`)
                            .join(', ')}
                        </p>
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={loading || !verifyResult.valid || !verifyResult.summary}
                        onClick={handleCheckIn}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#FF8A3D] px-4 py-2 text-xs font-bold text-[#101B35] hover:bg-[#f47a2a] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <UserCheck className="h-4 w-4" />
                        <span>Konfirmasi Check-In</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Active Tickets Queue & Check-in Log */}
        <aside className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Daftar Tiket Terbit (Klik untuk Uji Verifikasi)
            </h2>
            <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
              {tickets.map((t) => (
                <div
                  key={t.booking.id}
                  className="flex items-center justify-between gap-3 py-3 text-xs"
                >
                  <div>
                    <p className="font-mono-tabular font-bold text-[#101B35] dark:text-white">
                      {t.booking.bookingCode}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {t.details.map((d) => d.passengerName).join(', ')} · Kursi{' '}
                      {t.details.map((d) => d.seatNumber).join(', ')}
                    </p>
                    <p className="mt-0.5 font-semibold text-[#2457D6] dark:text-[#60A5FA]">
                      Status: {t.ticket?.status === 'checked_in' ? 'Sudah Check-In' : 'Aktif'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleVerify(t.ticket?.qrToken ?? t.booking.bookingCode)}
                    className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:border-[#2457D6] hover:text-[#2457D6] dark:border-slate-700 dark:text-slate-200"
                  >
                    Periksa QR
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Riwayat Check-In Terbaru ({checkIns.length})
            </h2>
            <div className="mt-3 space-y-2.5 text-xs">
              {checkIns.length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400">
                  Belum ada check-in yang dicatat pada shift ini.
                </p>
              ) : (
                checkIns.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <p className="font-semibold text-[#101B35] dark:text-white">
                      Tiket #{c.ticketId} · {c.terminalNote}
                    </p>
                    <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                      Petugas: {c.officerName} ·{' '}
                      {new Date(c.checkedInAt).toLocaleString('id-ID')}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
