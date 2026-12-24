'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  buildLoginRedirectUrl,
  clearParticipantSession,
  fetchParticipantProfile,
  getParticipantToken,
  UnauthorizedError,
  updateParticipantProfile,
} from '@/lib/api';

const MONTHS_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const DAYS_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

function formatReadableDate(isoDate: string): string {
  if (!isoDate) return '-';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthIdx = Number(parts[1]) - 1;
  const monthName = MONTHS_ID[monthIdx] || parts[1];
  return `${parts[2]} ${monthName} ${parts[0]}`;
}

function formatSlashDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

interface BirthDateDropdownProps {
  value: string; // YYYY-MM-DD
  onChange: (val: string) => void;
}

function BirthDateDropdown({ value, onChange }: BirthDateDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [monthMenuOpen, setMonthMenuOpen] = useState(false);
  const [yearMenuOpen, setYearMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentYear = new Date().getFullYear();
  const initialDate = value ? new Date(`${value}T00:00:00`) : new Date(2000, 0, 1);

  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());

  useEffect(() => {
    if (value) {
      const parsed = new Date(`${value}T00:00:00`);
      if (!Number.isNaN(parsed.getTime())) {
        setViewYear(parsed.getFullYear());
        setViewMonth(parsed.getMonth());
      }
    }
  }, [value]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setMonthMenuOpen(false);
        setYearMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setMonthMenuOpen(false);
        setYearMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const yearsList = Array.from(
    { length: currentYear - 1940 + 1 },
    (_, i) => currentYear - i
  );
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const handleSelectDay = (day: number) => {
    const mm = String(viewMonth + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    onChange(`${viewYear}-${mm}-${dd}`);
    setIsOpen(false);
    setMonthMenuOpen(false);
    setYearMenuOpen(false);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => Math.max(1940, y - 1));
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => Math.min(currentYear, y + 1));
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          setIsOpen((prev) => !prev);
          setMonthMenuOpen(false);
          setYearMenuOpen(false);
        }}
        className={`w-full text-left bg-white rounded-xl px-4 py-2.5 border transition flex items-center justify-between cursor-pointer ${
          isOpen
            ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15'
            : 'border-gray-200 hover:border-gray-300'
        }`}
      >
        <div className="min-w-0 flex-1">
          {value ? (
            <>
              <span className="block text-[11px] text-gray-400 mb-0.5">
                Tanggal Lahir
              </span>
              <span className="block text-[13.5px] font-medium text-gray-900">
                {formatSlashDate(value)}
              </span>
            </>
          ) : (
            <span className="text-[13.5px] text-gray-400">Tanggal Lahir</span>
          )}
        </div>
        <Calendar
          size={17}
          className={`shrink-0 ${isOpen ? 'text-[#D81B60]' : 'text-gray-500'}`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 sm:right-auto sm:w-[330px] mt-1.5 bg-white rounded-2xl shadow-[0_14px_34px_rgba(0,0,0,0.12)] border border-gray-100 p-4 z-50">
          {/* Header Bulan, Tahun & Navigasi */}
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-gray-100">
            <div className="flex items-center gap-1.5">
              {/* Custom Dropdown Bulan */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setMonthMenuOpen((o) => !o);
                    setYearMenuOpen(false);
                  }}
                  className="bg-[#FCEBF3] text-[#D81B60] text-[12.5px] font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{MONTHS_ID[viewMonth]}</span>
                  <ChevronDown size={13} />
                </button>

                {monthMenuOpen && (
                  <div className="absolute left-0 mt-1 w-36 bg-white rounded-xl shadow-lg border border-gray-100 py-1 max-h-52 overflow-y-auto z-50">
                    {MONTHS_ID.map((m, idx) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setViewMonth(idx);
                          setMonthMenuOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between cursor-pointer ${
                          viewMonth === idx
                            ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                            : 'text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <span>{m}</span>
                        {viewMonth === idx && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Custom Dropdown Tahun */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setYearMenuOpen((o) => !o);
                    setMonthMenuOpen(false);
                  }}
                  className="bg-gray-100 hover:bg-gray-200/70 text-gray-900 text-[12.5px] font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{viewYear}</span>
                  <ChevronDown size={13} />
                </button>

                {yearMenuOpen && (
                  <div className="absolute left-0 mt-1 w-24 bg-white rounded-xl shadow-lg border border-gray-100 py-1 max-h-52 overflow-y-auto z-50">
                    {yearsList.map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => {
                          setViewYear(yr);
                          setYearMenuOpen(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left text-[12px] flex items-center justify-between cursor-pointer ${
                          viewYear === yr
                            ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                            : 'text-gray-700 hover:bg-gray-50'
                        }`}
                      >
                        <span>{yr}</span>
                        {viewYear === yr && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                className="w-7 h-7 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-700 cursor-pointer"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                className="w-7 h-7 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-700 cursor-pointer"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          {/* Nama Hari */}
          <div className="grid grid-cols-7 text-center mb-1.5">
            {DAYS_SHORT_ID.map((dayName) => (
              <span
                key={dayName}
                className="text-[11px] font-semibold text-gray-400 py-1"
              >
                {dayName}
              </span>
            ))}
          </div>

          {/* Grid Tanggal */}
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {Array.from({ length: firstDayWeekday }).map((_, i) => (
              <span key={`empty-${i}`} />
            ))}

            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const isoCheck = `${viewYear}-${String(viewMonth + 1).padStart(
                2,
                '0'
              )}-${String(day).padStart(2, '0')}`;
              const isSelected = value === isoCheck;

              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={`w-9 h-9 mx-auto rounded-full text-[12.5px] font-medium flex items-center justify-center transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#D81B60] text-white font-bold shadow-xs'
                      : 'text-gray-800 hover:bg-[#FCEBF3] hover:text-[#D81B60]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Footer Aksi */}
          <div className="flex items-center justify-between pt-3 mt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={() => {
                onChange('');
                setIsOpen(false);
              }}
              className="text-[12px] font-semibold text-gray-500 hover:text-[#D81B60] px-2 py-1 cursor-pointer"
            >
              Hapus
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="bg-[#F5A623] hover:bg-[#e59819] text-white text-[12px] font-semibold px-4 py-1.5 rounded-lg transition cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface GenderDropdownProps {
  value: string;
  onChange: (val: string) => void;
}

function GenderDropdown({ value, onChange }: GenderDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className={`w-full text-left bg-white rounded-xl px-4 py-2.5 border transition flex items-center justify-between cursor-pointer ${
          isOpen
            ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15'
            : 'border-gray-200 hover:border-gray-300'
        }`}
      >
        <div className="min-w-0 flex-1">
          {value ? (
            <>
              <span className="block text-[11px] text-gray-400 mb-0.5">
                Jenis Kelamin
              </span>
              <span className="block text-[13.5px] font-medium text-gray-900">
                {value}
              </span>
            </>
          ) : (
            <span className="text-[13.5px] text-gray-400">Jenis Kelamin</span>
          )}
        </div>
        <ChevronDown
          size={17}
          className={`shrink-0 transition-transform ${
            isOpen ? 'rotate-180 text-[#D81B60]' : 'text-gray-500'
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.09)] border border-gray-100 py-1.5 z-40">
          {['Laki-laki', 'Perempuan'].map((opt) => {
            const selected = value === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                className={`w-full px-4 py-2.5 text-left text-[13px] flex items-center justify-between cursor-pointer ${
                  selected
                    ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                    : 'text-gray-700 hover:bg-gray-50 font-medium'
                }`}
              >
                <span>{opt}</span>
                {selected && <Check size={15} className="text-[#D81B60]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function InformasiProfilPage() {
  const router = useRouter();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const [profile, setProfile] = useState({
    nama: '',
    telepon: '',
    nik: '',
    email: '',
    tanggalLahir: '',
    jenisKelamin: '',
  });

  useEffect(() => {
    let active = true;
    const token = getParticipantToken();
    if (!token) {
      clearParticipantSession();
      router.replace(buildLoginRedirectUrl('/profil/info'));
      return;
    }

    fetchParticipantProfile()
      .then((data) => {
        if (!active) return;
        setProfile({
          nama: data.full_name || '',
          telepon: data.phone_number || '',
          nik: data.nik_number || '',
          email: data.email || '',
          tanggalLahir: data.birth_date || '',
          jenisKelamin: data.gender || '',
        });
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof UnauthorizedError || !getParticipantToken()) {
          clearParticipantSession();
          router.replace(buildLoginRedirectUrl('/profil/info', 'session_expired'));
          return;
        }
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat informasi profil'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSaving(true);

    try {
      const updated = await updateParticipantProfile({
        full_name: profile.nama.trim(),
        phone_number: profile.telepon.trim(),
        nik_number: profile.nik.trim(),
        email: profile.email.trim(),
        birth_date: profile.tanggalLahir,
        gender: profile.jenisKelamin,
      });

      setProfile({
        nama: updated.full_name || profile.nama,
        telepon: updated.phone_number || profile.telepon,
        nik: updated.nik_number || '',
        email: updated.email || '',
        tanggalLahir: updated.birth_date || '',
        jenisKelamin: updated.gender || '',
      });

      setShowSuccessModal(true);
      setTimeout(() => {
        setShowSuccessModal(false);
        setIsEditing(false);
      }, 1500);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal memperbarui profil'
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
            onClick={() => {
              setErrorMsg('');
              if (isEditing) {
                setIsEditing(false);
              } else {
                router.back();
              }
            }}
            className="p-1 -ml-1 text-gray-800 hover:opacity-75 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-[16px] font-bold text-gray-900">
            {isEditing ? 'Perbarui Profil' : 'Informasi Profil'}
          </h1>
        </div>
      </header>

      {/* Konten Utama */}
      <div className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-4 flex flex-col justify-between">
        {errorMsg && (
          <div className="mb-3 rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-[12.5px] text-red-700">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-xl p-6 text-center text-[13px] text-gray-500 border border-gray-100">
            Memuat data profil...
          </div>
        ) : !isEditing ? (
          /* MODE 1: INFORMASI PROFIL (READ-ONLY) */
          <>
            <div className="space-y-2.5">
              <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-100 shadow-2xs">
                <p className="text-[11px] text-gray-400">
                  Nama Lengkap Sesuai e-KTP
                </p>
                <p className="text-[13.5px] font-medium text-gray-900 mt-0.5">
                  {profile.nama || '-'}
                </p>
              </div>

              <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-100 shadow-2xs">
                <p className="text-[11px] text-gray-400">NIK e-KTP</p>
                <p className="text-[13.5px] font-medium text-gray-900 mt-0.5">
                  {profile.nik || '-'}
                </p>
              </div>

              <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-100 shadow-2xs">
                <p className="text-[11px] text-gray-400">Email</p>
                <p className="text-[13.5px] font-medium text-gray-900 mt-0.5">
                  {profile.email || '-'}
                </p>
              </div>

              <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-100 shadow-2xs">
                <p className="text-[11px] text-gray-400">Tanggal Lahir</p>
                <p className="text-[13.5px] font-medium text-gray-900 mt-0.5">
                  {formatReadableDate(profile.tanggalLahir)}
                </p>
              </div>

              <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-100 shadow-2xs">
                <p className="text-[11px] text-gray-400">Jenis Kelamin</p>
                <p className="text-[13.5px] font-medium text-gray-900 mt-0.5">
                  {profile.jenisKelamin || '-'}
                </p>
              </div>
            </div>

            <div className="pt-4">
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="w-full bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] h-[46px] rounded-xl shadow-xs transition cursor-pointer"
              >
                Perbarui Profil
              </button>
            </div>
          </>
        ) : (
          /* MODE 2: FORM PERBARUI PROFIL */
          <form
            onSubmit={handleSave}
            className="flex-1 flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="bg-white rounded-xl px-4 py-2 border border-gray-200">
                <label className="block text-[11px] text-gray-400">
                  Nama Lengkap Sesuai e-KTP
                </label>
                <input
                  type="text"
                  value={profile.nama}
                  onChange={(e) =>
                    setProfile({ ...profile, nama: e.target.value })
                  }
                  required
                  className="w-full text-[13.5px] font-medium text-gray-900 mt-0.5 focus:outline-none"
                />
              </div>

              <div className="bg-white rounded-xl px-4 py-2 border border-gray-200">
                <label className="block text-[11px] text-gray-400">
                  Nomor Telepon
                </label>
                <input
                  type="tel"
                  value={profile.telepon}
                  onChange={(e) =>
                    setProfile({ ...profile, telepon: e.target.value })
                  }
                  required
                  className="w-full text-[13.5px] font-medium text-gray-900 mt-0.5 focus:outline-none"
                />
              </div>

              <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-200">
                {profile.nik && (
                  <label className="block text-[11px] text-gray-400 mb-0.5">
                    NIK e-KTP
                  </label>
                )}
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={16}
                  placeholder="NIK e-KTP"
                  value={profile.nik}
                  onChange={(e) =>
                    setProfile({
                      ...profile,
                      nik: e.target.value.replace(/\D/g, ''),
                    })
                  }
                  className="w-full text-[13.5px] font-medium text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none"
                />
              </div>

              <div className="bg-white rounded-xl px-4 py-2.5 border border-gray-200">
                {profile.email && (
                  <label className="block text-[11px] text-gray-400 mb-0.5">
                    Email
                  </label>
                )}
                <input
                  type="email"
                  placeholder="Email"
                  value={profile.email}
                  onChange={(e) =>
                    setProfile({ ...profile, email: e.target.value })
                  }
                  className="w-full text-[13.5px] font-medium text-gray-900 placeholder:text-gray-400 placeholder:font-normal focus:outline-none"
                />
              </div>

              {/* Custom Date Picker Tanggal Lahir */}
              <BirthDateDropdown
                value={profile.tanggalLahir}
                onChange={(val) =>
                  setProfile({ ...profile, tanggalLahir: val })
                }
              />

              {/* Custom Dropdown Jenis Kelamin */}
              <GenderDropdown
                value={profile.jenisKelamin}
                onChange={(val) =>
                  setProfile({ ...profile, jenisKelamin: val })
                }
              />
            </div>

            <div className="pt-4">
              <button
                type="submit"
                disabled={saving}
                className="w-full bg-[#F5A623] hover:bg-[#e59819] disabled:opacity-60 text-white font-semibold text-[14px] h-[46px] rounded-xl shadow-xs transition cursor-pointer"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Modal Sukses dengan Aset notif-success.svg */}
      {showSuccessModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[310px] bg-white rounded-2xl py-9 px-6 flex flex-col items-center text-center shadow-xl">
            <img
              src="/images/notif-success.svg"
              alt="Profil Berhasil Diperbarui"
              className="w-[76px] h-[76px] object-contain mb-4"
            />
            <p className="text-[14.5px] font-semibold text-gray-900">
              Profil Berhasil Diperbarui
            </p>
          </div>
        </div>
      )}
    </div>
  );
}