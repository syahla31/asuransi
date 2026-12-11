'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, FileText } from 'lucide-react';
import {
  resendParticipantOtp,
  saveParticipantSession,
  verifyParticipantOtp,
} from '@/lib/api';

export default function VerifyOtpPage() {
  const router = useRouter();
  const [phoneNumber, setPhoneNumber] = useState('081312365478');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [timer, setTimer] = useState(58);
  const [errorMsg, setErrorMsg] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const savedPhone = sessionStorage.getItem('pending_register_phone');
      if (savedPhone) {
        setPhoneNumber(savedPhone);
      }
    }
  }, []);

  // Cek apakah semua 6 kotak OTP sudah terisi
  const isOtpComplete = otp.every((digit) => digit !== '');

  // Hitung mundur 00:58
  useEffect(() => {
    if (timer <= 0) return;
    const interval = setInterval(() => {
      setTimer((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timer]);

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value.slice(-1);
    setOtp(newOtp);

    // Pindah otomatis ke kotak berikutnya
    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  // Support paste 6 digit sekaligus
  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const newOtp = [...otp];
    pasted.split('').forEach((char, idx) => {
      newOtp[idx] = char;
    });
    setOtp(newOtp);
    const nextIndex = Math.min(pasted.length, 5);
    inputRefs.current[nextIndex]?.focus();
  };

  const handleResend = async () => {
    setErrorMsg('');
    try {
      await resendParticipantOtp({ phone_number: phoneNumber });
      setTimer(58);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim ulang OTP'
      );
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOtpComplete || isVerifying) return;

    setErrorMsg('');
    setIsVerifying(true);
    try {
      const authRes = await verifyParticipantOtp({
        phone_number: phoneNumber,
        otp_code: otp.join(''),
      });
      saveParticipantSession(authRes);
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('pending_register_phone');
      }
      setShowSuccessModal(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Kode OTP tidak valid'
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const formatTime = (sec: number) => {
    const mins = Math.floor(sec / 60).toString().padStart(2, '0');
    const secs = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-between px-4 py-12"
      style={{
        background: 'linear-gradient(180deg, #830958 0%, #9E0E5B 55%, #B01260 100%)',
      }}
    >
      {/* Wrapper responsif */}
      <form
        onSubmit={handleVerify}
        className="w-full max-w-[380px] flex-1 flex flex-col justify-between items-center text-white"
      >
        {/* Bagian Atas & Tengah */}
        <div className="w-full flex flex-col items-center text-center pt-10 md:pt-16">
          <h1 className="text-[19px] font-bold tracking-tight mb-4">
            Masukkan Kode OTP
          </h1>

          <p className="text-[12.5px] text-white/95">
            Kode OTP telah kami kirim ke nomor
          </p>
          <p className="text-[13px] font-medium text-white mt-1.5 mb-9">
            {phoneNumber}
          </p>

          {errorMsg && (
            <div className="w-full mb-5 rounded-[10px] bg-red-500/20 border border-red-200/60 px-3.5 py-2.5 text-[12px] text-white">
              {errorMsg}
            </div>
          )}

          {/* 6 Kotak Input OTP Ungu Muda */}
          <div
            onPaste={handlePaste}
            className="w-full grid grid-cols-6 gap-2.5 mb-12"
          >
            {otp.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                className="w-full h-[60px] bg-[#C47BA3]/95 focus:bg-[#ce8ab0] border-2 border-transparent focus:border-white/70 rounded-[10px] text-center text-xl font-bold text-white focus:outline-none transition shadow-xs"
              />
            ))}
          </div>

          {/* Info Belum Menerima OTP */}
          <p className="text-[12px] text-white/95 mb-4">
            Belum menerima OTP ?
          </p>

          {timer > 0 ? (
            /* State 1: Saat Timer Masih Jalan */
            <div className="flex flex-col items-center">
              <p className="text-[12px] text-white/95 mb-2">
                Kirim ulang dalam
              </p>
              <span className="text-[14px] font-semibold text-[#F5A623]">
                {formatTime(timer)}
              </span>
            </div>
          ) : (
            /* State 2: Saat Timer Habis (00:00) -> Muncul Kirim Ulang atau Ganti Nomor Telepon */
            <div className="flex flex-col items-center space-y-2.5 mt-1">
              <button
                type="button"
                onClick={handleResend}
                className="text-[13.5px] font-semibold text-[#F5A623] hover:underline cursor-pointer"
              >
                Kirim Ulang
              </button>

              <span className="text-[12px] text-white/95">atau</span>

              <Link
                href="/change-phone"
                className="text-[13.5px] font-semibold text-[#F5A623] hover:underline"
              >
                Ganti Nomor Telepon
              </Link>
            </div>
          )}
        </div>

        {/* Tombol Verifikasi di Bagian Bawah */}
        <div className="w-full pt-8">
          <button
            type="submit"
            disabled={!isOtpComplete || isVerifying}
            className={`w-full h-[50px] rounded-[10px] font-semibold text-[14px] text-white transition ${
              isOtpComplete && !isVerifying
                ? 'bg-[#F5A623] hover:bg-[#e59819] shadow-md active:scale-[0.99] cursor-pointer'
                : 'bg-[#DCDCDC] cursor-not-allowed'
            }`}
          >
            {isVerifying ? 'Memverifikasi...' : 'Verifikasi'}
          </button>
        </div>
      </form>

      {/* Modal / Pop-up Pendaftaran Akun Berhasil */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end md:items-center justify-center">
          <div className="w-full md:max-w-[390px] bg-white rounded-t-[28px] md:rounded-3xl px-6 pt-10 pb-8 flex flex-col items-center text-center shadow-xl">
            <div className="relative mb-5">
              <div className="w-20 h-20 bg-pink-50 rounded-2xl flex items-center justify-center">
                <FileText className="w-10 h-10 text-[#9B156A]" />
              </div>
              <CheckCircle2 className="w-8 h-8 text-green-600 bg-white rounded-full absolute -top-2 -right-2" />
            </div>

            <h2 className="text-[19px] font-bold text-gray-900 mb-8">
              Pendaftaran Akun Berhasil
            </h2>

            <div className="w-full space-y-3">
              <button
                onClick={() => router.push('/profil')}
                className="w-full bg-[#F5A623] hover:bg-[#e0961b] text-white font-semibold text-sm h-[50px] rounded-[10px] shadow-xs transition cursor-pointer"
              >
                Lengkapi Data Diri
              </button>
              <button
                onClick={() => router.push('/')}
                className="w-full bg-[#FFF3E0] hover:bg-[#ffe8c2] text-[#F5A623] font-semibold text-sm h-[50px] rounded-[10px] transition cursor-pointer"
              >
                Nanti Saja
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}