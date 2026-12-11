'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { confirmChangePhoneOtp, requestChangePhoneOtp } from '@/lib/api';

export default function UbahNomorProfilPage() {
  const router = useRouter();
  const [step, setStep] = useState<'input' | 'otp'>('input');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [timer, setTimer] = useState(58);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (step !== 'otp' || timer <= 0) return;
    const interval = setInterval(() => setTimer((prev) => prev - 1), 1000);
    return () => clearInterval(interval);
  }, [step, timer]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phone.length < 9 || submitting) return;

    setErrorMsg('');
    setSubmitting(true);
    try {
      await requestChangePhoneOtp(phone);
      setTimer(58);
      setOtp(['', '', '', '', '', '']);
      setStep('otp');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengirim kode OTP'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpChange = async (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value.slice(-1);
    setOtp(newOtp);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newOtp.every((d) => d !== '') && !submitting) {
      setErrorMsg('');
      setSubmitting(true);
      try {
        await confirmChangePhoneOtp({
          new_phone_number: phone,
          otp_code: newOtp.join(''),
        });
        setShowSuccessModal(true);
        setTimeout(() => {
          setShowSuccessModal(false);
          setStep('input');
          setPhone('');
          setOtp(['', '', '', '', '', '']);
          setTimer(58);
          window.location.replace('/profil');
        }, 1500);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Kode OTP tidak valid'
        );
        setOtp(['', '', '', '', '', '']);
        inputRefs.current[0]?.focus();
      } finally {
        setSubmitting(false);
      }
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const formatTime = (sec: number) => {
    const mins = Math.floor(sec / 60).toString().padStart(2, '0');
    const secs = (sec % 60).toString().padStart(2, '0');
    return `${mins}:${secs}`;
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center px-4 py-8 text-white relative"
      style={{
        background:
          'linear-gradient(180deg, #830958 0%, #9E0E5B 55%, #B01260 100%)',
      }}
    >
      {/* Tombol Back Bulat Transparan di Kiri Atas */}
      <div className="w-full max-w-[380px] flex items-center mb-6">
        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            if (step === 'otp') {
              setStep('input');
              setPhone('');
              setOtp(['', '', '', '', '', '']);
            } else {
              setPhone('');
              router.replace('/profil');
            }
          }}
          className="w-8 h-8 rounded-full bg-white/25 hover:bg-white/35 flex items-center justify-center transition cursor-pointer"
        >
          <ArrowLeft size={18} />
        </button>
      </div>

      {step === 'input' ? (
        /* STEP 1: INPUT NOMOR TELEPON BARU */
        <div className="w-full max-w-[380px] flex flex-col items-center">
          <h1 className="text-[18px] font-bold mb-14">Ubah Nomor Telepon</h1>

          <form
            onSubmit={handleSendOtp}
            className="w-full bg-[#C47BA3]/95 rounded-[20px] px-5 pt-14 pb-7 relative shadow-lg"
          >
            <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-[84px] h-[84px]">
              <img
                src="/images/logo.svg"
                alt="Logo SignalProtect"
                className="w-full h-full object-contain"
              />
            </div>

            <p className="text-[12px] text-center text-white/95 leading-relaxed mb-6 px-2">
              Masukkan nomor telepon yang aktif, kami akan mengirim Kode OTP
              melalui whatsapp
            </p>

            {errorMsg && (
              <div className="mb-4 rounded-[10px] bg-red-500/25 border border-red-200/60 px-3 py-2 text-[12px] text-white text-center">
                {errorMsg}
              </div>
            )}

            <div className="bg-white rounded-[10px] px-4 py-3 mb-5">
              {phone && (
                <label className="block text-[10.5px] text-gray-400 mb-0.5">
                  Nomor Telepon
                </label>
              )}
              <input
                type="tel"
                inputMode="numeric"
                placeholder="Nomor Telepon"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                required
                className="w-full text-gray-900 placeholder:text-gray-400 text-[13.5px] font-medium focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-[#F5A623] hover:bg-[#e59819] disabled:opacity-60 text-white font-semibold text-[13.5px] h-[46px] rounded-[10px] transition cursor-pointer"
            >
              {submitting ? 'Mengirim OTP...' : 'Kirim OTP'}
            </button>
          </form>
        </div>
      ) : (
        /* STEP 2: MASUKKAN KODE OTP */
        <div className="w-full max-w-[380px] flex flex-col items-center text-center pt-6">
          <h1 className="text-[19px] font-bold mb-4">Masukkan Kode OTP</h1>
          <p className="text-[12.5px] text-white/95">
            Kode OTP telah kami kirim ke nomor
          </p>
          <p className="text-[13px] font-medium text-white mt-1.5 mb-7">
            {phone}
          </p>

          {errorMsg && (
            <div className="w-full mb-5 rounded-[10px] bg-red-500/25 border border-red-200/60 px-3 py-2 text-[12px] text-white">
              {errorMsg}
            </div>
          )}

          <div className="w-full grid grid-cols-6 gap-2.5 mb-12">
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
                  onKeyDown={(e) => handleKeyDown(index, e)}
                  className="w-full h-[60px] bg-[#C47BA3]/95 rounded-[10px] text-center text-transparent caret-white focus:outline-none focus:ring-2 focus:ring-white/70"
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
              <p className="text-[12px] text-white/95 mb-2">Kirim ulang dalam</p>
              <span className="text-[14px] font-semibold text-[#F5A623]">
                {formatTime(timer)}
              </span>
            </>
          ) : (
            <button
              type="button"
              onClick={async () => {
                await requestChangePhoneOtp(phone).catch(() => {});
                setTimer(58);
              }}
              className="text-[13.5px] font-semibold text-[#F5A623] hover:underline mt-1 cursor-pointer"
            >
              Kirim Ulang
            </button>
          )}
        </div>
      )}

      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[310px] bg-white rounded-2xl py-9 px-6 flex flex-col items-center text-center shadow-xl">
            <img
              src="/images/notif-success.svg"
              alt="Nomor Telepon Berhasil Diubah"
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