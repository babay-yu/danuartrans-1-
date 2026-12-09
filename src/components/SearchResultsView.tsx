import {
  ArrowLeftRight,
  Bus as BusIcon,
  Clock,
  Filter,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, type MetaResponse } from '../lib/api';
import { formatRupiah } from '../shared/bookingLogic';
import type { ScheduleEnriched } from '../shared/types';
import type { SearchQuery } from './HomeView';

interface SearchResultsViewProps {
  meta: MetaResponse | null;
  query: SearchQuery;
  onUpdateQuery: (q: SearchQuery) => void;
  onSelectSchedule: (schedule: ScheduleEnriched) => void;
}

export function SearchResultsView({
  meta,
  query,
  onUpdateQuery,
  onSelectSchedule,
}: SearchResultsViewProps) {
  const [schedules, setSchedules] = useState<ScheduleEnriched[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [busClassId, setBusClassId] = useState<number | ''>('');
  const [timeSlot, setTimeSlot] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<number>(650000);
  const [minSeats, setMinSeats] = useState<number>(query.passengers || 1);

  const uniqueCities = meta
    ? Array.from(new Set(meta.terminals.map((t) => t.city)))
    : ['Jakarta', 'Bandung', 'Semarang', 'Yogyakarta', 'Surabaya'];

  useEffect(() => {
    setMinSeats(query.passengers || 1);
  }, [query.passengers]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .searchSchedules({
        originCity: query.originCity,
        destinationCity: query.destinationCity,
        date: query.date,
        busClassId,
        maxPrice,
        timeSlot,
        minSeats,
      })
      .then((res) => {
        if (active) setSchedules(res.schedules);
      })
      .catch((err: unknown) => {
        if (active)
          setError(err instanceof Error ? err.message : 'Gagal memuat jadwal.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [
    query.originCity,
    query.destinationCity,
    query.date,
    busClassId,
    maxPrice,
    timeSlot,
    minSeats,
  ]);

  const handleResetFilters = () => {
    setBusClassId('');
    setTimeSlot('');
    setMaxPrice(650000);
    setMinSeats(1);
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Inline Search Adjuster */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#101B35] sm:p-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-3">
            <label
              htmlFor="res-origin"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Kota Asal
            </label>
            <select
              id="res-origin"
              value={query.originCity}
              onChange={(e) =>
                onUpdateQuery({ ...query, originCity: e.target.value })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Semua Kota Asal</option>
              {uniqueCities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-center sm:col-span-1">
            <button
              type="button"
              aria-label="Tukar kota asal dan tujuan"
              onClick={() =>
                onUpdateQuery({
                  ...query,
                  originCity: query.destinationCity,
                  destinationCity: query.originCity,
                })
              }
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:border-[#2457D6] hover:text-[#2457D6] dark:border-slate-700 dark:text-slate-300"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="res-dest"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Kota Tujuan
            </label>
            <select
              id="res-dest"
              value={query.destinationCity}
              onChange={(e) =>
                onUpdateQuery({ ...query, destinationCity: e.target.value })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">Semua Kota Tujuan</option>
              {uniqueCities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor="res-date"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Tanggal Berangkat
            </label>
            <input
              id="res-date"
              type="date"
              value={query.date}
              onChange={(e) => onUpdateQuery({ ...query, date: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="res-pax"
              className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
            >
              Penumpang
            </label>
            <select
              id="res-pax"
              value={query.passengers}
              onChange={(e) =>
                onUpdateQuery({ ...query, passengers: Number(e.target.value) })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n} Kursi
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Main Grid: Filters + Results */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Filters Sidebar */}
        <aside className="lg:col-span-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-bold text-[#101B35] dark:text-white">
                <Filter className="h-4 w-4 text-[#2457D6]" />
                <span>Filter Jadwal</span>
              </div>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#2457D6] hover:underline dark:text-[#60A5FA]"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </div>

            {/* Kelas Bus */}
            <div className="mt-5">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Kelas Bus
              </p>
              <div className="mt-2 flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setBusClassId('')}
                  className={`rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                    busClassId === ''
                      ? 'bg-[#2457D6] text-white'
                      : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
                  }`}
                >
                  Semua Kelas
                </button>
                {(meta?.busClasses ?? []).map((cls) => (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => setBusClassId(cls.id)}
                    className={`rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      busClassId === cls.id
                        ? 'bg-[#2457D6] text-white'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {cls.name} ({cls.seatLayout})
                  </button>
                ))}
              </div>
            </div>

            {/* Waktu Keberangkatan */}
            <div className="mt-6">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Waktu Berangkat
              </p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {[
                  { id: '', label: 'Semua' },
                  { id: 'pagi', label: 'Pagi (05–12)' },
                  { id: 'siang', label: 'Siang (12–17)' },
                  { id: 'malam', label: 'Malam (17–05)' },
                ].map((slot) => (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setTimeSlot(slot.id)}
                    className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                      timeSlot === slot.id
                        ? 'bg-[#101B35] text-white dark:bg-[#2457D6]'
                        : 'bg-slate-50 text-slate-700 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Harga Maksimal */}
            <div className="mt-6">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="filter-max-price"
                  className="font-semibold text-slate-600 dark:text-slate-300"
                >
                  Harga Maksimal
                </label>
                <span className="font-mono-tabular font-bold text-[#2457D6] dark:text-[#60A5FA]">
                  {formatRupiah(maxPrice)}
                </span>
              </div>
              <input
                id="filter-max-price"
                type="range"
                min={100000}
                max={650000}
                step={25000}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="mt-2 w-full accent-[#2457D6]"
              />
            </div>

            {/* Minimal Kursi */}
            <div className="mt-5">
              <label
                htmlFor="filter-min-seats"
                className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Minimal Kursi Tersedia
              </label>
              <select
                id="filter-min-seats"
                value={minSeats}
                onChange={(e) => setMinSeats(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <option key={n} value={n}>
                    Minimal {n} kursi tersedia
                  </option>
                ))}
              </select>
            </div>
          </div>
        </aside>

        {/* Results Column */}
        <section className="lg:col-span-9">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold text-[#101B35] dark:text-white">
                {query.originCity || 'Semua Kota'} →{' '}
                {query.destinationCity || 'Semua Tujuan'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {query.date
                  ? `Tanggal ${query.date}`
                  : 'Semua tanggal keberangkatan'}{' '}
                · Ditemukan{' '}
                <span className="font-mono-tabular font-semibold">
                  {schedules.length}
                </span>{' '}
                jadwal armada
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#101B35]"
                />
              ))}
            </div>
          ) : schedules.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#101B35]">
              <Search className="mx-auto h-10 w-10 text-slate-400" />
              <h2 className="mt-3 text-base font-bold text-[#101B35] dark:text-white">
                Tidak ada jadwal yang sesuai
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                Coba ubah tanggal keberangkatan, hapus filter kelas, atau lihat semua tanggal.
              </p>
              <div className="mt-5 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Reset Filter
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateQuery({ ...query, date: '' })}
                  className="rounded-lg bg-[#2457D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D47B5]"
                >
                  Tampilkan Semua Tanggal
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {schedules.map((sched) => {
                const dep = new Date(sched.departureTime);
                const arr = new Date(sched.arrivalTime);
                const depTime = dep.toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                const arrTime = arr.toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                });
                const depDate = dep.toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                });
                const durH = Math.floor(sched.estimatedMinutes / 60);
                const durM = sched.estimatedMinutes % 60;

                return (
                  <article
                    key={sched.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-[#2457D6]/50 dark:border-slate-800 dark:bg-[#101B35]"
                  >
                    <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
                      {/* Bus & Class Metadata */}
                      <div className="min-w-[210px]">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {sched.bus.code} · {sched.bus.plateNumber} · {depDate}
                        </p>
                        <h2 className="mt-1 flex items-center gap-2 text-base font-bold text-[#101B35] dark:text-white">
                          <BusIcon className="h-4 w-4 text-[#2457D6]" />
                          <span>{sched.busClass.name}</span>
                        </h2>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          {sched.bus.name} · Layout {sched.busClass.seatLayout}
                        </p>
                      </div>

                      {/* Time & Terminals */}
                      <div className="flex flex-1 items-center gap-4">
                        <div>
                          <p className="font-mono-tabular text-lg font-bold text-[#101B35] dark:text-white">
                            {depTime}
                          </p>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {sched.originTerminal.city}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {sched.originTerminal.name}
                          </p>
                        </div>

                        <div className="flex flex-1 flex-col items-center px-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            <Clock className="h-3 w-3" />
                            {durH}j {durM > 0 ? `${durM}m` : ''}
                          </span>
                          <div className="my-1.5 h-px w-full bg-slate-200 dark:bg-slate-700" />
                          <span className="text-[11px] text-slate-400">
                            {sched.distanceKm} km
                          </span>
                        </div>

                        <div className="text-right">
                          <p className="font-mono-tabular text-lg font-bold text-[#101B35] dark:text-white">
                            {arrTime}
                          </p>
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {sched.destinationTerminal.city}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {sched.destinationTerminal.name}
                          </p>
                        </div>
                      </div>

                      {/* Price & CTA */}
                      <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 lg:flex-col lg:items-end lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0 dark:border-slate-800">
                        <div className="lg:text-right">
                          <p className="font-mono-tabular text-lg font-extrabold text-[#2457D6] dark:text-[#60A5FA]">
                            {formatRupiah(sched.price)}
                          </p>
                          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            {sched.availableSeatsCount} kursi tersedia
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectSchedule(sched)}
                          className="whitespace-nowrap rounded-lg bg-[#FF8A3D] px-5 py-2.5 text-xs font-bold text-[#101B35] transition-colors hover:bg-[#f47a2a]"
                        >
                          Pilih Kursi
                        </button>
                      </div>
                    </div>

                    <p className="mt-3.5 border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      Fasilitas: {sched.busClass.facilities.join(' · ')}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
