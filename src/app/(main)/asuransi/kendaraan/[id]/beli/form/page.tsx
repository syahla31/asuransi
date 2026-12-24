'use client';

import React, { useState, useRef, useEffect, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Camera,
  Check,
  ImagePlus,
} from 'lucide-react';
import { VEHICLE_PRODUCTS } from '@/lib/mockVehicleProducts';

type DocKey =
  | 'ktp'
  | 'stnk'
  | 'nomorRangka'
  | 'depan'
  | 'kanan'
  | 'belakang'
  | 'kiri';

const DOC_META: Record<
  DocKey,
  { headerTitle: string; helperText: string; sampleLabel: string }
> = {
  ktp: {
    headerTitle: 'Foto E-KTP',
    helperText: 'Pastikan E-KTP berada pada area terang dan terlihat jelas',
    sampleLabel: 'E-KTP Pemegang Polis',
  },
  stnk: {
    headerTitle: 'Foto STNK',
    helperText: 'Pastikan dokumen STNK berada pada area terang dan terbaca jelas',
    sampleLabel: 'STNK Kendaraan',
  },
  nomorRangka: {
    headerTitle: 'Foto Nomor Rangka',
    helperText: 'Pastikan nomor rangka kendaraan terlihat tajam dan tidak silau',
    sampleLabel: 'Nomor Rangka Kendaraan',
  },
  depan: {
    headerTitle: 'Foto Tampak Depan',
    helperText: 'Pastikan seluruh bagian depan kendaraan masuk ke dalam bingkai',
    sampleLabel: 'Kendaraan Tampak Depan',
  },
  kanan: {
    headerTitle: 'Foto Tampak Kanan',
    helperText: 'Pastikan seluruh sisi kanan kendaraan terlihat jelas',
    sampleLabel: 'Kendaraan Tampak Kanan',
  },
  belakang: {
    headerTitle: 'Foto Tampak Belakang',
    helperText: 'Pastikan bagian belakang dan plat nomor terlihat jelas',
    sampleLabel: 'Kendaraan Tampak Belakang',
  },
  kiri: {
    headerTitle: 'Foto Tampak Kiri',
    helperText: 'Pastikan seluruh sisi kiri kendaraan terlihat jelas',
    sampleLabel: 'Kendaraan Tampak Kiri',
  },
};

