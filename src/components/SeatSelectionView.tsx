import { ArrowLeft, Clock, Info, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type SeatWithHold } from '../lib/api';
import { formatRupiah } from '../shared/bookingLogic';
import type { ScheduleEnriched } from '../shared/types';

interface SeatSelectionViewProps {
  schedule: ScheduleEnriched;
  targetPassengers: number;
  onBack: () => void;
  onProceedCheckout: (
    schedule: ScheduleEnriched,
    selectedSeats: SeatWithHold[],
    reservedUntil: string | null
  ) => void;
}

export function SeatSelectionView({
  schedule,
  targetPassengers,
  onBack,
  onProceedCheckout,
}: SeatSelectionViewProps) {
  const [seats, setSeats] = useState<SeatWithHold[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [reservedUntil, setReservedUntil] = useState<string | null>(null);
  const [countdownText, setCountdownText] = useState<string>('--:--');
  const [loading, setLoading] = useState(true);
  const [reserving, setReserving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSeats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getScheduleSeats(schedule.id);
      setSeats(res.seats);
      const myHeld = res.seats.filter((s) => s.status === 'reserved' && s.ownedByMe);
      if (myHeld.length > 0) {
        setSelectedIds(myHeld.map((s) => s.id));
        setReservedUntil(myHeld[0].reservedUntil);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Gagal memuat peta kursi.');
    } finally {
      setLoading(false);
    }
  }, [schedule.id]);

  useEffect(() => {
    loadSeats();
  }, [loadSeats]);

  // Countdown timer for temporary seat reservation
  useEffect(() => {
    if (!reservedUntil || selectedIds.length === 0) {
      setCountdownText('--:--');
      return;
    }
    const tick = () => {
      const diff = new Date(reservedUntil).getTime() - Date.now();
      if (diff <= 0) {
        setCountdownText('00:00');
        setSelectedIds([]);
        setReservedUntil(null);
        setError('Waktu reservasi sementara berakhir. Kursi telah dibebaskan kembali.');
        loadSeats();
        return;
      }
      const mins = Math.floor(diff / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      setCountdownText(
        `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      );
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [reservedUntil, selectedIds.length, loadSeats]);

  const handleToggleSeat = async (seat: SeatWithHold) => {
    if (seat.status === 'booked') return;
    if (seat.status === 'reserved' && !seat.ownedByMe) return;

    const isSelected = selectedIds.includes(seat.id);
    const nextIds = isSelected
      ? selectedIds.filter((id) => id !== seat.id)
      : [...selectedIds, seat.id];

    if (!isSelected && nextIds.length > 6) {
      setError('Maksimal 6 kursi dapat dipilih dalam satu transaksi.');
      return;
    }

    setError(null);
    setReserving(true);
    try {
      const res = await api.reserveSeats(schedule.id, nextIds);
      setSelectedIds(nextIds);
      setReservedUntil(res.reservedUntil);
      // Refresh local seat view cleanly
      const updated = await api.getScheduleSeats(schedule.id);
      setSeats(updated.seats);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Kursi baru saja dipilih penumpang lain.'
      );
      await loadSeats();
    } finally {
      setReserving(false);
    }
  };

  const rows = useMemo(() => {
    const grouped = new Map<number, SeatWithHold[]>();
    for (const seat of seats) {
      const arr = grouped.get(seat.row) ?? [];
      arr.push(seat);
      grouped.set(seat.row, arr);
    }
    return Array.from(grouped.entries()).sort((a, b) => a[0] - b[0]);
  }, [seats]);

  const selectedSeats = useMemo(
    () => seats.filter((s) => selectedIds.includes(s.id)),
    [seats, selectedIds]
  );

  const subtotal = selectedSeats.length * schedule.price;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#101B35] dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Daftar Jadwal</span>
        </button>

        <button
          type="button"
          onClick={loadSeats}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#101B35] dark:text-slate-200"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Segarkan Kursi</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Interactive Bus Seat Map */}
        <section className="lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#101B35]">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {schedule.bus.code} · {schedule.busClass.name} · Layout{' '}
                  {schedule.busClass.seatLayout}
                </p>
                <h1 className="mt-1 text-xl font-bold text-[#101B35] dark:text-white">
                  Pilih Kursi Keberangkatan
                </h1>
              </div>

              {selectedSeats.length > 0 && reservedUntil && (
                <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                  <Clock className="h-4 w-4" />
                  <span>
                    Kunci kursi: <span className="font-mono-tabular">{countdownText}</span>
                  </span>
                </div>
              )}
            </div>

            {/* Seat Legend (Color + Explicit Text Label) */}
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2">
                <span className="inline-block h-5 w-5 rounded border border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900" />
                <span>Tersedia</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-5 w-5 rounded bg-[#2457D6]" />
                <span>Dipilih</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-5 w-5 rounded border border-amber-400 bg-amber-100 dark:bg-amber-900/50" />
                <span>Reserved (Penumpang lain)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-block h-5 w-5 rounded bg-slate-300 dark:bg-slate-700" />
                <span>Terisi</span>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              >
                {error}
              </div>
            )}

            {/* Bus Cabin Frame */}
            <div className="mx-auto mt-6 max-w-md rounded-2xl border border-slate-200 bg-[#F5F7FB] p-5 dark:border-slate-700 dark:bg-slate-900/70">
              {/* Front Driver Row */}
              <div className="mb-5 flex items-center justify-between border-b border-dashed border-slate-300 pb-3 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
                <span>Pintu Depan</span>
                <span className="rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px] dark:border-slate-600 dark:bg-slate-800">
                  Pengemudi
                </span>
              </div>

              {loading ? (
                <div className="space-y-3 py-6">
                  {[1, 2, 3, 4].map((r) => (
                    <div
                      key={r}
                      className="h-11 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800"
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {rows.map(([rowNum, rowSeats]) => (
                    <div
                      key={rowNum}
                      className="flex items-center justify-center gap-2.5"
                    >
                      {rowSeats.map((seat) => {
                        const isSelected = selectedIds.includes(seat.id);
                        const isBooked = seat.status === 'booked';
                        const isForeignReserved =
                          seat.status === 'reserved' && !seat.ownedByMe;
                        const disabled = isBooked || isForeignReserved || reserving;

                        let styleClass =
                          'border border-slate-300 bg-white text-[#101B35] hover:border-[#2457D6] dark:border-slate-600 dark:bg-slate-800 dark:text-white';
                        let statusDesc = 'Tersedia';

                        if (isSelected) {
                          styleClass =
                            'border border-[#2457D6] bg-[#2457D6] text-white shadow-sm';
                          statusDesc = 'Dipilih';
                        } else if (isBooked) {
                          styleClass =
                            'cursor-not-allowed border border-slate-200 bg-slate-300 text-slate-500 dark:border-slate-700 dark:bg-slate-700 dark:text-slate-400';
                          statusDesc = 'Terisi';
                        } else if (isForeignReserved) {
                          styleClass =
                            'cursor-not-allowed border border-amber-400 bg-amber-100 text-amber-800 dark:border-amber-700 dark:bg-amber-900/50 dark:text-amber-300';
                          statusDesc = 'Reserved';
                        }

                        return (
                          <div key={seat.id} className="flex items-center">
                            <button
                              type="button"
                              disabled={disabled}
                              onClick={() => handleToggleSeat(seat)}
                              aria-label={`Kursi ${seat.seatNumber} (${statusDesc})`}
                              aria-pressed={isSelected}
                              className={`flex h-12 w-14 flex-col items-center justify-center rounded-lg font-mono-tabular text-xs font-bold transition-colors ${styleClass}`}
                            >
                              <span>{seat.seatNumber}</span>
                              <span className="text-[9px] font-medium opacity-80">
                                {isSelected
                                  ? 'Dipilih'
                                  : isBooked
                                  ? 'Terisi'
                                  : isForeignReserved
                                  ? 'Tahan'
                                  : 'Kosong'}
                              </span>
                            </button>
                            {seat.col === seat.aisleAfterCol && (
                              <div className="flex w-12 items-center justify-center text-center text-[10px] font-medium text-slate-400">
                                {rowNum === 1 ? 'Lorong' : ''}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-5 border-t border-dashed border-slate-300 pt-3 text-center text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:text-slate-400">
                Area Toilet & Pantry Belakang
              </div>
            </div>
          </div>
        </section>

        {/* Right: Trip & Seat Summary */}
        <aside className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-base font-bold text-[#101B35] dark:text-white">
              Ringkasan Perjalanan
            </h2>

            <div className="mt-4 space-y-2.5 border-b border-slate-100 pb-4 text-sm dark:border-slate-800">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Rute</span>
                <span className="font-semibold text-[#101B35] dark:text-white">
                  {schedule.originTerminal.city} → {schedule.destinationTerminal.city}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Terminal Asal</span>
                <span className="text-right font-medium text-slate-700 dark:text-slate-200">
                  {schedule.originTerminal.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Berangkat</span>
                <span className="font-mono-tabular font-semibold text-[#101B35] dark:text-white">
                  {new Date(schedule.departureTime).toLocaleString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Armada</span>
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {schedule.bus.name} ({schedule.busClass.name})
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-3 border-b border-slate-100 pb-4 text-sm dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  Kursi Dipilih ({selectedSeats.length}/{targetPassengers} target)
                </span>
                <span className="font-mono-tabular font-bold text-[#2457D6] dark:text-[#60A5FA]">
                  {selectedSeats.length > 0
                    ? selectedSeats.map((s) => s.seatNumber).join(', ')
                    : 'Belum dipilih'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">Harga per Kursi</span>
                <span className="font-mono-tabular font-medium text-slate-700 dark:text-slate-200">
                  {formatRupiah(schedule.price)}
                </span>
              </div>
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Subtotal Tiket
              </span>
              <span className="font-mono-tabular text-2xl font-extrabold text-[#101B35] dark:text-white">
                {formatRupiah(subtotal)}
              </span>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2457D6]" />
              <span>
                Kursi yang dipilih terkunci otomatis selama 10 menit untuk Anda agar tidak
                dipesan penumpang lain.
              </span>
            </div>

            <button
              type="button"
              disabled={selectedSeats.length === 0 || reserving}
              onClick={() => onProceedCheckout(schedule, selectedSeats, reservedUntil)}
              className="mt-5 w-full rounded-lg bg-[#FF8A3D] px-5 py-3 text-sm font-bold text-[#101B35] transition-colors hover:bg-[#f47a2a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Lanjut ke Checkout ({selectedSeats.length} Kursi)
            </button>
          </div>
        </aside>
      </div>
    </main>
  );
}
