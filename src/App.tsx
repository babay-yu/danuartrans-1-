import { Moon, Sun } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { CheckoutView } from './components/CheckoutView';
import { CustomerDashboard } from './components/CustomerDashboard';
import { ETicketView } from './components/ETicketView';
import { HomeView, type SearchQuery } from './components/HomeView';
import { Navbar, type AppRoute } from './components/Navbar';
import { PaymentView } from './components/PaymentView';
import { PetugasDashboard } from './components/PetugasDashboard';
import { SearchResultsView } from './components/SearchResultsView';
import { SeatSelectionView } from './components/SeatSelectionView';
import { api, setAuthToken, type MetaResponse, type SeatWithHold } from './lib/api';
import type {
  BookingSummaryEnriched,
  ScheduleEnriched,
  User,
} from './shared/types';

function getTodayLocalDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function App() {
  const [activeRoute, setActiveRoute] = useState<AppRoute>('home');
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [userPoints, setUserPoints] = useState<number>(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [searchQuery, setSearchQuery] = useState<SearchQuery>({
    originCity: 'Jakarta',
    destinationCity: 'Yogyakarta',
    date: getTodayLocalDate(),
    passengers: 2,
  });

  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleEnriched | null>(
    null
  );
  const [selectedSeats, setSelectedSeats] = useState<SeatWithHold[]>([]);
  const [reservedUntil, setReservedUntil] = useState<string | null>(null);
  const [prefilledVoucher, setPrefilledVoucher] = useState<string>('');
  const [activeBooking, setActiveBooking] = useState<BookingSummaryEnriched | null>(
    null
  );

  const refreshMeta = useCallback(() => {
    api
      .getMeta()
      .then((res) => setMeta(res))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshMeta();
  }, [refreshMeta]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const refreshUserInfo = useCallback(async () => {
    try {
      const me = await api.getMe();
      setUser(me.user);
      setUserPoints(me.pointsBalance);
    } catch {
      // ignore if signed out
    }
  }, []);

  const handleAuthSuccess = async (loggedInUser: User) => {
    setUser(loggedInUser);
    await refreshUserInfo();
    if (activeRoute !== 'checkout' && activeRoute !== 'seats') {
      if (loggedInUser.role === 'admin') {
        setActiveRoute('admin');
      } else if (loggedInUser.role === 'petugas') {
        setActiveRoute('petugas');
      } else if (activeRoute === 'home') {
        // stay on home or let user browse naturally
      }
    }
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    setUserPoints(0);
    setActiveRoute('home');
  };

  const handleSearch = (query: SearchQuery) => {
    setSearchQuery(query);
    setActiveRoute('search');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSchedule = (sched: ScheduleEnriched) => {
    setSelectedSchedule(sched);
    setSelectedSeats([]);
    setReservedUntil(null);
    setActiveRoute('seats');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProceedCheckout = (
    sched: ScheduleEnriched,
    seats: SeatWithHold[],
    until: string | null
  ) => {
    setSelectedSchedule(sched);
    setSelectedSeats(seats);
    setReservedUntil(until);
    setActiveRoute('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBookingCreated = (summary: BookingSummaryEnriched) => {
    setActiveBooking(summary);
    setActiveRoute('payment');
    refreshUserInfo();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePaymentUpdated = (updated: BookingSummaryEnriched) => {
    setActiveBooking(updated);
    refreshUserInfo();
  };

  const handleOpenETicket = (summary: BookingSummaryEnriched) => {
    setActiveBooking(summary);
    setActiveRoute('eticket');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPayment = (summary: BookingSummaryEnriched) => {
    setActiveBooking(summary);
    setActiveRoute('payment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FB] text-[#101B35] transition-colors dark:bg-[#0B1221] dark:text-slate-100">
      <Navbar
        activeRoute={activeRoute}
        user={user}
        onNavigate={(r) => {
          setActiveRoute(r);
          if (r === 'home') refreshMeta();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
        onLogout={handleLogout}
      />

      <div className="flex-1">
        {activeRoute === 'home' && (
          <HomeView
            meta={meta}
            initialSearch={searchQuery}
            onSearch={handleSearch}
            onApplyVoucherFromHome={(code) => setPrefilledVoucher(code)}
          />
        )}

        {activeRoute === 'search' && (
          <SearchResultsView
            meta={meta}
            query={searchQuery}
            onUpdateQuery={setSearchQuery}
            onSelectSchedule={handleSelectSchedule}
          />
        )}

        {activeRoute === 'seats' && selectedSchedule && (
          <SeatSelectionView
            schedule={selectedSchedule}
            targetPassengers={searchQuery.passengers}
            onBack={() => setActiveRoute('search')}
            onProceedCheckout={handleProceedCheckout}
          />
        )}

        {activeRoute === 'checkout' && selectedSchedule && (
          <CheckoutView
            meta={meta}
            user={user}
            userPoints={userPoints}
            schedule={selectedSchedule}
            selectedSeats={selectedSeats}
            reservedUntil={reservedUntil}
            prefilledVoucherCode={prefilledVoucher}
            onBackToSeats={() => setActiveRoute('seats')}
            onRequireAuth={() => setAuthModalOpen(true)}
            onBookingCreated={handleBookingCreated}
          />
        )}

        {activeRoute === 'payment' && activeBooking && (
          <PaymentView
            summary={activeBooking}
            onUpdated={handlePaymentUpdated}
            onOpenETicket={handleOpenETicket}
            onBackHome={() => {
              setActiveRoute('home');
              refreshMeta();
            }}
          />
        )}

        {activeRoute === 'eticket' && activeBooking && (
          <ETicketView
            summary={activeBooking}
            onBack={() =>
              user ? setActiveRoute('customer') : setActiveRoute('home')
            }
          />
        )}

        {activeRoute === 'customer' && user && (
          <CustomerDashboard
            user={user}
            onUserUpdated={setUser}
            onOpenETicket={handleOpenETicket}
            onOpenPayment={handleOpenPayment}
            onLogout={handleLogout}
          />
        )}

        {activeRoute === 'petugas' &&
          user &&
          (user.role === 'petugas' || user.role === 'admin') && (
            <PetugasDashboard user={user} onLogout={handleLogout} />
          )}

        {activeRoute === 'admin' && user && user.role === 'admin' && (
          <AdminDashboard user={user} onLogout={handleLogout} />
        )}
      </div>

      {/* Quiet Footer with Theme Switch */}
      <footer className="no-print mt-12 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0F172A]">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 py-8 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <p className="text-base font-extrabold text-[#101B35] dark:text-white">
              Danuar<span className="text-[#2457D6] dark:text-[#60A5FA]">Trans</span>
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Operator Bus Eksekutif Resmi · Kantor Pusat Terminal Terpadu Pulo Gebang, Jakarta
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => setActiveRoute('search')}
              className="hover:text-[#2457D6] hover:underline"
            >
              Jadwal Armada
            </button>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="hover:text-[#2457D6] hover:underline"
            >
              Portal Akun & Demo
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:border-[#2457D6] dark:border-slate-700 dark:text-slate-200"
            >
              {darkMode ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-[#FF8A3D]" />
                  <span>Mode Terang</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-[#2457D6]" />
                  <span>Mode Gelap</span>
                </>
              )}
            </button>
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleAuthSuccess}
      />
    </div>
  );
}