function generateMockPreviewSvg(label: string, variant: DocKey): string {
  const isKtp = variant === 'ktp';
  const bg = isKtp ? '#D8EEFA' : '#E5E7EB';
  const accent = isKtp ? '#1E6091' : '#374151';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="380" viewBox="0 0 640 380">
    <rect width="640" height="380" rx="18" fill="${bg}"/>
    <rect x="28" y="28" width="584" height="324" rx="12" fill="#FFFFFF" fill-opacity="0.72" stroke="${accent}" stroke-width="2" stroke-dasharray="8 6"/>
    <text x="320" y="165" font-family="Arial, sans-serif" font-size="22" font-weight="bold" fill="${accent}" text-anchor="middle">${label}</text>
    <text x="320" y="202" font-family="Arial, sans-serif" font-size="14" fill="#4B5563" text-anchor="middle">Dokumen Terverifikasi â€¢ Siap Inspeksi</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function FormBeliKendaraanContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const product =
    VEHICLE_PRODUCTS.find((p) => p.id === params.id) || VEHICLE_PRODUCTS[0];

  const [step, setStep] = useState<'tertanggung' | 'kendaraan' | 'dokumen'>(
    'tertanggung'
  );

  // STEP 1: Data Diri Tertanggung
  const [personalData, setPersonalData] = useState({
    nama: 'Wahyu Nugroho',
    telepon: '081325478965',
    nik: '',
    email: '',
    tanggalLahir: '',
    jenisKelamin: '',
    provinsi: '',
    kota: '',
    kecamatan: '',
    alamat: '',
  });
  const [dateError, setDateError] = useState('');

  // STEP 2: Data Kendaraan (6 field awal dari query pencarian)
  const [vehicleDetail, setVehicleDetail] = useState({
    jenis: searchParams.get('jenis') || 'SEDAN',
    plat: searchParams.get('plat') || 'B',
    merk: searchParams.get('merk') || 'TOYOTA',
    model: searchParams.get('model') || 'TOYOTA INNOVA',
    tipe:
      searchParams.get('tipe') || 'ALL NEW KIJANG INNOVA G 2.4 A / T DIESEL',
    tahun: searchParams.get('tahun') || '2023',
    platNomor: '',
    nomorRangka: '',
    nomorMesin: '',
    jenisPenggunaan: '',
    kondisiKendaraan: '',
  });

  // STEP 3: Dokumen Pendukung & Kamera Viewfinder
  const [docs, setDocs] = useState<Partial<Record<DocKey, string>>>({});
  const [cameraTarget, setCameraTarget] = useState<DocKey | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const openCameraFor = (key: DocKey) => {
    setCameraTarget(key);
    setCapturedPreview(null);
  };

  const handleShutter = () => {
    if (!cameraTarget) return;
    setCapturedPreview(
      generateMockPreviewSvg(DOC_META[cameraTarget].sampleLabel, cameraTarget)
    );
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePhoto = () => {
    if (!cameraTarget || !capturedPreview) return;
    setDocs((prev) => ({ ...prev, [cameraTarget]: capturedPreview }));
    setCameraTarget(null);
    setCapturedPreview(null);
  };

  const handleBack = () => {
    if (step === 'dokumen') setStep('kendaraan');
    else if (step === 'kendaraan') setStep('tertanggung');
    else router.back();
  };

  /* ==========================================================================
   * OVERLAY KAMERA VIEWFINDER & PRATINJAU
   * ======================================================================== */
  if (cameraTarget) {
    const meta = DOC_META[cameraTarget];

    return (
      <div className="fixed inset-0 bg-[#6E6E6E] z-50 flex flex-col justify-between text-white">
        <header className="bg-[#0D0D0D] px-4 h-15 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setCameraTarget(null);
              setCapturedPreview(null);
            }}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-[16px] font-semibold">{meta.headerTitle}</h1>
        </header>

        <div className="flex-1 flex items-center justify-center px-5">
          {capturedPreview ? (
            <div className="w-full max-w-md rounded-2xl overflow-hidden bg-white shadow-xl">
              <img
                src={capturedPreview}
                alt={meta.headerTitle}
                className="w-full h-56 object-cover"
              />
            </div>
          ) : (
            <div className="w-full max-w-md h-56 rounded-2xl border-2 border-white/90 bg-white/10 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center relative">
              <Camera size={36} className="text-white/80 mb-2" />
              <p className="text-[12.5px] text-white/90 font-medium">
                {meta.sampleLabel}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-1.5 bg-black/45 hover:bg-black/65 text-white text-[11px] px-3 py-1.5 rounded-full cursor-pointer transition"
              >
                <ImagePlus size={13} />
                <span>Pilih dari Galeri</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
          )}
        </div>

        <div className="bg-[#0D0D0D] px-6 pt-5 pb-9">
          {capturedPreview ? (
            <div className="max-w-md mx-auto flex items-center justify-between px-4">
              <button
                type="button"
                onClick={() => setCapturedPreview(null)}
                className="text-[15px] font-medium text-white hover:opacity-80 cursor-pointer"
              >
                Ambil Ulang
              </button>
              <button
                type="button"
                onClick={handleSavePhoto}
                className="text-[15px] font-semibold text-white hover:opacity-80 cursor-pointer"
              >
                Simpan
              </button>
            </div>
          ) : (
            <div className="max-w-md mx-auto flex flex-col items-center text-center">
              <p className="text-[12.5px] text-white/90 max-w-[260px] leading-relaxed mb-6">
                {meta.helperText}
              </p>
              <button
                type="button"
                onClick={handleShutter}
                aria-label="Ambil Foto"
                className="w-16 h-16 rounded-full border-2 border-white p-1 flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer"
              >
                <span className="w-full h-full rounded-full bg-white block" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * STEP 1: DATA DIRI TERTANGGUNG
   * ======================================================================== */
  if (step === 'tertanggung') {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Data Diri Tertanggung
            </h1>
          </div>
        </header>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!personalData.tanggalLahir) {
              setDateError('Silakan pilih tanggal lahir');
              return;
            }
            setDateError('');
            setStep('kendaraan');
          }}
          className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-4 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <h2 className="text-[14px] font-semibold text-gray-900 mb-1">
              Lengkapi data diri Tertanggung
            </h2>

            <FloatingInput
              label="Nama Lengkap"
              value={personalData.nama}
              onChange={(v) => setPersonalData({ ...personalData, nama: v })}
              required
            />

            <FloatingInput
              label="Nomor Telepon"
              type="tel"
              inputMode="numeric"
              value={personalData.telepon}
              onChange={(v) =>
                setPersonalData({
                  ...personalData,
                  telepon: v.replace(/\D/g, ''),
                })
              }
              required
            />

            <FloatingInput
              label="NIK e-KTP"
              inputMode="numeric"
              value={personalData.nik}
              onChange={(v) =>
                setPersonalData({
                  ...personalData,
                  nik: v.replace(/\D/g, ''),
                })
              }
              required
            />

            <FloatingInput
              label="Email"
              type="email"
              value={personalData.email}
              onChange={(v) => setPersonalData({ ...personalData, email: v })}
              required
            />

            {/* Custom Date Picker Cakep (Pengganti kalender bawaan browser) */}
            <CustomDatePickerField
              label="Tanggal Lahir"
              value={personalData.tanggalLahir}
              onChange={(val) => {
                setPersonalData({ ...personalData, tanggalLahir: val });
                setDateError('');
              }}
              error={dateError}
              required
            />

            <FloatingSelectField
              label="Jenis Kelamin"
              value={personalData.jenisKelamin}
              options={['Laki-laki', 'Perempuan']}
              onChange={(v) =>
                setPersonalData({ ...personalData, jenisKelamin: v })
              }
              required
            />

            <h2 className="text-[14px] font-semibold text-gray-900 pt-2">
              Alamat Peserta
            </h2>

            <FloatingSelectField
              label="Provinsi"
              value={personalData.provinsi}
              options={['DKI Jakarta', 'Jawa Barat', 'Jawa Tengah', 'Banten']}
              onChange={(v) =>
                setPersonalData({ ...personalData, provinsi: v })
              }
              required
            />

            <FloatingSelectField
              label="Kota/Kab"
              value={personalData.kota}
              options={[
                'Jakarta Pusat',
                'Jakarta Selatan',
                'Bandung',
                'Semarang',
              ]}
              onChange={(v) => setPersonalData({ ...personalData, kota: v })}
              required
            />

            <FloatingSelectField
              label="Kecamatan"
              value={personalData.kecamatan}
              options={['Sawah Besar', 'Senen', 'Menteng', 'Gambir']}
              onChange={(v) =>
                setPersonalData({ ...personalData, kecamatan: v })
              }
              required
            />

            <div className="bg-white rounded-xl px-4 py-3.5 border border-gray-200 focus-within:border-[#D81B60] transition-colors">
              {personalData.alamat && (
                <label className="block text-[10.5px] text-gray-400 mb-1">
                  Alamat tempat tinggal<span className="text-[#D32F2F]">*</span>
                </label>
              )}
              <textarea
                rows={3}
                value={personalData.alamat}
                onChange={(e) =>
                  setPersonalData({ ...personalData, alamat: e.target.value })
                }
                placeholder="Alamat tempat tinggal*"
                required
                className="w-full text-[13.5px] font-medium text-gray-900 placeholder:text-gray-500 placeholder:font-normal focus:outline-none resize-none"
              />
            </div>
          </div>

          <div className="pt-8 pb-4">
            <button
              type="submit"
              className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
            >
              Lanjutkan
            </button>
          </div>
        </form>
      </div>
    );
  }

  /* ==========================================================================
   * STEP 2: DATA KENDARAAN
   * ======================================================================== */
  if (step === 'kendaraan') {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Data Kendaraan
            </h1>
          </div>
        </header>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setStep('dokumen');
          }}
          className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-4 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <h2 className="text-[14px] font-semibold text-gray-900 mb-1">
              Lengkapi data kendaraan Anda
            </h2>

            <ReadOnlyField
              label="Jenis Kendaraan"
              value={vehicleDetail.jenis}
            />
            <ReadOnlyField label="Plat Kendaraan" value={vehicleDetail.plat} />
            <ReadOnlyField label="Merk Kendaraan" value={vehicleDetail.merk} />
            <ReadOnlyField
              label="Model Kendaraan"
              value={vehicleDetail.model}
            />
            <ReadOnlyField label="Tipe Kendaraan" value={vehicleDetail.tipe} />
            <ReadOnlyField
              label="Tahun Kendaraan"
              value={vehicleDetail.tahun}
            />

            <FloatingInput
              label="Plat Nomor"
              value={vehicleDetail.platNomor}
              onChange={(v) =>
                setVehicleDetail({
                  ...vehicleDetail,
                  platNomor: v.toUpperCase(),
                })
              }
              required
            />

            <FloatingInput
              label="Nomor Rangka"
              value={vehicleDetail.nomorRangka}
              onChange={(v) =>
                setVehicleDetail({
                  ...vehicleDetail,
                  nomorRangka: v.toUpperCase(),
                })
              }
              required
            />

            <FloatingInput
              label="Nomor Mesin"
              value={vehicleDetail.nomorMesin}
              onChange={(v) =>
                setVehicleDetail({
                  ...vehicleDetail,
                  nomorMesin: v.toUpperCase(),
                })
              }
              required
            />

            <FloatingSelectField
              label="Jenis Penggunaan"
              value={vehicleDetail.jenisPenggunaan}
              options={['PRIBADI', 'KOMERSIAL', 'DINAS']}
              onChange={(v) =>
                setVehicleDetail({ ...vehicleDetail, jenisPenggunaan: v })
              }
              required
            />

            <FloatingSelectField
              label="Kondisi Kendaraan"
              value={vehicleDetail.kondisiKendaraan}
              options={['LAYAK JALAN', 'STANDAR / BARU', 'MODIFIKASI RINGAN']}
              onChange={(v) =>
                setVehicleDetail({ ...vehicleDetail, kondisiKendaraan: v })
              }
              required
            />
          </div>

          <div className="pt-8 pb-4">
            <button
              type="submit"
              className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
            >
              Lanjutkan
            </button>
          </div>
        </form>
      </div>
    );
  }

  /* ==========================================================================
   * STEP 3: DOKUMEN PENDUKUNG
   * ======================================================================== */
  const isDocsComplete = Boolean(
    docs.ktp && docs.depan && docs.kanan && docs.belakang && docs.kiri
  );

  const handleFinishInspection = () => {
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.set('nama', personalData.nama);
    nextParams.set('nik', personalData.nik);
    nextParams.set('telepon', personalData.telepon);
    nextParams.set('email', personalData.email);
    nextParams.set('platNomor', vehicleDetail.platNomor);
    nextParams.set('nomorRangka', vehicleDetail.nomorRangka);
    nextParams.set('nomorMesin', vehicleDetail.nomorMesin);
    router.push(
      `/asuransi/kendaraan/${product.id}/beli/inspeksi?${nextParams.toString()}`
    );
  };

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between">
      <div>
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Dokumen Pendukung
            </h1>
          </div>
        </header>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 py-4 space-y-3.5">
          <h2 className="text-[14px] font-medium text-gray-900">
            Lengkapi dokumen pendukung berikut
          </h2>

          <SingleUploadCard
            title="Foto KTP Pemegang Polis"
            required
            preview={docs.ktp}
            onClick={() => openCameraFor('ktp')}
          />

          <SingleUploadCard
            title="Foto STNK"
            preview={docs.stnk}
            onClick={() => openCameraFor('stnk')}
          />

          <SingleUploadCard
            title="Foto Nomor Rangka pada Kendaraan"
            preview={docs.nomorRangka}
            onClick={() => openCameraFor('nomorRangka')}
          />

          <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
            <h3 className="text-[14px] font-bold text-gray-900 mb-3">
              Foto Kendaraan
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <VehicleAngleBox
                label="Tampak Depan"
                preview={docs.depan}
                onClick={() => openCameraFor('depan')}
              />
              <VehicleAngleBox
                label="Tampak Kanan"
                preview={docs.kanan}
                onClick={() => openCameraFor('kanan')}
              />
              <VehicleAngleBox
                label="Tampak Belakang"
                preview={docs.belakang}
                onClick={() => openCameraFor('belakang')}
              />
              <VehicleAngleBox
                label="Tampak Kiri"
                preview={docs.kiri}
                onClick={() => openCameraFor('kiri')}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border-t border-gray-100 px-4 md:px-6 py-4 mt-6 sticky bottom-0 z-30">
        <div className="max-w-3xl mx-auto">
          <button
            type="button"
            disabled={!isDocsComplete}
            onClick={handleFinishInspection}
            className={`w-full h-[48px] rounded-xl font-semibold text-[14.5px] text-white transition cursor-pointer ${
              isDocsComplete
                ? 'bg-[#F5A623] hover:bg-[#e59819]'
                : 'bg-[#D6D6D6] cursor-not-allowed'
            }`}
          >
            Lanjut Inspeksi Kendaraan
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * CUSTOM DATE PICKER CAKEP (TEMA SIGNALPROTECT MAGENTA & PILL BUTTON)
 * ========================================================================== */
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

