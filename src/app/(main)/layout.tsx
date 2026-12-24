'use client';

import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Home, FileText, History, User } from 'lucide-react';
import {
  AUTH_EXPIRED_EVENT,
  buildLoginRedirectUrl,
  clearParticipantSession,
  fetchParticipantProfile,
  getParticipantToken,
  isParticipantSessionExpired,
  PARTICIPANT_IDLE_TIMEOUT_MS,
  touchParticipantActivity,
  UnauthorizedError,
} from '@/lib/api';

const navItems = [
  { name: 'Beranda', href: '/', icon: Home },
  { name: 'Klaim Polis', href: '/klaim/status', icon: FileText },
  { name: 'Transaksi', href: '/transaksi', icon: History },
  { name: 'Profil', href: '/profil', icon: User },
];

const MAIN_TABS = ['/', '/klaim/status', '/transaksi', '/profil'];

function MainLayoutContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const showBottomNav = MAIN_TABS.includes(pathname);

  const searchStr = searchParams.toString();
  const currentFullPath = searchStr ? `${pathname}?${searchStr}` : pathname;

  const currentPathRef = useRef(currentFullPath);
  const routerRef = useRef(router);
  const verifiedTokenRef = useRef<string | null>(null);
  const verifyingTokenRef = useRef<string | null>(null);
  const redirectingRef = useRef(false);

  useEffect(() => {
    currentPathRef.current = currentFullPath;
  }, [currentFullPath]);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const [authStatus, setAuthStatus] = useState<
    'checking' | 'authenticated' | 'unauthenticated'
  >('checking');

  const redirectToLogin = useCallback(
    (reason?: 'idle' | 'session_expired') => {
      if (redirectingRef.current) return;
      redirectingRef.current = true;
      verifiedTokenRef.current = null;
      verifyingTokenRef.current = null;
      clearParticipantSession();
      setAuthStatus('unauthenticated');

      if (reason === 'idle') {
        routerRef.current.replace('/login?reason=idle');
      } else {
        routerRef.current.replace(
          buildLoginRedirectUrl(currentPathRef.current, reason)
        );
      }
    },
    []
  );

  // Dengarkan event 401/idle dari API helper atau fetch di halaman manapun
  useEffect(() => {
    const handleAuthExpired = (evt: Event) => {
      const detail = (
        evt as CustomEvent<{ reason?: 'idle' | 'session_expired' }>
      ).detail;
      redirectToLogin(detail?.reason || 'session_expired');
    };

    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    return () => {
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    };
  }, [redirectToLogin]);

  // Entry gate & verifikasi sesi SEKALI per token (tidak memicu fetch ulang
  // atau race condition saat berpindah antar menu Beranda / Klaim / Transaksi / Profil).
  useEffect(() => {
    // 1. Cek idle timeout sebelum mengambil token
    if (isParticipantSessionExpired(PARTICIPANT_IDLE_TIMEOUT_MS)) {
      redirectToLogin('idle');
      return;
    }

    const token = getParticipantToken();
    if (!token) {
      redirectToLogin();
      return;
    }

    redirectingRef.current = false;

    // 2. Jika token aktif ini sudah pernah diverifikasi ke backend,
    //    langsung izinkan navigasi antar menu tanpa re-fetch / flicker.
    if (verifiedTokenRef.current === token) {
      setAuthStatus('authenticated');
      return;
    }

    // 3. Hindari verifikasi paralel ganda untuk token yang sama
    if (verifyingTokenRef.current === token) {
      return;
    }

    verifyingTokenRef.current = token;
    setAuthStatus('checking');

    fetchParticipantProfile()
      .then(() => {
        // Abaikan jika token sudah berubah/dibersihkan saat request berjalan
        const latestToken = getParticipantToken();
        if (!latestToken || latestToken !== token) return;

        verifiedTokenRef.current = token;
        verifyingTokenRef.current = null;
        setAuthStatus('authenticated');
      })
      .catch((err) => {
        const latestToken = getParticipantToken();
        if (latestToken && latestToken !== token) {
          // User sudah login ulang dengan token baru; abaikan error request lama
          return;
        }
        verifyingTokenRef.current = null;
        if (err instanceof UnauthorizedError || !latestToken) {
          redirectToLogin('session_expired');
          return;
        }
        // Error jaringan sementara namun token masih valid di storage
        verifiedTokenRef.current = token;
        setAuthStatus('authenticated');
      });
  }, [pathname, redirectToLogin]);

  // Idle timeout 30 menit — hanya diperbarui dari aktivitas nyata pengguna (throttled)
  useEffect(() => {
    const checkIdleNow = () => {
      const hasRawToken =
        typeof window !== 'undefined' &&
        Boolean(localStorage.getItem('sp_participant_token'));
      if (!hasRawToken) return false;
      if (isParticipantSessionExpired(PARTICIPANT_IDLE_TIMEOUT_MS)) {
        redirectToLogin('idle');
        return true;
      }
      return false;
    };

    const handleUserActivity = () => {
      if (checkIdleNow()) return;
      touchParticipantActivity(false);
    };

    const events: Array<keyof WindowEventMap> = [
      'mousemove',
      'mousedown',
      'pointerdown',
      'click',
      'keydown',
      'scroll',
      'touchstart',
    ];

    events.forEach((evt) => {
      window.addEventListener(evt, handleUserActivity, { passive: true });
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkIdleNow();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(() => {
      checkIdleNow();
    }, 15000);

    return () => {
      events.forEach((evt) => {
        window.removeEventListener(evt, handleUserActivity);
      });
      document.removeEventListener('visibilitychange', handleVisibility);
      window.clearInterval(intervalId);
    };
  }, [redirectToLogin]);

  if (authStatus !== 'authenticated') {
    return (
      <div className="min-h-screen bg-[#F7F7F7] flex flex-col items-center justify-center gap-3 px-4 text-center">
        <div className="w-8 h-8 rounded-full border-3 border-[#FCEBF3] border-t-[#A80E5D] animate-spin" />
        <p className="text-[13px] text-gray-500">
          {authStatus === 'unauthenticated'
            ? 'Mengarahkan ke halaman login...'
            : 'Memverifikasi sesi login...'}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col bg-white ${
        showBottomNav ? 'pb-20 md:pb-12' : 'pb-0'
      }`}
    >
      {/* Top Navbar (Muncul hanya di Tablet & Desktop) */}
      <header className="hidden md:block bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/images/logo.svg"
              alt="Proteksi Online"
              className="w-8 h-8 object-contain"
            />
            <span className="font-bold text-lg text-[#9B156A]">
              SignalProtect.id
            </span>
          </Link>

          <nav className="flex items-center gap-8">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`text-sm font-semibold transition-colors ${
                    isActive
                      ? 'text-[#E91E63]'
                      : 'text-gray-500 hover:text-gray-900'
                  }`}
                >
                  {item.name}
                </Link>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Konten Utama */}
      <main className="flex-1 w-full">{children}</main>

      {/* Bottom Navigation (Hanya muncul di 4 halaman utama saat layar HP) */}
      {showBottomNav && (
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 shadow-[0_-2px_10px_rgba(0,0,0,0.03)] z-40">
          <div className="grid grid-cols-4 h-[66px]">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                    isActive
                      ? 'text-[#E91E63]'
                      : 'text-[#A0A0A0] hover:text-gray-600'
                  }`}
                >
                  <Icon
                    size={22}
                    className={isActive ? 'fill-[#FCE4EC]' : ''}
                    strokeWidth={isActive ? 2.2 : 1.8}
                  />
                  <span className="text-[11px] font-medium">{item.name}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F7F7] flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-3 border-[#FCEBF3] border-t-[#A80E5D] animate-spin" />
        </div>
      }
    >
      <MainLayoutContent>{children}</MainLayoutContent>
    </Suspense>
  );
}
