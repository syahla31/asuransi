'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, AlertCircle } from 'lucide-react';

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<'phone' | 'otp' | 'reset'>('phone');

  const [phone, setPhone] = useState('');
  const [errorToast, setErrorToast] = useState('');

  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [timer, setTimer] = useState(58);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  useEffect(() => {
    if (step !== 'otp' || timer <= 0) return;
    const interval = setInterval(() => setTimer((prev) => prev - 1), 1000);
    return () => clearInterval(interval);
  }, [step, timer]);

  const triggerError = (msg: string) => {
    setErrorToast(msg);
    setTimeout(() => setErrorToast(''), 3000);
  };

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.trim().length < 10) {
      triggerError('Nomor telepon tidak terdaftar');
      return;
    }
    setErrorToast('');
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

    if (updated.every((d) => d !== '')) {
      setTimeout(() => {
        setStep('reset');
      }, 350);
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handleResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass.length < 6) {
      triggerError('Kata sandi minimal 6 karakter');
      return;
    }
    if (newPass !== confirmPass) {
      triggerError('Konfirmasi kata sandi tidak cocok');
      return;
    }

    setShowSuccessModal(true);
    setTimeout(() => {
      setShowSuccessModal(false);
      router.push('/login');
    }, 1800);
  };

  const formatTime = (sec: number) => {
    const mins = Math.floor(sec / 60).toString().padStart(2, '0');
    const secs = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  const handleBack = () => {
    if (step === 'reset') setStep('otp');
    else if (step === 'otp') setStep('phone');
    else router.back();
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center px-4 py-8 text-white relative"
      style={{
        background:
          'linear-gradient(180deg, #830958 0%, #9E0E5B 55%, #B01260 100%)',
      }}
    >
      {step !== 'otp' && (
        <div className="w-full max-w-[380px] flex items-center mb-5">
          <button
            type="button"
            onClick={handleBack}
            className="w-8 h-8 rounded-full bg-white/25 hover:bg-white/35 flex items-center justify-center transition cursor-pointer"
            aria-label="Kembali"
          >
            <ArrowLeft size={18} />
          </button>
        </div>
      )}

      {step === 'phone' && (
        <div className="w-full max-w-[380px] flex flex-col items-center">
          <h1 className="text-[18px] font-bold mb-14">Lupa Kata Sandi</h1>

          <form
            onSubmit={handleSendOtp}
            className="w-full bg-[#C47BA3]/95 rounded-[20px] px-5 pt-14 pb-7 relative shadow-lg"
          >
            <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-[84px] h-[84px]">
              <img
                src="/images/logo.svg"
                alt="Logo Proteksi Online"
                className="w-full h-full object-contain"
              />
            </div>

            <p className="text-[12px] text-center text-white/95 leading-relaxed mb-6 px-2">
              Masukkan nomor telepon yang terdaftar, kami akan mengirim Kode OTP
              melalui whatsapp
            </p>

            <div className="relative mb-5">
              {errorToast && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-20 bg-[#B91C1C] text-white text-[11.5px] font-medium px-3.5 py-2 rounded-md shadow-md flex items-center gap-2 whitespace-nowrap">
                  <AlertCircle size={15} className="shrink-0 fill-white text-[#B91C1C]" />
                  <span>{errorToast}</span>
                </div>
              )}

              <div className="bg-white rounded-[10px] px-4 h-[54px] flex flex-col justify-center">
                {phone && (
                  <label className="block text-[10.5px] text-gray-400 leading-none mb-1">
                    Nomor Telepon
                  </label>
                )}
                <input
                  type="tel"
                  inputMode="numeric"
                  placeholder="Nomor Telepon"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  className="w-full text-gray-900 placeholder:text-gray-400 text-[13.5px] font-medium focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] h-[48px] rounded-[10px] transition cursor-pointer"
            >
              Kirim OTP
            </button>
          </form>
        </div>
      )}

      {step === 'otp' && (
        <div className="w-full max-w-[380px] flex flex-col items-center text-center pt-16">
          <h1 className="text-[19px] font-bold mb-4">Masukkan Kode OTP</h1>
          <p className="text-[12.5px] text-white/95">
            Kode OTP telah kami kirim ke nomor
          </p>
          <p className="text-[13px] font-medium text-white mt-1.5 mb-10">
            {phone || '081312365478'}
          </p>

          <div className="grid grid-cols-6 gap-2.5 w-full mb-12">
            {otp.map((digit, index) => (
              <div key={index} className="relative">
                <input
                  ref={(el) => {
                    inputRefs.current[index] = el;
                  }}
                  type="tel"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  className="w-full h-[60px] bg-[#C47BA3]/95 rounded-[12px] text-center text-transparent caret-white focus:outline-none focus:ring-2 focus:ring-white/80"
                />
                {digit && (
                  <span className="w-3 h-3 rounded-full bg-white absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none" />
                )}
              </div>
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
              <span className="text-[14px] font-semibold text-[#F5A623]">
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
      )}

      {step === 'reset' && (
        <div className="w-full max-w-[380px] flex flex-col items-center">
          <h1 className="text-[18px] font-bold mb-14">Lupa Kata Sandi</h1>

          <form
            onSubmit={handleResetPassword}
            className="w-full bg-[#C47BA3]/95 rounded-[20px] px-5 pt-14 pb-7 relative shadow-lg"
          >
            <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-[84px] h-[84px]">
              <img
                src="/images/logo.svg"
                alt="Logo Proteksi Online"
                className="w-full h-full object-contain"
              />
            </div>

            <p className="text-[13px] text-center text-white font-medium mb-6">
              Silakan Buat Kata Sandi Baru
            </p>

            {errorToast && (
              <div className="mb-3 bg-[#B91C1C] text-white text-[11.5px] font-medium px-3.5 py-2 rounded-md flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{errorToast}</span>
              </div>
            )}

            <div className="mb-1.5">
              <div className="bg-white rounded-[10px] px-4 h-[54px] flex items-center justify-between">
                <div className="w-full pr-2">
                  {newPass && (
                    <label className="block text-[10.5px] text-gray-400 leading-none mb-1">
                      Kata Sandi Baru
                    </label>
                  )}
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    placeholder="Kata Sandi Baru"
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    required
                    className="w-full text-gray-900 placeholder:text-gray-400 text-[13.5px] font-medium focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewPass(!showNewPass)}
                  className="text-gray-800 hover:text-black cursor-pointer"
                >
                  {showNewPass ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            <p className="text-[11px] text-white/95 mb-3.5">
              *Kata Sandi minimal 6 karakter
            </p>

            <div className="bg-white rounded-[10px] px-4 h-[54px] flex items-center justify-between mb-6">
              <div className="w-full pr-2">
                {confirmPass && (
                  <label className="block text-[10.5px] text-gray-400 leading-none mb-1">
                    Konfirmasi Kata Sandi
                  </label>
                )}
                <input
                  type={showConfirmPass ? 'text' : 'password'}
                  placeholder="Konfirmasi Kata Sandi"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  required
                  className="w-full text-gray-900 placeholder:text-gray-400 text-[13.5px] font-medium focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowConfirmPass(!showConfirmPass)}
                className="text-gray-800 hover:text-black cursor-pointer"
              >
                {showConfirmPass ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>

            <button
              type="submit"
              className="w-full bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] h-[48px] rounded-[10px] transition cursor-pointer"
            >
              Simpan
            </button>
          </form>
        </div>
      )}

      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[310px] bg-white rounded-2xl py-9 px-6 flex flex-col items-center text-center shadow-xl">
            <img
              src="/images/notif-success.svg"
              alt="Kata Sandi Berhasil Diubah"
              className="w-[76px] h-[76px] object-contain mb-4"
            />
            <p className="text-[14.5px] font-semibold text-gray-900">
              Kata Sandi Berhasil Diubah
            </p>
          </div>
        </div>
      )}
    </div>
  );
}