function CustomDatePickerField({
  label,
  value,
  onChange,
  required = false,
  error,
}: {
  label: string;
  value: string; // YYYY-MM-DD
  onChange: (val: string) => void;
  required?: boolean;
  error?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [openHeaderMenu, setOpenHeaderMenu] = useState<'month' | 'year' | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const initialDate = value ? new Date(value) : new Date(1990, 0, 1);
  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpenHeaderMenu(null);
        setIsOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openHeaderMenu) {
          setOpenHeaderMenu(null);
          return;
        }
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [openHeaderMenu]);

  const formatSlashDate = (isoDate: string) => {
    if (!isoDate) return '';
    const [year, month, day] = isoDate.split('-');
    return `${day}/${month}/${year}`;
  };

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const currentYear = new Date().getFullYear();
  const yearsList = Array.from({ length: 85 }, (_, i) => currentYear - i);

  const handleSelectDay = (day: number) => {
    const mm = String(viewMonth + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    onChange(`${viewYear}-${mm}-${dd}`);
    setIsOpen(false);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      {/* Trigger Field */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full text-left bg-white rounded-xl px-4 h-[54px] border transition-all flex items-center justify-between cursor-pointer ${
          isOpen
            ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15'
            : error
            ? 'border-red-500'
            : 'border-gray-200 hover:border-gray-300'
        }`}
      >
        <div className="min-w-0 flex-1">
          {value ? (
            <>
              <span className="block text-[10.5px] text-gray-400 leading-none mb-1">
                {label}
                {required && <span className="text-[#D32F2F]">*</span>}
              </span>
              <span className="block text-[13.5px] font-medium text-gray-900">
                {formatSlashDate(value)}
              </span>
            </>
          ) : (
            <span className="text-[13.5px] text-gray-500">
              {label}
              {required && <span className="text-[#D32F2F]">*</span>}
            </span>
          )}
        </div>
        {value ? (
          <Calendar
            size={18}
            className={isOpen ? 'text-[#D81B60]' : 'text-gray-800'}
          />
        ) : (
          <ChevronDown
            size={18}
            className={`transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#D81B60]' : 'text-gray-700'
            }`}
          />
        )}
      </button>

      {error && <p className="text-[11px] text-red-500 mt-1 px-1">{error}</p>}

      {/* Popover Kalender Custom */}
      {isOpen && (
        <div className="absolute left-0 mt-2 w-[310px] sm:w-[330px] bg-white rounded-2xl shadow-[0_14px_34px_rgba(0,0,0,0.12)] border border-gray-100 p-4 z-50">
          {/* Header Bulan, Tahun & Tombol Navigasi */}
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-gray-100">
            <div className="flex items-center gap-1.5 relative">
              <div className="relative">
                <button
                  type="button"
                  aria-label="Pilih Bulan"
                  aria-haspopup="listbox"
                  aria-expanded={openHeaderMenu === 'month'}
                  onClick={() =>
                    setOpenHeaderMenu((prev) => (prev === 'month' ? null : 'month'))
                  }
                  className="bg-[#FCEBF3] text-[#D81B60] text-[12.5px] font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer hover:bg-[#f9dce9] transition"
                >
                  <span>{MONTHS_ID[viewMonth]}</span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform ${
                      openHeaderMenu === 'month' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openHeaderMenu === 'month' && (
                  <div
                    role="listbox"
                    className="absolute left-0 top-9 w-36 max-h-48 overflow-y-auto rounded-xl border border-gray-100 bg-white shadow-lg py-1 z-50"
                  >
                    {MONTHS_ID.map((m, idx) => {
                      const isActive = idx === viewMonth;
                      return (
                        <button
                          key={m}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onClick={() => {
                            setViewMonth(idx);
                            setOpenHeaderMenu(null);
                          }}
                          className={`w-full px-3 py-1.5 text-left text-[12px] transition cursor-pointer ${
                            isActive
                              ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                              : 'text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          {m}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  aria-label="Pilih Tahun"
                  aria-haspopup="listbox"
                  aria-expanded={openHeaderMenu === 'year'}
                  onClick={() =>
                    setOpenHeaderMenu((prev) => (prev === 'year' ? null : 'year'))
                  }
                  className="bg-gray-100 text-gray-900 text-[12.5px] font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer hover:bg-gray-200 transition"
                >
                  <span>{viewYear}</span>
                  <ChevronDown
                    size={13}
                    className={`transition-transform ${
                      openHeaderMenu === 'year' ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {openHeaderMenu === 'year' && (
                  <div
                    role="listbox"
                    className="absolute left-0 top-9 w-24 max-h-48 overflow-y-auto rounded-xl border border-gray-100 bg-white shadow-lg py-1 z-50"
                  >
                    {yearsList.map((yr) => {
                      const isActive = yr === viewYear;
                      return (
                        <button
                          key={yr}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          onClick={() => {
                            setViewYear(yr);
                            setOpenHeaderMenu(null);
                          }}
                          className={`w-full px-3 py-1.5 text-left text-[12px] transition cursor-pointer ${
                            isActive
                              ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                              : 'text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          {yr}
                        </button>
                      );
                    })}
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

            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(
              (day) => {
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
              }
            )}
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

