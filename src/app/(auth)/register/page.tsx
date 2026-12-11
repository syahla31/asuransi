'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { registerParticipant } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak cocok');
      return;
    }

    setIsSubmitting(true);
    try {
      await registerParticipant({
        full_name: fullName.trim(),
        phone_number: phoneNumber.trim(),
        password,
      });

      if (typeof window !== 'undefined') {
        sessionStorage.setItem('pending_register_phone', phoneNumber.trim());
      }
      router.push('/verify-otp');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mendaftarkan akun'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#9B156A] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[390px] flex flex-col items-center">
        {/* Card Form Ungu Muda Mengambang */}
        <div className="w-full bg-[#C97BA7] rounded-2xl px-5 pt-12 pb-7 relative shadow-lg mt-8">
          <div className="absolute -top-11 left-1/2 -translate-x-1/2 w-20 h-20 flex items-center justify-center">
            <img
              src="/images/logo.svg"
              alt="Logo SignalProtect"
              className="w-full h-full object-contain"
            />
          </div>

          <h1 className="text-[19px] font-semibold text-white text-center mb-5">
            Daftar Akun Baru
          </h1>

          {errorMsg && (
            <div className="mb-4 rounded-xl bg-red-500/20 border border-red-200/60 px-3.5 py-2.5 text-xs text-white text-center">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* Input 1: Nama Lengkap */}
            <div className="bg-white rounded-xl px-4 py-3.5 shadow-xs">
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama Lengkap Sesuai KTP"
                required
                className="w-full text-gray-900 placeholder:text-gray-400 text-sm focus:outline-none"
              />
            </div>

            {/* Input 2: Nomor Telepon */}
            <div className="bg-white rounded-xl px-4 py-3.5 shadow-xs">
              <input
                type="tel"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                placeholder="Nomor Telepon"
                required
                className="w-full text-gray-900 placeholder:text-gray-400 text-sm focus:outline-none"
              />
            </div>

            {/* Input 3: Buat Kata Sandi */}
            <div>
              <div className="bg-white rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs">
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Buat Kata Sandi"
                  required
                  minLength={6}
                  className="w-full text-gray-900 placeholder:text-gray-400 text-sm focus:outline-none pr-2"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="text-gray-800 hover:text-black focus:outline-none cursor-pointer"
                >
                  {showPass ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
              <p className="text-[11px] text-white/95 mt-1.5">
                *Kata Sandi minimal 6 karakter
              </p>
            </div>

            {/* Input 4: Konfirmasi Kata Sandi */}
            <div className="bg-white rounded-xl px-4 py-3.5 flex items-center justify-between shadow-xs">
              <input
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Konfirmasi Kata Sandi"
                required
                minLength={6}
                className="w-full text-gray-900 placeholder:text-gray-400 text-sm focus:outline-none pr-2"
              />
              <button
                type="button"
                onClick={() => setShowConfirm(!showConfirm)}
                className="text-gray-800 hover:text-black focus:outline-none cursor-pointer"
              >
                {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>

            {/* Checkbox Kebijakan Pengguna */}
            <label className="flex items-start gap-3 pt-1.5 pb-1 cursor-pointer select-none">
              <div className="relative flex items-center justify-center mt-0.5">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  required
                  className="peer appearance-none w-5 h-5 border-[1.5px] border-white rounded bg-transparent checked:bg-[#F5A623] checked:border-[#F5A623] transition cursor-pointer"
                />
                <svg
                  className="w-3.5 h-3.5 text-white absolute pointer-events-none opacity-0 peer-checked:opacity-100"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
              <span className="text-xs text-white leading-relaxed">
                Saya setuju dengan{' '}
                <span className="text-[#9B156A] font-bold">
                  Kebijakan Pengguna
                </span>{' '}
                yang berlaku.
              </span>
            </label>

            {/* Tombol Daftar */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-[#F5A623] hover:bg-[#e59819] disabled:opacity-60 text-white font-semibold text-sm py-3.5 rounded-xl shadow-sm transition active:scale-[0.99] cursor-pointer"
            >
              {isSubmitting ? 'Mendaftarkan...' : 'Daftar'}
            </button>
          </form>
        </div>

        {/* Teks Masuk Disini di LUAR card ungu muda */}
        <p className="text-center text-xs text-white mt-6">
          Sudah punya akun ?{' '}
          <Link href="/login" className="text-[#F5A623] font-semibold hover:underline">
            Masuk Disini
          </Link>
        </p>
      </div>
    </div>
  );
}