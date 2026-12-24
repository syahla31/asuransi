'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

export default function ChangePhonePage() {
  const router = useRouter();
  const [step, setStep] = useState<'input' | 'otp'>('input');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [timer, setTimer] = useState(58);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (step !== 'otp' || timer <= 0) return;
    const interval = setInterval(() => setTimer((prev) => prev - 1), 1000);
    return () => clearInterval(interval);
  }, [step, timer]);

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone.trim()) return;
    setTimer(58);
    setOtp(['', '', '', '', '', '']);
    setStep('otp');
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const updated = [...otp];
    updated[index] = value.slice(-1);
    setOtp(updated);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const isOtpComplete = otp.every((digit) => digit !== '');

  const handleVerify = () => {
    if (!isOtpComplete) return;
    setShowSuccessModal(true);
    setTimeout(() => {
      setShowSuccessModal(false);
      router.push('/profil');
    }, 1600);
  };

  const formatTime = (sec: number) => {
    const mins = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const secs = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  return (
    <div
      className="min-h-dvh w-full flex flex-col px-4 py-6 text-white relative"
      style={{
        background:
          'linear-gradient(180deg, #830958 0%, #9E0E5B 55%, #B01260 100%)',
      }}
    >
      <div className="w-full max-w-md mx-auto">
        <button
          type="button"
          onClick={() => {
            if (step === 'otp') setStep('input');
            else router.back();
          }}
          aria-label="Kembali"
          className="w-10 h-10 rounded-full bg-white/25 hover:bg-white/35 flex items-center justify-center transition cursor-pointer"
        >
          <ArrowLeft size={19} className="text-white" />
        </button>
      </div>

      {step === 'input' && (
        <div className="w-full max-w-[380px] mx-auto flex flex-col items-center pt-6">
          <h1 className="text-[19px] font-bold tracking-tight mb-6 text-center">
            Ganti Nomor Telepon
          </h1>

          <div className="relative z-10 -mb-7">
            <img
              src="/images/logo.svg"
              alt="Logo Proteksi Online"
              className="w-16 h-16 object-contain drop-shadow-md"
            />
          </div>

          <form
            onSubmit={handleSendOtp}
            className="w-full bg-white/20 backdrop-blur-xs rounded-3xl pt-11 pb-7 px-5 shadow-sm"
          >
            <p className="text-[12.5px] text-white/95 text-center leading-relaxed mb-6">
              Pastikan nomor telepon yang anda daftarkan masih aktif
              <br />
              Kami akan mengirim Kode OTP melalui nomor yang didaftarkan
            </p>

            <div className="bg-white rounded-xl px-4 h-[56px] flex flex-col justify-center mb-5">
              {phone && (
                <label className="text-[10.5px] text-gray-400 leading-none mb-1">
                  Nomor Telepon
                </label>
              )}
              <input
                type="tel"
                inputMode="numeric"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="Nomor Telepon"
                required
                className="w-full text-[14px] font-medium text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] transition cursor-pointer"
            >
              Kirim OTP
            </button>
          </form>
        </div>
      )}

      {step === 'otp' && (
        <div className="flex-1 w-full max-w-[380px] mx-auto flex flex-col justify-between pt-12 pb-2">
          <div className="flex flex-col items-center text-center">
            <h1 className="text-[19px] font-bold mb-3">Masukkan Kode OTP</h1>
            <p className="text-[12.5px] text-white/95">
              Kode OTP telah kami kirim ke nomor
            </p>
            <p className="text-[13.5px] font-medium text-white mt-1.5 mb-9">
              {phone}
            </p>

            <div className="grid grid-cols-6 gap-2.5 w-full mb-10">
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => {
                    inputRefs.current[index] = el;
                  }}
                  type="tel"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  className="w-full h-[54px] bg-white/30 rounded-xl text-center text-[18px] font-bold text-white caret-white focus:outline-none focus:ring-2 focus:ring-white/80"
                />
              ))}
            </div>

            <p className="text-[12px] text-white/95 mb-1.5">
              Belum menerima OTP ?
            </p>
            {timer > 0 ? (
              <>
                <p className="text-[12px] text-white/95 mb-2">
                  Kirim ulang dalam
                </p>
                <span className="text-[14px] font-bold text-[#F5A623]">
                  {formatTime(timer)}
                </span>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setTimer(58)}
                className="text-[13.5px] font-semibold text-[#F5A623] hover:underline mt-1 cursor-pointer"
              >
                Kirim Ulang
              </button>
            )}
          </div>

          <div className="pt-6">
            <button
              type="button"
              disabled={!isOtpComplete}
              onClick={handleVerify}
              className={`w-full h-[48px] rounded-xl font-semibold text-[14px] transition cursor-pointer ${
                isOtpComplete
                  ? 'bg-[#F5A623] hover:bg-[#e59819] text-white'
                  : 'bg-[#E5E5E5] text-white cursor-not-allowed'
              }`}
            >
              Verifikasi
            </button>
          </div>
        </div>
      )}

      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[310px] bg-white rounded-2xl py-9 px-6 flex flex-col items-center text-center shadow-xl">
            <img
              src="/images/notif-success.svg"
              alt="Berhasil"
              className="w-[76px] h-[76px] object-contain mb-4"
            />
            <p className="text-[14.5px] font-semibold text-gray-900">
              Nomor Telepon Berhasil Diubah
            </p>
          </div>
        </div>
      )}
    </div>
  );
}