import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { User } from '../shared/types';

export type AppRoute =
  | 'home'
  | 'search'
  | 'seats'
  | 'checkout'
  | 'payment'
  | 'eticket'
  | 'customer'
  | 'admin'
  | 'petugas';

interface NavbarProps {
  activeRoute: AppRoute;
  user: User | null;
  onNavigate: (route: AppRoute) => void;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export function Navbar({
  activeRoute,
  user,
  onNavigate,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; route: AppRoute }[] = [
    { label: 'Beranda', route: 'home' },
    { label: 'Cari Jadwal', route: 'search' },
    { label: 'Tiket Saya', route: 'customer' },
  ];

  if (user?.role === 'admin') {
    navItems.push({ label: 'Dashboard Admin', route: 'admin' });
  } else if (user?.role === 'petugas') {
    navItems.push({ label: 'Check-In Petugas', route: 'petugas' });
  } else {
    navItems.push({ label: 'Portal Petugas', route: 'petugas' });
    navItems.push({ label: 'Portal Admin', route: 'admin' });
  }

  const handleNav = (route: AppRoute) => {
    setMobileOpen(false);
    if (route === 'customer' && !user) {
      onOpenAuth();
      return;
    }
    if (route === 'admin' && user?.role !== 'admin') {
      onOpenAuth();
      return;
    }
    if (route === 'petugas' && user?.role !== 'petugas' && user?.role !== 'admin') {
      onOpenAuth();
      return;
    }
    onNavigate(route);
  };

  return (
    <header className="no-print sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0F172A]/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="whitespace-nowrap shrink-0 text-left text-xl font-extrabold tracking-tight text-[#101B35] dark:text-white focus-visible:outline-2 focus-visible:outline-[#2457D6]"
        >
          Danuar<span className="text-[#2457D6] dark:text-[#60A5FA]">Trans</span>
        </button>

        {/* Zone 2: Concise single-line text navigation links */}
        <nav
          aria-label="Navigasi utama"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300"
        >
          {navItems.slice(0, 5).map((item) => {
            const isActive = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
                  isActive
                    ? 'border-[#2457D6] font-semibold text-[#101B35] dark:border-[#60A5FA] dark:text-white'
                    : 'border-transparent hover:text-[#101B35] dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <button
              type="button"
              onClick={() =>
                handleNav(
                  user.role === 'admin'
                    ? 'admin'
                    : user.role === 'petugas'
                    ? 'petugas'
                    : 'customer'
                )
              }
              className="hidden sm:inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#101B35] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1C2D57] dark:bg-[#2457D6] dark:hover:bg-[#1E46B3]"
            >
              <span>{user.name.split(' ')[0]}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="hidden sm:inline-flex whitespace-nowrap shrink-0 rounded-lg bg-[#2457D6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1D47B5]"
            >
              Masuk / Daftar
            </button>
          )}

          <button
            type="button"
            aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-700 md:hidden dark:border-slate-700 dark:text-slate-200"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex flex-col gap-2">
            {navItems.map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => handleNav(item.route)}
                className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                  activeRoute === item.route
                    ? 'bg-[#2457D6]/10 font-semibold text-[#2457D6] dark:text-[#60A5FA]'
                    : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="mt-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              {user ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-[#101B35] dark:text-white">
                    {user.name} ({user.role})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onLogout();
                    }}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 dark:border-red-900 dark:text-red-400"
                  >
                    Keluar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenAuth();
                  }}
                  className="w-full rounded-lg bg-[#2457D6] px-4 py-2.5 text-sm font-semibold text-white"
                >
                  Masuk / Daftar Akun
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
