import {
  BarChart3,
  Bus as BusIcon,
  CalendarClock,
  Download,
  MapPinned,
  Plus,
  Receipt,
  Tag,
  Trash2,
} from 'lucide-react';
import Chart from 'chart.js/auto';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { formatRupiah } from '../shared/bookingLogic';
import type {
  BookingSummaryEnriched,
  Bus,
  BusClass,
  Route,
  ScheduleEnriched,
  Terminal,
  User,
  Voucher,
} from '../shared/types';

interface AdminDashboardProps {
  user: User;
  onLogout: () => void;
}

interface AdminOverviewData {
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
}

export function AdminDashboard({ user, onLogout }: AdminDashboardProps) {
  const [tab, setTab] = useState<
    'overview' | 'schedules' | 'buses' | 'routes' | 'vouchers' | 'transactions'
  >('overview');
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const routeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const classCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Forms
  const [busForm, setBusForm] = useState({
    busClassId: 1,
    code: '',
    plateNumber: '',
    name: '',
    totalSeats: 32,
  });
  const [terminalForm, setTerminalForm] = useState({
    city: '',
    name: '',
    code: '',
    address: '',
  });
  const [routeForm, setRouteForm] = useState({
    originTerminalId: 1,
    destinationTerminalId: 5,
    distanceKm: 500,
    estimatedMinutes: 420,
    basePrice: 240000,
  });
  const [scheduleForm, setScheduleForm] = useState({
    routeId: 1,
    busId: 1,
    departureTime: '',
    arrivalTime: '',
    price: 250000,
  });
  const [voucherForm, setVoucherForm] = useState({
    code: '',
    title: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: 15,
    maxDiscount: 50000,
    minPurchase: 150000,
    quota: 100,
    validUntil: '2027-01-31',
  });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminOverview();
      setData(res);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Render Chart.js charts cleanly
  useEffect(() => {
    if (tab !== 'overview' || !data) return;
    let routeChart: Chart | null = null;
    let classChart: Chart | null = null;

    if (routeCanvasRef.current) {
      routeChart = new Chart(routeCanvasRef.current, {
        type: 'bar',
        data: {
          labels: data.charts.routeStats.map((r) => r.label),
          datasets: [
            {
              label: 'Pendapatan (Rp)',
              data: data.charts.routeStats.map((r) => r.revenue),
              backgroundColor: '#2457D6',
              borderRadius: 6,
              maxBarThickness: 56,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
        },
      });
    }

    if (classCanvasRef.current) {
      classChart = new Chart(classCanvasRef.current, {
        type: 'doughnut',
        data: {
          labels: data.charts.revenueByClass.map((c) => c.label),
          datasets: [
            {
              data: data.charts.revenueByClass.map((c) => c.value),
              backgroundColor: ['#101B35', '#2457D6', '#FF8A3D'],
              borderWidth: 0,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
        },
      });
    }

    return () => {
      routeChart?.destroy();
      classChart?.destroy();
    };
  }, [tab, data]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleExportCsv = () => {
    if (!data) return;
    const rows = [
      ['Kode Booking', 'Pemesan', 'Rute', 'Status', 'Total', 'Tanggal'],
      ...data.bookings.map((b) => [
        b.booking.bookingCode,
        b.booking.contactName,
        `${b.schedule.originTerminal.city} - ${b.schedule.destinationTerminal.city}`,
        b.booking.status,
        String(b.booking.totalAmount),
        b.booking.createdAt,
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'laporan-penjualan-danuartrans.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateBus = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createBus(busForm);
      setBusForm({ ...busForm, code: '', plateNumber: '', name: '' });
      notify('Armada bus berhasil ditambahkan.');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Gagal menambah bus.');
    }
  };

  const handleCreateTerminal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createTerminal(terminalForm);
      setTerminalForm({ city: '', name: '', code: '', address: '' });
      notify('Terminal berhasil ditambahkan.');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Gagal menambah terminal.');
    }
  };

  const handleCreateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createRoute(routeForm);
      notify('Rute baru berhasil ditambahkan.');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Gagal menambah rute.');
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createSchedule(scheduleForm);
      notify('Jadwal keberangkatan & peta kursi otomatis dibuat.');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Gagal membuat jadwal.');
    }
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createVoucher(voucherForm);
      setVoucherForm({ ...voucherForm, code: '', title: '' });
      notify('Voucher promo baru berhasil dibuat.');
      await loadOverview();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Gagal membuat voucher.');
    }
  };

  if (loading && !data) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-10">
        <div className="h-48 animate-pulse rounded-2xl bg-white dark:bg-[#101B35]" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Admin Operasional PO DanuarTrans · {user.email}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#101B35] dark:text-white">
            Manajemen Armada, Jadwal & Penjualan
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor Laporan CSV</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg bg-[#101B35] px-4 py-2 text-xs font-semibold text-white dark:bg-[#2457D6]"
          >
            Keluar
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {[
          { id: 'overview', label: 'Statistik & Grafik', icon: BarChart3 },
          { id: 'schedules', label: 'Jadwal & Tarif', icon: CalendarClock },
          { id: 'buses', label: 'Armada Bus', icon: BusIcon },
          { id: 'routes', label: 'Terminal & Rute', icon: MapPinned },
          { id: 'vouchers', label: 'Voucher Promo', icon: Tag },
          { id: 'transactions', label: 'Transaksi & Pelanggan', icon: Receipt },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? 'bg-[#2457D6] text-white'
                  : 'bg-white text-slate-600 hover:bg-slate-100 dark:bg-[#101B35] dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-[#101B35] dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          {feedback}
        </div>
      )}

      {/* TAB: OVERVIEW + CHARTS */}
      {tab === 'overview' && data && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'Total Pendapatan Terkonfirmasi',
                val: formatRupiah(data.kpis.totalRevenue),
              },
              {
                label: 'Tiket Terjual / Penumpang',
                val: `${data.kpis.confirmedCount} Order · ${data.kpis.totalPassengers} Kursi`,
              },
              {
                label: 'Okupansi Kursi Armada',
                val: `${data.kpis.occupancyRate}%`,
              },
              {
                label: 'Armada & Jadwal Aktif',
                val: `${data.kpis.activeBuses} Bus · ${data.kpis.activeSchedules} Jadwal`,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </p>
                <p className="mt-2 font-mono-tabular text-lg font-extrabold text-[#101B35] dark:text-white">
                  {kpi.val}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#101B35]">
              <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
                Pendapatan Penjualan per Rute
              </h2>
              <div className="mt-4 h-64">
                <canvas ref={routeCanvasRef} />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-[#101B35]">
              <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
                Distribusi Pendapatan per Kelas
              </h2>
              <div className="mt-4 h-64">
                <canvas ref={classCanvasRef} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: SCHEDULES */}
      {tab === 'schedules' && data && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateSchedule}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-[#101B35]"
          >
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Tambah Jadwal Keberangkatan
            </h2>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Rute
              </label>
              <select
                value={scheduleForm.routeId}
                onChange={(e) =>
                  setScheduleForm({ ...scheduleForm, routeId: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {data.routes.map((r) => {
                  const o = data.terminals.find((t) => t.id === r.originTerminalId);
                  const d = data.terminals.find((t) => t.id === r.destinationTerminalId);
                  return (
                    <option key={r.id} value={r.id}>
                      {o?.city} → {d?.city}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Armada Bus (1 Jadwal = 1 Armada)
              </label>
              <select
                value={scheduleForm.busId}
                onChange={(e) =>
                  setScheduleForm({ ...scheduleForm, busId: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {data.buses.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name} ({b.totalSeats} kursi)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Waktu Berangkat
              </label>
              <input
                type="datetime-local"
                required
                value={scheduleForm.departureTime}
                onChange={(e) =>
                  setScheduleForm({ ...scheduleForm, departureTime: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Estimasi Tiba
              </label>
              <input
                type="datetime-local"
                required
                value={scheduleForm.arrivalTime}
                onChange={(e) =>
                  setScheduleForm({ ...scheduleForm, arrivalTime: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Tarif Tiket (Rp)
              </label>
              <input
                type="number"
                required
                min={50000}
                value={scheduleForm.price}
                onChange={(e) =>
                  setScheduleForm({ ...scheduleForm, price: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2457D6] px-4 py-2.5 text-xs font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              <span>Terbitkan Jadwal</span>
            </button>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Daftar Jadwal Aktif ({data.schedules.length})
            </h2>
            <table className="mt-4 w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2">Rute</th>
                  <th className="py-2">Armada</th>
                  <th className="py-2">Berangkat</th>
                  <th className="py-2 text-right">Tarif</th>
                  <th className="py-2 text-right">Kursi</th>
                  <th className="py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.schedules.slice(0, 15).map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 font-semibold text-[#101B35] dark:text-white">
                      {s.originTerminal.city} → {s.destinationTerminal.city}
                    </td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-300">
                      {s.bus.code} · {s.busClass.name}
                    </td>
                    <td className="py-2.5 font-mono-tabular text-slate-600 dark:text-slate-300">
                      {new Date(s.departureTime).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-semibold">
                      {formatRupiah(s.price)}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular">
                      {s.availableSeatsCount}/{s.totalSeatsCount}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        aria-label={`Hapus jadwal ${s.id}`}
                        onClick={async () => {
                          try {
                            await api.deleteSchedule(s.id);
                            notify('Jadwal dihapus.');
                            loadOverview();
                          } catch (err: unknown) {
                            notify(err instanceof Error ? err.message : 'Gagal menghapus.');
                          }
                        }}
                        className="text-red-600 hover:underline"
                      >
                        <Trash2 className="inline h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: BUSES */}
      {tab === 'buses' && data && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateBus}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-[#101B35]"
          >
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Tambah Armada PO DanuarTrans
            </h2>
            <input
              type="text"
              required
              placeholder="Kode Bus (mis. DT-401)"
              value={busForm.code}
              onChange={(e) => setBusForm({ ...busForm, code: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              placeholder="Plat Nomor (mis. B 7401 DTR)"
              value={busForm.plateNumber}
              onChange={(e) =>
                setBusForm({ ...busForm, plateNumber: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              placeholder="Nama Armada (mis. DanuarTrans Werkudara)"
              value={busForm.name}
              onChange={(e) => setBusForm({ ...busForm, name: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <select
              value={busForm.busClassId}
              onChange={(e) =>
                setBusForm({ ...busForm, busClassId: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {data.busClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.seatLayout})
                </option>
              ))}
            </select>
            <input
              type="number"
              required
              min={8}
              max={50}
              value={busForm.totalSeats}
              onChange={(e) =>
                setBusForm({ ...busForm, totalSeats: Number(e.target.value) })
              }
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#2457D6] px-4 py-2 text-xs font-bold text-white"
            >
              Simpan Armada
            </button>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Daftar Armada Resmi ({data.buses.length})
            </h2>
            <table className="mt-4 w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2">Kode</th>
                  <th className="py-2">Nama Armada</th>
                  <th className="py-2">Plat</th>
                  <th className="py-2">Kelas</th>
                  <th className="py-2 text-right">Kursi</th>
                  <th className="py-2 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.buses.map((b) => {
                  const cls = data.busClasses.find((c) => c.id === b.busClassId);
                  return (
                    <tr key={b.id}>
                      <td className="py-2.5 font-mono-tabular font-bold">{b.code}</td>
                      <td className="py-2.5 font-semibold">{b.name}</td>
                      <td className="py-2.5 font-mono-tabular">{b.plateNumber}</td>
                      <td className="py-2.5">{cls?.name}</td>
                      <td className="py-2.5 text-right font-mono-tabular">
                        {b.totalSeats}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.deleteBus(b.id);
                              notify('Armada dihapus.');
                              loadOverview();
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Gagal.');
                            }
                          }}
                          className="text-red-600"
                        >
                          <Trash2 className="inline h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: TERMINALS & ROUTES */}
      {tab === 'routes' && data && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-5">
            <form
              onSubmit={handleCreateTerminal}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]"
            >
              <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
                Tambah Terminal
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Kota (mis. Malang)"
                  value={terminalForm.city}
                  onChange={(e) =>
                    setTerminalForm({ ...terminalForm, city: e.target.value })
                  }
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="Kode (mis. MLG-ARJ)"
                  value={terminalForm.code}
                  onChange={(e) =>
                    setTerminalForm({ ...terminalForm, code: e.target.value })
                  }
                  className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Nama Terminal"
                value={terminalForm.name}
                onChange={(e) =>
                  setTerminalForm({ ...terminalForm, name: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Alamat lengkap"
                value={terminalForm.address}
                onChange={(e) =>
                  setTerminalForm({ ...terminalForm, address: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#2457D6] px-4 py-2 text-xs font-bold text-white"
              >
                Simpan Terminal
              </button>
            </form>

            <form
              onSubmit={handleCreateRoute}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]"
            >
              <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
                Tambah Rute Baru
              </h2>
              <select
                value={routeForm.originTerminalId}
                onChange={(e) =>
                  setRouteForm({
                    ...routeForm,
                    originTerminalId: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {data.terminals.map((t) => (
                  <option key={t.id} value={t.id}>
                    Asal: {t.city} — {t.name}
                  </option>
                ))}
              </select>
              <select
                value={routeForm.destinationTerminalId}
                onChange={(e) =>
                  setRouteForm({
                    ...routeForm,
                    destinationTerminalId: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {data.terminals.map((t) => (
                  <option key={t.id} value={t.id}>
                    Tujuan: {t.city} — {t.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  required
                  placeholder="KM"
                  value={routeForm.distanceKm}
                  onChange={(e) =>
                    setRouteForm({ ...routeForm, distanceKm: Number(e.target.value) })
                  }
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  required
                  placeholder="Menit"
                  value={routeForm.estimatedMinutes}
                  onChange={(e) =>
                    setRouteForm({
                      ...routeForm,
                      estimatedMinutes: Number(e.target.value),
                    })
                  }
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
                <input
                  type="number"
                  required
                  placeholder="Tarif dasar"
                  value={routeForm.basePrice}
                  onChange={(e) =>
                    setRouteForm({ ...routeForm, basePrice: Number(e.target.value) })
                  }
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-[#101B35] px-4 py-2 text-xs font-bold text-white dark:bg-[#2457D6]"
              >
                Simpan Rute
              </button>
            </form>
          </div>

          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]">
              <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
                Daftar Terminal ({data.terminals.length})
              </h2>
              <div className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {data.terminals.map((t) => (
                  <div key={t.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <span className="font-mono-tabular font-bold text-[#2457D6]">
                        {t.code}
                      </span>{' '}
                      · <strong>{t.city}</strong> — {t.name}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.deleteTerminal(t.id);
                          notify('Terminal dihapus.');
                          loadOverview();
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Gagal.');
                        }
                      }}
                      className="text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]">
              <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
                Daftar Rute ({data.routes.length})
              </h2>
              <div className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
                {data.routes.map((r) => {
                  const o = data.terminals.find((t) => t.id === r.originTerminalId);
                  const d = data.terminals.find((t) => t.id === r.destinationTerminalId);
                  return (
                    <div key={r.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <strong>
                          {o?.city} → {d?.city}
                        </strong>{' '}
                        · {r.distanceKm} km · Dasar {formatRupiah(r.basePrice)}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.deleteRoute(r.id);
                            notify('Rute dihapus.');
                            loadOverview();
                          } catch (err: unknown) {
                            notify(err instanceof Error ? err.message : 'Gagal.');
                          }
                        }}
                        className="text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: VOUCHERS */}
      {tab === 'vouchers' && data && (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateVoucher}
            className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-[#101B35]"
          >
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Buat Voucher Promo Baru
            </h2>
            <input
              type="text"
              required
              placeholder="Kode (mis. LIBURAN25)"
              value={voucherForm.code}
              onChange={(e) =>
                setVoucherForm({ ...voucherForm, code: e.target.value.toUpperCase() })
              }
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono-tabular text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <input
              type="text"
              required
              placeholder="Judul Promo"
              value={voucherForm.title}
              onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={voucherForm.discountType}
                onChange={(e) =>
                  setVoucherForm({
                    ...voucherForm,
                    discountType: e.target.value as 'percent' | 'fixed',
                  })
                }
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="percent">Persen (%)</option>
                <option value="fixed">Nominal (Rp)</option>
              </select>
              <input
                type="number"
                required
                min={1}
                value={voucherForm.discountValue}
                onChange={(e) =>
                  setVoucherForm({
                    ...voucherForm,
                    discountValue: Number(e.target.value),
                  })
                }
                className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <input
              type="date"
              required
              value={voucherForm.validUntil}
              onChange={(e) =>
                setVoucherForm({ ...voucherForm, validUntil: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-[#2457D6] px-4 py-2 text-xs font-bold text-white"
            >
              Terbitkan Voucher
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Daftar Voucher Promo ({data.vouchers.length})
            </h2>
            <div className="mt-4 divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {data.vouchers.map((v) => (
                <div
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <span className="font-mono-tabular font-bold text-[#2457D6]">
                      {v.code}
                    </span>{' '}
                    · <strong>{v.title}</strong>
                    <p className="text-slate-500 dark:text-slate-400">
                      Terpakai {v.usedCount}/{v.quota} · Status:{' '}
                      {v.isActive ? 'Aktif' : 'Nonaktif'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await api.toggleVoucher(v.id, !v.isActive);
                        loadOverview();
                      }}
                      className="rounded border border-slate-300 px-2.5 py-1 font-semibold dark:border-slate-700"
                    >
                      {v.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteVoucher(v.id);
                        loadOverview();
                      }}
                      className="text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: TRANSACTIONS & CUSTOMERS */}
      {tab === 'transactions' && data && (
        <div className="mt-6 space-y-6">
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Seluruh Transaksi Booking ({data.bookings.length})
            </h2>
            <table className="mt-4 w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2">Kode Booking</th>
                  <th className="py-2">Pemesan</th>
                  <th className="py-2">Rute</th>
                  <th className="py-2">Kursi</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.bookings.map((b) => (
                  <tr key={b.booking.id}>
                    <td className="py-2.5 font-mono-tabular font-bold">
                      {b.booking.bookingCode}
                    </td>
                    <td className="py-2.5">{b.booking.contactName}</td>
                    <td className="py-2.5">
                      {b.schedule.originTerminal.city} →{' '}
                      {b.schedule.destinationTerminal.city}
                    </td>
                    <td className="py-2.5 font-mono-tabular">
                      {b.details.map((d) => d.seatNumber).join(', ')}
                    </td>
                    <td className="py-2.5 uppercase font-semibold">
                      {b.booking.status}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-bold">
                      {formatRupiah(b.booking.totalAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
              Data Pelanggan Terdaftar ({data.customers.length})
            </h2>
            <table className="mt-4 w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2">Nama</th>
                  <th className="py-2">Email</th>
                  <th className="py-2">No. HP</th>
                  <th className="py-2 text-right">Total Booking</th>
                  <th className="py-2 text-right">Saldo Poin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.customers.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 font-semibold">{c.name}</td>
                    <td className="py-2.5">{c.email}</td>
                    <td className="py-2.5 font-mono-tabular">{c.phone}</td>
                    <td className="py-2.5 text-right font-mono-tabular">
                      {c.totalBookings}
                    </td>
                    <td className="py-2.5 text-right font-mono-tabular font-bold text-[#2457D6]">
                      {c.pointsBalance}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
