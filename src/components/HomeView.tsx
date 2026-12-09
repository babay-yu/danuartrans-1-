import {
  ArrowRight,
  ArrowLeftRight,
  Calendar,
  Check,
  Copy,
  MapPin,
  Search,
  Star,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MetaResponse } from '../lib/api';
import { formatRupiah } from '../shared/bookingLogic';

export interface SearchQuery {
  originCity: string;
  destinationCity: string;
  date: string;
  passengers: number;
}

interface HomeViewProps {
  meta: MetaResponse | null;
  initialSearch: SearchQuery;
  onSearch: (query: SearchQuery) => void;
  onApplyVoucherFromHome: (code: string) => void;
}

const ROUTE_IMAGES: Record<string, string> = {
  Yogyakarta: '/src/assets/images/route_jakarta_yogyakarta_1795482919264.jpg',
  Bandung: '/src/assets/images/route_jakarta_bandung_1795482920007.jpg',
  Surabaya: '/src/assets/images/route_jakarta_surabaya_1795482920513.jpg',
};

export function HomeView({
  meta,
  initialSearch,
  onSearch,
  onApplyVoucherFromHome,
}: HomeViewProps) {
  const [originCity, setOriginCity] = useState(initialSearch.originCity);
  const [destinationCity, setDestinationCity] = useState(
    initialSearch.destinationCity
  );
  const [date, setDate] = useState(initialSearch.date);
  const [passengers, setPassengers] = useState(initialSearch.passengers);
  const [originFocused, setOriginFocused] = useState(false);
  const [destFocused, setDestFocused] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const uniqueCities = useMemo(() => {
    if (!meta) return ['Jakarta', 'Bandung', 'Semarang', 'Yogyakarta', 'Surabaya'];
    return Array.from(new Set(meta.terminals.map((t) => t.city)));
  }, [meta]);

  const originSuggestions = useMemo(() => {
    const q = originCity.trim().toLowerCase();
    return uniqueCities.filter((c) => !q || c.toLowerCase().includes(q));
  }, [uniqueCities, originCity]);

  const destSuggestions = useMemo(() => {
    const q = destinationCity.trim().toLowerCase();
    return uniqueCities.filter((c) => !q || c.toLowerCase().includes(q));
  }, [uniqueCities, destinationCity]);

  const handleSwap = () => {
    setOriginCity(destinationCity);
    setDestinationCity(originCity);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!originCity.trim() || !destinationCity.trim()) {
      setFormError('Pilih kota asal dan kota tujuan terlebih dahulu.');
      return;
    }
    if (originCity.trim().toLowerCase() === destinationCity.trim().toLowerCase()) {
      setFormError('Kota asal dan kota tujuan tidak boleh sama.');
      return;
    }
    setFormError(null);
    onSearch({ originCity, destinationCity, date, passengers });
  };

  const handleCopyVoucher = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    onApplyVoucherFromHome(code);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  return (
    <main>
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden bg-[#101B35] text-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid items-stretch gap-10 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold tracking-wide text-[#FF8A3D]">
                Armada Resmi PO DanuarTrans · Pulau Jawa
              </p>
              <h1 className="mt-3 text-balance text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                Perjalanan Antarkota Eksekutif, Pilih Kursi Sendiri dalam Hitungan Detik
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300">
                Satu armada resmi, jadwal terjamin tepat waktu, kunci kursi real-time tanpa
                biaya perantara, dan langsung masuk terminal dengan e-ticket QR code.
              </p>

              <div className="mt-8 grid grid-cols-3 gap-6 border-t border-white/10 pt-6">
                <div>
                  <p className="font-mono-tabular text-2xl font-bold text-white">98,4%</p>
                  <p className="mt-0.5 text-xs text-slate-300">Ketepatan Waktu</p>
                </div>
                <div>
                  <p className="font-mono-tabular text-2xl font-bold text-white">3 Kelas</p>
                  <p className="mt-0.5 text-xs text-slate-300">Executive hingga Sleeper</p>
                </div>
                <div>
                  <p className="font-mono-tabular text-2xl font-bold text-white">4.9 / 5</p>
                  <p className="mt-0.5 text-xs text-slate-300">Penilaian Penumpang</p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[260px] overflow-hidden rounded-2xl border border-white/10 bg-slate-900 shadow-2xl">
                <img
                  src="/src/assets/images/hero_danuartrans_coach_1795482919063.jpg"
                  alt="Armada Bus Eksekutif PO DanuarTrans di terminal modern"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#101B35]/70 via-transparent to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-xs text-white/90">
                  <span>Terminal Pulo Gebang · Keberangkatan Harian</span>
                  <span className="font-mono-tabular font-semibold text-[#FF8A3D]">
                    Direct Operator
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* SEARCH BAR CARD */}
          <form
            onSubmit={handleSubmit}
            className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 text-[#101B35] shadow-xl dark:border-slate-700 dark:bg-[#0F172A] dark:text-white sm:p-6"
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              {/* Kota Asal with Autocomplete */}
              <div className="relative md:col-span-3">
                <label
                  htmlFor="search-origin"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Kota Asal
                </label>
                <div className="relative mt-1.5">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#2457D6]" />
                  <input
                    id="search-origin"
                    type="text"
                    value={originCity}
                    onFocus={() => setOriginFocused(true)}
                    onBlur={() => setTimeout(() => setOriginFocused(false), 180)}
                    onChange={(e) => setOriginCity(e.target.value)}
                    placeholder="Pilih kota asal"
                    autoComplete="off"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-3 text-sm font-medium text-[#101B35] focus:border-[#2457D6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                {originFocused && originSuggestions.length > 0 && (
                  <ul className="absolute z-30 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    {originSuggestions.map((city) => (
                      <li key={city}>
                        <button
                          type="button"
                          onMouseDown={() => {
                            setOriginCity(city);
                            setOriginFocused(false);
                          }}
                          className="w-full px-3.5 py-2 text-left text-sm text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {city}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Swap Button */}
              <div className="flex justify-center md:col-span-1">
                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label="Tukar kota asal dan tujuan"
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:border-[#2457D6] hover:text-[#2457D6] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>
              </div>

              {/* Kota Tujuan with Autocomplete */}
              <div className="relative md:col-span-3">
                <label
                  htmlFor="search-destination"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Kota Tujuan
                </label>
                <div className="relative mt-1.5">
                  <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#FF8A3D]" />
                  <input
                    id="search-destination"
                    type="text"
                    value={destinationCity}
                    onFocus={() => setDestFocused(true)}
                    onBlur={() => setTimeout(() => setDestFocused(false), 180)}
                    onChange={(e) => setDestinationCity(e.target.value)}
                    placeholder="Pilih kota tujuan"
                    autoComplete="off"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-3 text-sm font-medium text-[#101B35] focus:border-[#2457D6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                {destFocused && destSuggestions.length > 0 && (
                  <ul className="absolute z-30 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    {destSuggestions.map((city) => (
                      <li key={city}>
                        <button
                          type="button"
                          onMouseDown={() => {
                            setDestinationCity(city);
                            setDestFocused(false);
                          }}
                          className="w-full px-3.5 py-2 text-left text-sm text-slate-800 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          {city}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Tanggal */}
              <div className="md:col-span-2">
                <label
                  htmlFor="search-date"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Tanggal Berangkat
                </label>
                <div className="relative mt-1.5">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="search-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-2.5 text-sm font-medium text-[#101B35] focus:border-[#2457D6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Penumpang */}
              <div className="md:col-span-1">
                <label
                  htmlFor="search-passengers"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Kursi
                </label>
                <div className="relative mt-1.5">
                  <Users className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <select
                    id="search-passengers"
                    value={passengers}
                    onChange={(e) => setPassengers(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2.5 pl-8 pr-2 text-sm font-medium text-[#101B35] focus:border-[#2457D6] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Submit CTA */}
              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#FF8A3D] px-5 py-2.5 text-sm font-bold text-[#101B35] shadow-sm transition-colors hover:bg-[#f57c2d]"
                >
                  <Search className="h-4 w-4" />
                  <span>Cari Tiket</span>
                </button>
              </div>
            </div>

            {formError && (
              <p role="alert" className="mt-3 text-xs font-semibold text-red-600">
                {formError}
              </p>
            )}
          </form>
        </div>
      </section>

      {/* 2. RUTE POPULER */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#101B35] dark:text-white sm:text-3xl">
              Rute Populer DanuarTrans
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
              Pilih koridor favorit dengan keberangkatan langsung setiap hari.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onSearch({
                originCity: '',
                destinationCity: '',
                date,
                passengers,
              })
            }
            className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-[#2457D6] hover:underline dark:text-[#60A5FA]"
          >
            <span>Lihat semua jadwal</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {(meta?.popularRoutes ?? []).map((route) => {
            const imgSrc =
              ROUTE_IMAGES[route.destination.city] ??
              '/src/assets/images/route_jakarta_yogyakarta_1795482919264.jpg';
            const hours = Math.floor(route.estimatedMinutes / 60);
            const mins = route.estimatedMinutes % 60;
            return (
              <article
                key={route.id}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-transform duration-200 hover:-translate-y-0.5 dark:border-slate-800 dark:bg-[#101B35]"
              >
                <div className="aspect-[4/3] overflow-hidden bg-slate-200 dark:bg-slate-800">
                  <img
                    src={imgSrc}
                    alt={`${route.origin.city} ke ${route.destination.city}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="p-5">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {route.distanceKm} km · Estimasi {hours} jam{' '}
                    {mins > 0 ? `${mins} mnt` : ''}
                  </p>
                  <h3 className="mt-1.5 text-lg font-bold text-[#101B35] dark:text-white">
                    {route.origin.city} → {route.destination.city}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {route.origin.name} ke {route.destination.name}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                    <div>
                      <span className="block text-xs text-slate-500 dark:text-slate-400">
                        Mulai dari
                      </span>
                      <span className="font-mono-tabular text-base font-bold text-[#2457D6] dark:text-[#60A5FA]">
                        {formatRupiah(route.basePrice)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onSearch({
                          originCity: route.origin.city,
                          destinationCity: route.destination.city,
                          date,
                          passengers,
                        })
                      }
                      className="rounded-lg bg-[#101B35] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#2457D6] dark:bg-[#2457D6] dark:hover:bg-[#1E46B3]"
                    >
                      Cari Jadwal
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* 3. PROMO & VOUCHER */}
      <section className="border-y border-slate-200 bg-white py-14 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold tracking-tight text-[#101B35] dark:text-white">
            Promo Perjalanan Aktif
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Salin kode voucher untuk mendapatkan potongan langsung saat checkout.
          </p>

          <div className="mt-7 grid grid-cols-1 gap-5 md:grid-cols-3">
            {(meta?.vouchers ?? []).map((v) => (
              <div
                key={v.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-[#F5F7FB] p-5 dark:border-slate-800 dark:bg-[#101B35]"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Kuota tersisa {Math.max(0, v.quota - v.usedCount)} · Min. transaksi{' '}
                    {formatRupiah(v.minPurchase)}
                  </p>
                  <h3 className="mt-1.5 text-base font-bold text-[#101B35] dark:text-white">
                    {v.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {v.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3.5 dark:border-slate-800">
                  <span className="font-mono-tabular text-sm font-bold tracking-wider text-[#2457D6] dark:text-[#60A5FA]">
                    {v.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyVoucher(v.code)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#101B35] transition-colors hover:border-[#2457D6] hover:text-[#2457D6] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    {copiedCode === v.code ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin Kode</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. FASILITAS & KELAS ARMADA */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid items-stretch gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="h-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900">
              <img
                src="/src/assets/images/interior_sleeper_suite_1795482919238.jpg"
                alt="Interior kabin premium DanuarTrans dengan kursi rebah dan pencahayaan hangat"
                referrerPolicy="no-referrer"
                className="h-full min-h-[280px] w-full object-cover"
              />
            </div>
          </div>

          <div className="flex flex-col justify-center lg:col-span-7">
            <h2 className="text-2xl font-bold tracking-tight text-[#101B35] dark:text-white sm:text-3xl">
              Tiga Pilihan Kelas Kabin DanuarTrans
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Seluruh armada dirawat berkala di garasi pusat kami untuk kenyamanan maksimal.
            </p>

            <div className="mt-6 space-y-4">
              {(meta?.busClasses ?? []).map((cls, idx) => (
                <div
                  key={cls.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-base font-bold text-[#101B35] dark:text-white">
                      0{idx + 1}. {cls.name}
                    </h3>
                    <span className="font-mono-tabular text-xs font-semibold text-[#2457D6] dark:text-[#60A5FA]">
                      Konfigurasi Kursi {cls.seatLayout}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {cls.description}
                  </p>
                  <p className="mt-2.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                    {cls.facilities.join(' · ')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 5. ULASAN PENUMPANG */}
      <section className="border-t border-slate-200 bg-white py-14 dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold tracking-tight text-[#101B35] dark:text-white">
            Ulasan Penumpang Terverifikasi
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
            Pengalaman nyata pelanggan yang telah berangkat bersama DanuarTrans.
          </p>

          <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-3">
            {(meta?.reviews ?? []).slice(0, 3).map((rev) => (
              <article
                key={rev.id}
                className="rounded-xl border border-slate-200 bg-[#F5F7FB] p-5 dark:border-slate-800 dark:bg-[#101B35]"
              >
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {rev.routeLabel} · {rev.busClassName}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#FF8A3D]">
                    <Star className="h-3.5 w-3.5 fill-[#FF8A3D]" />
                    {rev.rating}.0
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  “{rev.comment}”
                </p>
                <p className="mt-4 text-xs font-bold text-[#101B35] dark:text-white">
                  {rev.userName}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
