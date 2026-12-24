'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  User,
  Smartphone,
  Lock,
  FileText,
  ShieldCheck,
  ChevronRight,
  LogOut,
} from 'lucide-react';
import {
  buildLoginRedirectUrl,
  clearParticipantSession,
  fetchParticipantProfile,
  getParticipantToken,
  getSavedParticipantUser,
  UnauthorizedError,
} from '@/lib/api';

function getInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function ProfilPage() {
  const router = useRouter();
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [userName, setUserName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const token = getParticipantToken();
    if (!token) {
      clearParticipantSession();
      router.replace(buildLoginRedirectUrl('/profil'));
      return;
    }

    const cached = getSavedParticipantUser();
    if (cached) {
      const cachedName = cached.full_name || (cached as { name?: string }).name;
      if (cachedName) setUserName(cachedName);
      if (cached.phone_number) setUserPhone(cached.phone_number);
    }

    fetchParticipantProfile()
      .then((prof) => {
        if (!active) return;
        setUserName(prof.full_name || '');
        setUserPhone(prof.phone_number || '');
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof UnauthorizedError || !getParticipantToken()) {
          clearParticipantSession();
          router.replace(buildLoginRedirectUrl('/profil', 'session_expired'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  const handleConfirmLogout = () => {
    clearParticipantSession();
    setShowLogoutModal(false);
    router.push('/login');
  };

  const umumMenus = [
    {
      label: 'Informasi Profil',
      href: '/profil/info',
      icon: User,
    },
    {
      label: 'Ubah Nomor Telepon',
      href: '/profil/ubah-nomor',
      icon: Smartphone,
    },
    {
      label: 'Ubah Kata Sandi',
      href: '/profil/ubah-sandi',
      icon: Lock,
    },
  ];

  const lainnyaMenus = [
    {
      label: 'Syarat dan Ketentuan',
      href: '/profil/syarat-ketentuan',
      icon: FileText,
    },
    {
      label: 'Kebijakan Privasi',
      href: '/profil/kebijakan-pengguna',
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F7F7F7] pb-24">
      {/* Header Ungu-Magenta */}
      <section
        className="w-full pt-8 pb-16 md:pt-10 md:pb-20 px-4 md:px-6 text-white"
        style={{
          background:
            'linear-gradient(180deg, #830958 0%, #A80E5D 75%, #B81260 100%)',
        }}
      >
        <div className="max-w-3xl mx-auto">
          <h1 className="text-[19px] md:text-2xl font-bold tracking-tight">
            Profil Saya
          </h1>
        </div>
      </section>

      {/* Container Utama */}
      <div className="max-w-3xl mx-auto px-4 md:px-6 -mt-10 space-y-5">
        {/* Card Identitas User */}
        <div className="bg-white rounded-2xl p-4 md:p-5 shadow-xs border border-gray-100 flex items-center gap-4">
          {loading && !userName ? (
            <>
              <div className="w-12 h-12 rounded-full bg-gray-100 animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-36 rounded bg-gray-100 animate-pulse" />
                <div className="h-3 w-28 rounded bg-gray-100 animate-pulse" />
              </div>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-full bg-[#830958] text-white font-bold text-base flex items-center justify-center shrink-0">
                {getInitials(userName) || <User size={20} />}
              </div>
              <div>
                <h2 className="text-[14.5px] md:text-base font-bold text-gray-900">
                  {userName}
                </h2>
                <p className="text-[12.5px] text-gray-500 mt-0.5">{userPhone}</p>
              </div>
            </>
          )}
        </div>

        {/* Bagian Umum */}
        <div>
          <h3 className="text-[12.5px] font-semibold text-gray-800 mb-2.5 px-1">
            Umum
          </h3>
          <div className="space-y-2.5">
            {umumMenus.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="bg-white hover:bg-gray-50 rounded-xl px-4 py-3.5 shadow-2xs border border-gray-100 flex items-center justify-between transition"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-8 h-8 rounded-lg bg-[#FFF3DF] text-[#F5A623] flex items-center justify-center">
                      <Icon size={17} strokeWidth={2.2} />
                    </div>
                    <span className="text-[13px] font-medium text-gray-800">
                      {item.label}
                    </span>
                  </div>
                  <ChevronRight size={18} className="text-gray-400" />
                </Link>
              );
            })}
          </div>
        </div>

        {/* Bagian Lainnya */}
        <div>
          <h3 className="text-[12.5px] font-semibold text-gray-800 mb-2.5 px-1">
            Lainnya
          </h3>
          <div className="space-y-2.5">
            {lainnyaMenus.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="bg-white hover:bg-gray-50 rounded-xl px-4 py-3.5 shadow-2xs border border-gray-100 flex items-center justify-between transition"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-8 h-8 rounded-lg bg-[#FFF3DF] text-[#F5A623] flex items-center justify-center">
                      <Icon size={17} strokeWidth={2.2} />
                    </div>
                    <span className="text-[13px] font-medium text-gray-800">
                      {item.label}
                    </span>
                  </div>
                  <ChevronRight size={18} className="text-gray-400" />
                </Link>
              );
            })}
          </div>
        </div>

        {/* Tombol Keluar */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowLogoutModal(true)}
            className="w-full bg-[#FDE8E8] hover:bg-[#fbd5d5] text-[#E02424] font-semibold text-[13.5px] h-[48px] rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <LogOut size={18} />
            <span>Keluar</span>
          </button>
        </div>
      </div>

      {/* Modal Konfirmasi Keluar dengan Aset notif-logout.svg */}
      {showLogoutModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[330px] bg-white rounded-2xl p-6 flex flex-col items-center text-center shadow-xl">
            <img
              src="/images/notif-logout.svg"
              alt="Konfirmasi Keluar"
              className="w-[76px] h-[76px] object-contain mb-4"
            />

            <p className="text-[14.5px] font-semibold text-gray-900 mb-6">
              Anda yakin ingin keluar ?
            </p>

            <div className="w-full grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowLogoutModal(false)}
                className="w-full h-[42px] bg-[#FFF3DF] hover:bg-[#ffe8c2] text-[#F5A623] font-semibold text-[13px] rounded-lg transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="w-full h-[42px] bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13px] rounded-lg transition cursor-pointer"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}