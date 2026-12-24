'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import {
  loginParticipant,
  sanitizeRedirectPath,
  saveParticipantSession,
} from '@/lib/api';

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTarget = sanitizeRedirectPath(searchParams.get('redirect'));
  const reason = searchParams.get('reason');

  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const infoMsg =
    reason === 'idle'
      ? 'Sesi Anda telah berakhir karena tidak ada aktivitas selama 30 menit. Silakan masuk kembali.'
      : reason === 'session_expired'
        ? 'Sesi login Anda tidak valid atau telah berakhir. Silakan masuk kembali.'
        : '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setIsSubmitting(true);

    try {
      const res = await loginParticipant({
        phone_number: phoneNumber.trim(),
        password,
      });
      saveParticipantSession(res);
      router.replace(redirectTarget);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Nomor telepon atau kata sandi salah'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center px-4 py-10"
      style={{
        background:
          'linear-gradient(180deg, #830958 0%, #9E0E5B 55%, #B01260 100%)',
      }}
    >
      <div className="w-full max-w-[380px] flex flex-col items-center">
        <div className="text-center text-white mb-16 px-2">
          <h1 className="text-[20px] font-bold tracking-tight mb-2">
            Proteksi Online
          </h1>
          <p className="text-[12.5px] text-white/95 leading-[1.45] font-normal">
            Lagi cari asuransi yang aman dan terjangkau?
            <br />
            cari dan bandingkan di sini!
          </p>
        </div>

        <div className="w-full bg-[#C47BA3]/95 rounded-[20px] px-5 pt-14 pb-9 relative shadow-lg">
          <div className="absolute -top-14 left-1/2 -translate-x-1/2 w-[92px] h-[92px] flex items-center justify-center">
            <img
              src="/images/logo.svg"
              alt="Logo Proteksi Online"
              className="w-full h-full object-contain drop-shadow-sm"
            />
          </div>

          <div className="text-center text-white mb-6">
            <h2 className="text-[18px] font-semibold">Selamat Datang</h2>
            <p className="text-[12px] text-white/95 mt-1">
              Masuk dan jelajahi produk asuransi SignalProtect.id
            </p>
          </div>

          {infoMsg && !errorMsg && (
            <div className="mb-4 rounded-[10px] bg-amber-400/20 border border-amber-200/70 px-3.5 py-2.5 text-[12px] text-white text-center">
              {infoMsg}
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 rounded-[10px] bg-red-500/20 border border-red-200/60 px-3.5 py-2.5 text-[12px] text-white text-center">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="bg-white rounded-[10px] px-4 h-[52px] flex items-center shadow-xs">
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Nomor Telepon"
                required
                className="w-full text-gray-900 placeholder:text-gray-400 text-[13.5px] focus:outline-none"
              />
            </div>

            <div className="bg-white rounded-[10px] px-4 h-[52px] flex items-center justify-between shadow-xs">
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kata Sandi"
                required
                className="w-full text-gray-900 placeholder:text-gray-400 text-[13.5px] focus:outline-none pr-2"
              />
              <button
                type="button"
                onClick={() => setShowPass(!showPass)}
                className="text-gray-800 hover:text-black focus:outline-none cursor-pointer"
              >
                {showPass ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>

            <div className="flex justify-end pt-0.5 pb-2">
              <Link
                href="/forgot-password"
                className="text-[12px] text-white hover:underline font-normal transition"
              >
                Lupa Kata Sandi?
              </Link>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-[#F5A623] hover:bg-[#e59819] disabled:opacity-60 text-white font-semibold text-[14px] h-[50px] rounded-[10px] shadow-sm transition active:scale-[0.99] cursor-pointer"
            >
              {isSubmitting ? 'Memproses...' : 'Masuk'}
            </button>
          </form>
        </div>

        <p className="text-[12.5px] text-white my-5">atau</p>

        <button
          type="button"
          onClick={() => router.push('/')}
          className="w-full bg-[#C47BA3]/95 hover:bg-[#be6d9b] text-white font-normal text-[13.5px] h-[52px] px-6 rounded-full flex items-center justify-center gap-3 shadow-sm transition active:scale-[0.99] cursor-pointer"
        >
          <img
            src="/images/signal.svg"
            alt="Logo Signal"
            className="w-10 h-7 object-contain"
          />
          <span>Masuk dengan Akun Signal</span>
        </button>

        <p className="text-center text-[12.5px] text-white mt-7 flex items-center justify-center gap-1.5">
          <span>Belum punya akun ?</span>
          <Link
            href="/register"
            className="text-[#F5A623] font-semibold hover:underline"
          >
            Daftar Disini
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div
          className="min-h-screen w-full flex items-center justify-center"
          style={{
            background:
              'linear-gradient(180deg, #830958 0%, #9E0E5B 55%, #B01260 100%)',
          }}
        >
          <div className="w-8 h-8 rounded-full border-3 border-white/30 border-t-white animate-spin" />
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}