/* ============================================================================
 * SUB-COMPONENTS LAINNYA
 * ========================================================================== */

function SingleUploadCard({
  title,
  required = false,
  preview,
  onClick,
}: {
  title: string;
  required?: boolean;
  preview?: string;
  onClick: () => void;
}) {
  return (
    <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
      <h3 className="text-[14px] font-bold text-gray-900 mb-3">
        {title}
        {required && <span className="text-[#D32F2F]">*</span>}
      </h3>

      {preview ? (
        <button
          type="button"
          onClick={onClick}
          className="w-full h-28 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 flex items-center justify-center relative group cursor-pointer"
        >
          <img
            src={preview}
            alt={title}
            className="w-full h-full object-cover"
          />
          <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 text-white text-[12px] font-semibold flex items-center justify-center transition">
            Ubah Foto
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={onClick}
          className="w-full h-28 rounded-xl bg-[#FFF6E5] hover:bg-[#ffefd1] border border-dashed border-[#F5A623] flex flex-col items-center justify-center gap-1.5 text-[#F5A623] transition cursor-pointer"
        >
          <Camera size={22} />
          <span className="text-[12px] font-medium">Ambil Foto</span>
        </button>
      )}
    </div>
  );
}

function VehicleAngleBox({
  label,
  preview,
  onClick,
}: {
  label: string;
  preview?: string;
  onClick: () => void;
}) {
  return (
    <div>
      <p className="text-[12.5px] font-medium text-gray-900 mb-1.5">
        {label}
        <span className="text-[#D32F2F]">*</span>
      </p>

      {preview ? (
        <button
          type="button"
          onClick={onClick}
          className="w-full h-24 rounded-xl overflow-hidden bg-gray-100 border border-gray-200 relative group cursor-pointer"
        >
          <img
            src={preview}
            alt={label}
            className="w-full h-full object-cover"
          />
          <span className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 text-white text-[11px] font-semibold flex items-center justify-center transition">
            Ubah Foto
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={onClick}
          className="w-full h-24 rounded-xl bg-[#FFF6E5] hover:bg-[#ffefd1] border border-dashed border-[#F5A623] flex flex-col items-center justify-center gap-1 text-[#F5A623] transition cursor-pointer"
        >
          <Camera size={20} />
          <span className="text-[11.5px] font-medium">Ambil Foto</span>
        </button>
      )}
    </div>
  );
}

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-xl px-4 h-[54px] border border-gray-200 flex flex-col justify-center">
      <span className="block text-[10.5px] text-gray-400 leading-none mb-1">
        {label}
      </span>
      <span className="block text-[13.5px] font-medium text-gray-900 truncate">
        {value}
      </span>
    </div>
  );
}

