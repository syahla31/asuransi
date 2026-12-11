'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { changeParticipantPassword } from '@/lib/api';

export default function UbahSandiProfilPage() {
  const router = useRouter();
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const isFormValid =
    oldPassword.length > 0 &&
    newPassword.length >= 6 &&
    confirmPassword.length >= 6;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid || saving) return;

    setErrorMsg('');

    if (newPassword.length < 6) {
      setErrorMsg('Kata sandi baru minimal 6 karakter');
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi baru tidak cocok');
      return;
    }

    setSaving(true);
    try {
      await changeParticipantPassword({
        old_password: oldPassword,
        new_password: newPassword,
      });

      setShowSuccessModal(true);
      setTimeout(() => {
        setShowSuccessModal(false);
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
        router.replace('/profil');
      }, 1500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mengubah kata sandi'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-dvh md:min-h-[calc(100vh-64px)] bg-[#F7F7F7] flex flex-col">
      {/* Top Bar Putih */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="p-1 -ml-1 text-gray-800 hover:opacity-75 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-[16px] font-bold text-gray-900">
            Ubah Kata Sandi
          </h1>
        </div>
      </header>

      {/* Form Ubah Kata Sandi */}
      <form
        onSubmit={handleSubmit}
        className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-4 flex flex-col justify-between"
      >
        <div className="space-y-3">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-[12.5px] text-red-700">
              {errorMsg}
            </div>
          )}

          {/* Kata Sandi Lama */}
          <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-200 flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0">
              {oldPassword && (
                <label className="block text-[11px] text-gray-400 mb-0.5">
                  Kata Sandi Lama
                </label>
              )}
              <input
                type={showOld ? 'text' : 'password'}
                placeholder="Kata Sandi Lama"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                required
                className="w-full text-[13.5px] font-medium text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowOld((v) => !v)}
              className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
            >
              {showOld ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {/* Kata Sandi Baru */}
          <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-200 flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0">
              {newPassword && (
                <label className="block text-[11px] text-gray-400 mb-0.5">
                  Kata Sandi Baru
                </label>
              )}
              <input
                type={showNew ? 'text' : 'password'}
                placeholder="Kata Sandi Baru (minimal 6 karakter)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="w-full text-[13.5px] font-medium text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowNew((v) => !v)}
              className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
            >
              {showNew ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {/* Konfirmasi Kata Sandi Baru */}
          <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-200 flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0">
              {confirmPassword && (
                <label className="block text-[11px] text-gray-400 mb-0.5">
                  Konfirmasi Kata Sandi Baru
                </label>
              )}
              <input
                type={showConfirm ? 'text' : 'password'}
                placeholder="Konfirmasi Kata Sandi Baru"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="w-full text-[13.5px] font-medium text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              className="text-gray-400 hover:text-gray-600 p-1 cursor-pointer"
            >
              {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <div className="pt-4">
          <button
            type="submit"
            disabled={!isFormValid || saving}
            className={`w-full font-semibold text-[14px] h-[46px] rounded-xl shadow-xs transition cursor-pointer ${
              isFormValid && !saving
                ? 'bg-[#F5A623] hover:bg-[#e59819] text-white'
                : 'bg-[#D6D6D6] text-white cursor-not-allowed'
            }`}
          >
            {saving ? 'Menyimpan...' : 'Simpan Kata Sandi'}
          </button>
        </div>
      </form>

      {/* Modal Sukses */}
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