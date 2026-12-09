import { Award, Bell, Check, QrCode, Star, Ticket as TicketIcon, User as UserIcon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatRupiah } from '../shared/bookingLogic';
import type {
  BookingSummaryEnriched,
  LoyaltyPoint,
  NotificationItem,
  User,
} from '../shared/types';

interface CustomerDashboardProps {
  user: User;
  onUserUpdated: (user: User) => void;
  onOpenETicket: (summary: BookingSummaryEnriched) => void;
  onOpenPayment: (summary: BookingSummaryEnriched) => void;
  onLogout: () => void;
}

export function CustomerDashboard({
  user,
  onUserUpdated,
  onOpenETicket,
  onOpenPayment,
  onLogout,
}: CustomerDashboardProps) {
  const [tab, setTab] = useState<'active' | 'history' | 'points' | 'notifications' | 'profile'>(
    'active'
  );
  const [bookings, setBookings] = useState<BookingSummaryEnriched[]>([]);
  const [pointsBalance, setPointsBalance] = useState(0);
  const [pointsHistory, setPointsHistory] = useState<LoyaltyPoint[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [reviewedIds, setReviewedIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);

  // Review state
  const [reviewBookingId, setReviewBookingId] = useState<number | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  // Profile edit state
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [profileSaved, setProfileSaved] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getCustomerDashboard();
      setBookings(res.bookings);
      setPointsBalance(res.pointsBalance);
      setPointsHistory(res.pointsHistory);
      setNotifications(res.notifications);
      setReviewedIds(res.reviewedBookingIds);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeBookings = bookings.filter(
    (b) => b.booking.status === 'confirmed' || b.booking.status === 'pending'
  );
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBookingId) return;
    setReviewMsg(null);
    try {
      await api.submitReview({
        bookingId: reviewBookingId,
        rating: reviewRating,
        comment: reviewComment,
      });
      setReviewBookingId(null);
      setReviewComment('');
      setReviewMsg('Terima kasih! Ulasan Anda berhasil dipublikasikan.');
      await loadData();
    } catch (err: unknown) {
      setReviewMsg(err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.updateProfile({ name: profileName, phone: profilePhone });
    onUserUpdated(res.user);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2500);
  };

  const handleMarkRead = async () => {
    await api.markNotificationsRead();
    await loadData();
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Dashboard Pelanggan · {user.email}
          </p>
          <h1 className="mt-1 text-2xl font-bold text-[#101B35] dark:text-white">
            Halo, {user.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Saldo Poin Reward
            </span>
            <p className="font-mono-tabular text-xl font-extrabold text-[#2457D6] dark:text-[#60A5FA]">
              {pointsBalance} Poin
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            Keluar Akun
          </button>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        {[
          { id: 'active', label: `Tiket Aktif (${activeBookings.length})`, icon: TicketIcon },
          { id: 'history', label: `Semua Riwayat (${bookings.length})`, icon: QrCode },
          { id: 'points', label: 'Poin Reward', icon: Award },
          { id: 'notifications', label: `Notifikasi (${unreadCount})`, icon: Bell },
          { id: 'profile', label: 'Profil Saya', icon: UserIcon },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                isActive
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

      {reviewMsg && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {reviewMsg}
        </div>
      )}

      {/* Tab Content */}
      <div className="mt-6">
        {loading ? (
          <div className="h-40 animate-pulse rounded-2xl bg-white dark:bg-[#101B35]" />
        ) : tab === 'active' || tab === 'history' ? (
          <div className="space-y-4">
            {(tab === 'active' ? activeBookings : bookings).length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#101B35] dark:text-slate-400">
                Belum ada data pemesanan pada kategori ini.
              </div>
            ) : (
              (tab === 'active' ? activeBookings : bookings).map((item) => {
                const isConfirmed = item.booking.status === 'confirmed';
                const isPending = item.booking.status === 'pending';
                const canReview =
                  isConfirmed && !reviewedIds.includes(item.booking.id);

                return (
                  <article
                    key={item.booking.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#101B35]"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="font-mono-tabular text-xs font-semibold text-slate-500 dark:text-slate-400">
                          {item.booking.bookingCode} · Status:{' '}
                          <span className="uppercase text-[#2457D6] dark:text-[#60A5FA]">
                            {item.booking.status}
                          </span>
                        </p>
                        <h2 className="mt-1 text-base font-bold text-[#101B35] dark:text-white">
                          {item.schedule.originTerminal.city} →{' '}
                          {item.schedule.destinationTerminal.city}
                        </h2>
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                          {new Date(item.schedule.departureTime).toLocaleString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}{' '}
                          · {item.schedule.busClass.name} · Kursi{' '}
                          <span className="font-mono-tabular font-semibold">
                            {item.details.map((d) => d.seatNumber).join(', ')}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono-tabular text-base font-extrabold text-[#101B35] dark:text-white">
                          {formatRupiah(item.booking.totalAmount)}
                        </span>

                        {isConfirmed && item.ticket && (
                          <button
                            type="button"
                            onClick={() => onOpenETicket(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#2457D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D47B5]"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            <span>Lihat E-Ticket</span>
                          </button>
                        )}

                        {isPending && (
                          <button
                            type="button"
                            onClick={() => onOpenPayment(item)}
                            className="rounded-lg bg-[#FF8A3D] px-4 py-2 text-xs font-bold text-[#101B35] hover:bg-[#f47a2a]"
                          >
                            Selesaikan Pembayaran
                          </button>
                        )}

                        {canReview && (
                          <button
                            type="button"
                            onClick={() => setReviewBookingId(item.booking.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                          >
                            <Star className="h-3.5 w-3.5 text-[#FF8A3D]" />
                            <span>Beri Ulasan</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {reviewBookingId === item.booking.id && (
                      <form
                        onSubmit={handleSubmitReview}
                        className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800"
                      >
                        <div className="flex flex-wrap items-center gap-4">
                          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Rating:
                            <select
                              value={reviewRating}
                              onChange={(e) => setReviewRating(Number(e.target.value))}
                              className="ml-2 rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                            >
                              {[5, 4, 3, 2, 1].map((r) => (
                                <option key={r} value={r}>
                                  {r} Bintang
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                        <textarea
                          required
                          minLength={5}
                          rows={2}
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Ceritakan pengalaman perjalanan Anda bersama DanuarTrans..."
                          className="mt-2 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <div className="mt-2 flex gap-2">
                          <button
                            type="submit"
                            className="rounded-lg bg-[#2457D6] px-4 py-1.5 text-xs font-semibold text-white"
                          >
                            Kirim Ulasan
                          </button>
                          <button
                            type="button"
                            onClick={() => setReviewBookingId(null)}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            Batal
                          </button>
                        </div>
                      </form>
                    )}
                  </article>
                );
              })
            )}
          </div>
        ) : tab === 'points' ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]">
            <h2 className="text-base font-bold text-[#101B35] dark:text-white">
              Riwayat Poin Reward (1 Poin = Rp 100)
            </h2>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {pointsHistory.map((lp) => (
                <div
                  key={lp.id}
                  className="flex items-center justify-between py-3 text-sm"
                >
                  <div>
                    <p className="font-medium text-[#101B35] dark:text-white">
                      {lp.description}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {new Date(lp.createdAt).toLocaleString('id-ID')}
                    </p>
                  </div>
                  <span
                    className={`font-mono-tabular font-bold ${
                      lp.points >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {lp.points >= 0 ? `+${lp.points}` : lp.points}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : tab === 'notifications' ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#101B35] dark:text-white">
                Notifikasi Akun
              </h2>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#2457D6] hover:underline"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Tandai Semua Dibaca</span>
                </button>
              )}
            </div>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.map((n) => (
                <div key={n.id} className="py-3.5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-[#101B35] dark:text-white">
                      {n.title}
                    </p>
                    <span className="text-[11px] text-slate-400">
                      {n.isRead ? 'Dibaca' : 'Baru'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {n.message}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSaveProfile}
            className="max-w-lg rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#101B35]"
          >
            <h2 className="text-base font-bold text-[#101B35] dark:text-white">
              Pengaturan Profil Pelanggan
            </h2>
            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  No. HP / WhatsApp
                </label>
                <input
                  type="tel"
                  required
                  value={profilePhone}
                  onChange={(e) => setProfilePhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm text-[#101B35] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#2457D6] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1D47B5]"
              >
                Simpan Perubahan
              </button>
              {profileSaved && (
                <p className="text-xs font-semibold text-emerald-600">
                  Profil berhasil diperbarui.
                </p>
              )}
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