function FloatingInput({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  required?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const showFloatingLabel = focused || value.length > 0;

  return (
    <div className="relative bg-white rounded-xl px-4 h-[54px] border border-gray-200 focus-within:border-[#D81B60] flex flex-col justify-center transition-colors">
      {showFloatingLabel ? (
        <label className="block text-[10.5px] text-gray-400 leading-none mb-1">
          {label}
          {required && <span className="text-[#D32F2F]">*</span>}
        </label>
      ) : (
        <span className="pointer-events-none text-[13.5px] text-gray-500">
          {label}
          {required && <span className="text-[#D32F2F]">*</span>}
        </span>
      )}

      <input
        type={type}
        inputMode={inputMode}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className={`w-full text-[13.5px] font-medium text-gray-900 focus:outline-none bg-transparent ${
          !showFloatingLabel ? 'absolute inset-0 px-4 opacity-0' : ''
        }`}
      />
    </div>
  );
}

function FloatingSelectField({
  label,
  value,
  options,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
  required?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full text-left bg-white rounded-xl px-4 h-[54px] border transition-all flex items-center justify-between cursor-pointer ${
          isOpen
            ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15'
            : 'border-gray-200 hover:border-gray-300'
        }`}
      >
        <div className="min-w-0 pr-2">
          {value ? (
            <>
              <span className="block text-[10.5px] text-gray-400 leading-none mb-1">
                {label}
                {required && <span className="text-[#D32F2F]">*</span>}
              </span>
              <span className="block text-[13.5px] font-medium text-gray-900 truncate">
                {value}
              </span>
            </>
          ) : (
            <span className="block text-[13.5px] text-gray-500 truncate">
              {label}
              {required && <span className="text-[#D32F2F]">*</span>}
            </span>
          )}
        </div>
        <ChevronDown
          size={18}
          className={`shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#D81B60]' : 'text-gray-700'
          }`}
        />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.09)] border border-gray-100 py-1.5 z-40 max-h-56 overflow-y-auto">
          {options.map((opt) => {
            const isSelected = value === opt;
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                className={`w-full px-4 py-2.5 text-left text-[13px] flex items-center justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                    : 'text-gray-700 hover:bg-gray-50 font-medium'
                }`}
              >
                <span>{opt}</span>
                {isSelected && (
                  <Check
                    size={15}
                    className="text-[#D81B60] shrink-0"
                    strokeWidth={2.5}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function FormBeliKendaraanPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <FormBeliKendaraanContent />
    </Suspense>
  );
}
