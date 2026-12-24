'use client';

import React, { useState, useRef, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Check,
  Copy,
  UserCheck,
} from 'lucide-react';
import CustomDatePickerField from '@/components/CustomDatePickerField';
import { fetchParticipantProfile, getParticipantToken } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL;

interface AccidentPlanItem {
  planName: string;
  premi: number;
  protectionPeriod: string;
  maxPurchase: string;
}

interface AccidentProductItem {
  id: string;
  name: string;
  provider: string;
  logo: string;
  logoColor?: string;
  periodLabel: string;
  price: number;
  terms?: string[];
  plans?: AccidentPlanItem[];
}

interface RegionOption {
  id: string;
  province_name?: string;
  city_name?: string;
  district_name?: string;
}

interface CheckoutResponseData {
  transaction_id: string;
  transaction_code: string;
  policy_id: string;
  policy_number?: string;
  product_name: string;
  payment_method: string;
  va_number?: string;
  qris_payload?: string;
  premi_amount: number;
  platform_fee: number;
  total_amount: number;
  status: string;
  policy_status?: string;
  payment_bypassed?: boolean;
  expired_at: string;
}

function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

function formatNumberOnly(amount: number): string {
  return Math.round(amount).toLocaleString('id-ID');
}

const BANK_OPTIONS = [
  { id: 'BCA', name: 'BCA', color: 'text-[#00529C]', label: 'BCA' },
  { id: 'BNI', name: 'BNI', color: 'text-[#006677]', label: 'BNI' },
  { id: 'BRI', name: 'BRI', color: 'text-[#00529C]', label: 'BRI' },
  { id: 'MANDIRI', name: 'MANDIRI', color: 'text-[#003D79]', label: 'mandiri' },
];

function BeliAsuransiKecelakaanContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const productId = params?.id || '';

  const [product, setProduct] = useState<AccidentProductItem | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(true);

  const [step, setStep] = useState<
    | 'tertanggung'
    | 'ahli_waris'
    | 'konfirmasi'
    | 'detail_polis'
    | 'pilih_metode'
    | 'pembayaran'
  >('tertanggung');

  const [insuredMode, setInsuredMode] = useState<'self' | 'other'>('self');
  const [insuredError, setInsuredError] = useState('');
  const [profileSnapshot, setProfileSnapshot] = useState({
    nama: '',
    nik: '',
    telepon: '',
    email: '',
    tanggalLahir: '',
    jenisKelamin: '',
    alamat: '',
  });
  const [otherDraft, setOtherDraft] = useState({
    nama: '',
    nik: '',
    telepon: '',
    email: '',
    tanggalLahir: '',
    jenisKelamin: '',
    provinsi: '',
    kota: '',
    kecamatan: '',
    alamat: '',
  });

  const [formData, setFormData] = useState({
    nama: '',
    nik: '',
    telepon: '',
    email: '',
    tanggalLahir: '',
    jenisKelamin: '',
    provinsi: '',
    kota: '',
    kecamatan: '',
    alamat: '',
  });
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [dateError, setDateError] = useState('');

  const [provinceOptions, setProvinceOptions] = useState<RegionOption[]>([]);
  const [cityOptions, setCityOptions] = useState<RegionOption[]>([]);
  const [districtOptions, setDistrictOptions] = useState<RegionOption[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const [selectedCityId, setSelectedCityId] = useState('');

  const [heirData, setHeirData] = useState({
    nama: '',
    hubungan: '',
  });
  const [heirError, setHeirError] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('');
  const [hasReadTerms, setHasReadTerms] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [copiedVa, setCopiedVa] = useState(false);

  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [checkoutResult, setCheckoutResult] =
    useState<CheckoutResponseData | null>(null);

  const [openPolisSections, setOpenPolisSections] = useState({
    info: true,
    tertanggung: true,
    ahliWaris: true,
  });

  useEffect(() => {
    let active = true;
    setLoadingProduct(true);

    fetch(`${API_BASE}/api/v1/accident/products`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const rows: AccidentProductItem[] = Array.isArray(payload?.data)
          ? payload.data
          : [];
        const found = rows.find((p) => p.id === productId) || rows[0] || null;
        setProduct(found);
      })
      .catch(() => {
        if (!active) return;
        setProduct(null);
      })
      .finally(() => {
        if (active) setLoadingProduct(false);
      });

    return () => {
      active = false;
    };
  }, [productId]);

  useEffect(() => {
    if (!getParticipantToken()) return;
    let active = true;

    fetchParticipantProfile()
      .then((prof) => {
        if (!active || !prof) return;
        const normalizedGender =
          prof.gender?.toLowerCase() === 'perempuan' ||
          prof.gender?.toLowerCase() === 'female'
            ? 'Perempuan'
            : prof.gender?.toLowerCase() === 'laki-laki' ||
              prof.gender?.toLowerCase() === 'male'
            ? 'Laki-laki'
            : '';

        const birthIso = prof.birth_date ? prof.birth_date.slice(0, 10) : '';
        const snap = {
          nama: prof.full_name || '',
          nik: prof.nik_number || '',
          telepon: prof.phone_number || '',
          email: prof.email || '',
          tanggalLahir: birthIso,
          jenisKelamin: normalizedGender,
          alamat: prof.address_detail || '',
        };
        setProfileSnapshot(snap);

        setFormData((prev) => ({
          ...prev,
          nama: snap.nama || prev.nama,
          nik: snap.nik || prev.nik,
          telepon: snap.telepon || prev.telepon,
          email: snap.email || prev.email,
          tanggalLahir: snap.tanggalLahir || prev.tanggalLahir,
          jenisKelamin: snap.jenisKelamin || prev.jenisKelamin,
          alamat: snap.alamat || prev.alamat,
        }));
        setProfileLoaded(true);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (step !== 'tertanggung' || !API_BASE) return;
    let active = true;

    fetch(`${API_BASE}/api/v1/regions/provinces`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const rows: RegionOption[] = Array.isArray(payload?.data)
          ? payload.data
          : [];
        setProvinceOptions(rows);
      })
      .catch(() => {
        if (active) setProvinceOptions([]);
      });

    return () => {
      active = false;
    };
  }, [step]);

  useEffect(() => {
    if (!selectedProvinceId || !API_BASE) {
      setCityOptions([]);
      return;
    }
    let active = true;

    fetch(
      `${API_BASE}/api/v1/regions/cities?province_id=${encodeURIComponent(
        selectedProvinceId
      )}`,
      { cache: 'no-store' }
    )
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const rows: RegionOption[] = Array.isArray(payload?.data)
          ? payload.data
          : [];
        setCityOptions(rows);
      })
      .catch(() => {
        if (active) setCityOptions([]);
      });

    return () => {
      active = false;
    };
  }, [selectedProvinceId]);

  useEffect(() => {
    if (!selectedCityId || !API_BASE) {
      setDistrictOptions([]);
      return;
    }
    let active = true;

    fetch(
      `${API_BASE}/api/v1/regions/districts?city_id=${encodeURIComponent(
        selectedCityId
      )}`,
      { cache: 'no-store' }
    )
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const rows: RegionOption[] = Array.isArray(payload?.data)
          ? payload.data
          : [];
        setDistrictOptions(rows);
      })
      .catch(() => {
        if (active) setDistrictOptions([]);
      });

    return () => {
      active = false;
    };
  }, [selectedCityId]);

  const firstPlan = product?.plans?.[0];
  const productName = product?.name || 'Asuransi Kecelakaan Diri';
  const productProvider = product?.provider || 'Mitra Asuransi';
  const productLogo = product?.logo || '';
  const productPeriod =
    firstPlan?.protectionPeriod || product?.periodLabel || '1 Bulan';
  const productPrice = Number(product?.price || firstPlan?.premi || 0);

  const platformFee = checkoutResult?.platform_fee ?? 0;
  const totalPayment =
    checkoutResult?.total_amount ?? productPrice + platformFee;
  const vaNumber = checkoutResult?.va_number || '';
  const expiredAtText = checkoutResult?.expired_at || '-';

  const formatDisplayDate = (isoDate: string) => {
    if (!isoDate) return '-';
    const [year, month, day] = isoDate.split('-');
    const months = [
      'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
      'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];
    return `${day} ${months[Number(month) - 1] || month} ${year}`;
  };

  const handleCopyVa = () => {
    if (!vaNumber) return;
    navigator.clipboard?.writeText(vaNumber);
    setCopiedVa(true);
    setTimeout(() => setCopiedVa(false), 2000);
  };

  const handleSwitchInsuredMode = (nextMode: 'self' | 'other') => {
    if (nextMode === insuredMode) return;
    setInsuredError('');
    setDateError('');

    if (nextMode === 'other') {
      setInsuredMode('other');
      setSelectedProvinceId('');
      setSelectedCityId('');
      setFormData({ ...otherDraft });
      return;
    }

    // Simpan draft mode "Untuk Orang Lain" lalu pulihkan data profil akun
    setOtherDraft({ ...formData });
    setInsuredMode('self');
    setSelectedProvinceId('');
    setSelectedCityId('');
    setFormData((prev) => ({
      ...prev,
      nama: profileSnapshot.nama,
      nik: profileSnapshot.nik,
      telepon: profileSnapshot.telepon,
      email: profileSnapshot.email,
      tanggalLahir: profileSnapshot.tanggalLahir,
      jenisKelamin: profileSnapshot.jenisKelamin,
      alamat: profileSnapshot.alamat,
    }));
  };

  const handleProceedPayment = async () => {
    if (!agreed || !paymentMethod || submittingCheckout || !product || !API_BASE) {
      return;
    }
    setSubmittingCheckout(true);
    setCheckoutError('');

    try {
      const token = getParticipantToken();
      const isForSelf = insuredMode === 'self';
      const res = await fetch(`${API_BASE}/api/v1/accident/checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          product_id: product.id,
          plan_name: firstPlan?.planName || 'Plan 1',
          payment_method: paymentMethod,
          agreed_terms: agreed,
          insured: {
            is_for_self: isForSelf,
            full_name: formData.nama.trim(),
            nik_number: formData.nik.replace(/\D/g, ''),
            phone_number: formData.telepon.trim(),
            email: formData.email.trim(),
            birth_date: formData.tanggalLahir,
            gender: formData.jenisKelamin,
            province: formData.provinsi,
            city: formData.kota,
            district: formData.kecamatan,
            address_detail: formData.alamat,
          },
          beneficiary: {
            full_name: heirData.nama,
            relationship: heirData.hubungan,
          },
        }),
        cache: 'no-store',
      });

      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.message || 'Gagal memproses checkout');
      }

      setCheckoutResult(payload?.data || null);
      setStep('pembayaran');
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Terjadi kesalahan saat checkout'
      );
    } finally {
      setSubmittingCheckout(false);
    }
  };

  if (loadingProduct) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex items-center justify-center text-[13px] text-gray-500">
        Memuat data produk...
      </div>
    );
  }

  if (step === 'tertanggung') {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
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
              Form Pendaftaran
            </h1>
          </div>
        </header>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (insuredMode === 'other') {
              const nikDigits = formData.nik.replace(/\D/g, '');
              if (!formData.nama.trim()) {
                setInsuredError('Nama lengkap tertanggung wajib diisi.');
                return;
              }
              if (nikDigits.length !== 16) {
                setInsuredError('NIK e-KTP tertanggung harus 16 digit angka.');
                return;
              }
              if (!formData.telepon.trim()) {
                setInsuredError('Nomor telepon tertanggung wajib diisi.');
                return;
              }
            }
            if (!formData.tanggalLahir) {
              setDateError('Silakan pilih tanggal lahir');
              return;
            }
            setInsuredError('');
            setDateError('');
            setStep('ahli_waris');
          }}
          className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-4 flex flex-col justify-between"
        >
          <div className="space-y-3">
            {/* Pilihan Mode Tertanggung */}
            <div className="bg-white rounded-2xl p-1.5 border border-gray-100 grid grid-cols-2 gap-1.5 shadow-2xs">
              <button
                type="button"
                onClick={() => handleSwitchInsuredMode('self')}
                className={`h-10 rounded-xl text-[12.5px] font-semibold transition cursor-pointer ${
                  insuredMode === 'self'
                    ? 'bg-[#FCEBF3] text-[#D81B60]'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                Untuk Diri Sendiri
              </button>
              <button
                type="button"
                onClick={() => handleSwitchInsuredMode('other')}
                className={`h-10 rounded-xl text-[12.5px] font-semibold transition cursor-pointer ${
                  insuredMode === 'other'
                    ? 'bg-[#FCEBF3] text-[#D81B60]'
                    : 'text-gray-600 hover:bg-gray-50'
                }`}
              >
                Untuk Orang Lain
              </button>
            </div>

            {insuredError && (
              <div className="rounded-xl bg-[#FDECEC] border border-[#F9C6C6] px-4 py-2.5 text-[12.5px] text-[#D92D20]">
                {insuredError}
              </div>
            )}

            {insuredMode === 'self' ? (
              <>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h2 className="text-[14px] font-semibold text-gray-900">
                    Data diri dari profil Anda
                  </h2>
                  <Link
                    href="/profil"
                    className="text-[12px] font-semibold text-[#D81B60] hover:underline"
                  >
                    Ubah di Profil
                  </Link>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-gray-100 space-y-2.5 text-[12.5px]">
                  <div className="flex items-center gap-2 text-[11.5px] text-[#2E7D32] font-medium pb-1 border-b border-gray-100">
                    <UserCheck size={15} />
                    <span>
                      {profileLoaded
                        ? 'Diambil otomatis dari profil akun Anda'
                        : 'Data identitas mengikuti profil akun Anda'}
                    </span>
                  </div>
                  <Row label="Nama Lengkap" value={formData.nama || '-'} />
                  <Row label="NIK e-KTP" value={formData.nik || '-'} />
                  <Row label="Nomor Telepon" value={formData.telepon || '-'} />
                  <Row label="Email" value={formData.email || '-'} />
                </div>

                <h2 className="text-[14px] font-semibold text-gray-900 pt-2">
                  Lengkapi data tambahan
                </h2>
              </>
            ) : (
              <>
                <div className="pt-1">
                  <h2 className="text-[14px] font-semibold text-gray-900">
                    Data diri Tertanggung
                  </h2>
                  <p className="text-[11.5px] text-gray-500 mt-0.5">
                    Data ini hanya dipakai untuk polis ini dan tidak mengubah
                    profil akun Anda.
                  </p>
                </div>

                <FloatingInput
                  label="Nama Lengkap Sesuai e-KTP"
                  value={formData.nama}
                  onChange={(v) => {
                    setFormData({ ...formData, nama: v });
                    setInsuredError('');
                  }}
                  required
                />

                <FloatingInput
                  label="NIK e-KTP (16 digit)"
                  inputMode="numeric"
                  maxLength={16}
                  value={formData.nik}
                  onChange={(v) => {
                    setFormData({
                      ...formData,
                      nik: v.replace(/\D/g, '').slice(0, 16),
                    });
                    setInsuredError('');
                  }}
                  required
                />

                <FloatingInput
                  label="Nomor Telepon"
                  type="tel"
                  inputMode="tel"
                  value={formData.telepon}
                  onChange={(v) => {
                    setFormData({ ...formData, telepon: v });
                    setInsuredError('');
                  }}
                  required
                />

                <FloatingInput
                  label="Email"
                  type="email"
                  value={formData.email}
                  onChange={(v) => setFormData({ ...formData, email: v })}
                />
              </>
            )}

            <CustomDatePickerField
              label="Tanggal Lahir"
              value={formData.tanggalLahir}
              onChange={(val) => {
                setFormData({ ...formData, tanggalLahir: val });
                setDateError('');
              }}
              helperText="*Usia 17-65 tahun"
              error={dateError}
              minYearOffset={17}
              maxYearOffset={65}
              required
            />

            <FloatingSelectField
              label="Jenis Kelamin"
              value={formData.jenisKelamin}
              options={['Laki-laki', 'Perempuan']}
              onChange={(v) => setFormData({ ...formData, jenisKelamin: v })}
              required
            />

            <h2 className="text-[14px] font-semibold text-gray-900 pt-2">
              Alamat Peserta
            </h2>

            <FloatingSelectField
              label="Provinsi"
              searchable
              value={formData.provinsi}
              options={provinceOptions
                .map((p) => p.province_name || '')
                .filter(Boolean)}
              onChange={(v) => {
                const found = provinceOptions.find(
                  (p) => p.province_name === v
                );
                setSelectedProvinceId(found?.id || '');
                setSelectedCityId('');
                setFormData({
                  ...formData,
                  provinsi: v,
                  kota: '',
                  kecamatan: '',
                });
              }}
              required
            />
            <FloatingSelectField
              label="Kota/Kab"
              searchable
              value={formData.kota}
              options={cityOptions.map((c) => c.city_name || '').filter(Boolean)}
              onChange={(v) => {
                const found = cityOptions.find((c) => c.city_name === v);
                setSelectedCityId(found?.id || '');
                setFormData({
                  ...formData,
                  kota: v,
                  kecamatan: '',
                });
              }}
              required
            />
            <FloatingSelectField
              label="Kecamatan"
              searchable
              value={formData.kecamatan}
              options={districtOptions
                .map((d) => d.district_name || '')
                .filter(Boolean)}
              onChange={(v) => setFormData({ ...formData, kecamatan: v })}
              required
            />

            <div className="bg-white rounded-xl px-4 py-3.5 border border-gray-200 focus-within:border-[#D81B60] transition-colors">
              {formData.alamat && (
                <label className="block text-[10.5px] text-gray-400 mb-1">
                  Alamat tempat tinggal<span className="text-[#D32F2F]">*</span>
                </label>
              )}
              <textarea
                rows={3}
                value={formData.alamat}
                onChange={(e) =>
                  setFormData({ ...formData, alamat: e.target.value })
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

  if (step === 'ahli_waris') {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep('tertanggung')}
              className="p-1 -ml-1 text-gray-800 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Form Ahli Waris
            </h1>
          </div>
        </header>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!heirData.hubungan) {
              setHeirError('Silakan pilih hubungan dengan tertanggung');
              return;
            }
            setHeirError('');
            setStep('konfirmasi');
          }}
          className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-4 flex flex-col justify-between"
        >
          <div className="space-y-3">
            <h2 className="text-[14px] font-semibold text-gray-900 mb-1">
              Lengkapi data diri Ahli Waris
            </h2>

            <FloatingInput
              label="Nama Lengkap Ahli Waris"
              value={heirData.nama}
              onChange={(v) => setHeirData({ ...heirData, nama: v })}
              required
            />

            <FloatingSelectField
              label="Hubungan dengan Tertanggung"
              value={heirData.hubungan}
              options={['Orang tua', 'Pasangan', 'Anak', 'Saudara Kandung']}
              onChange={(v) => {
                setHeirData({ ...heirData, hubungan: v });
                setHeirError('');
              }}
              error={heirError}
              required
            />
          </div>

          <div className="pt-6 pb-4">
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

  if (step === 'detail_polis') {
    const fullAddress = [
      formData.alamat,
      formData.kecamatan,
      formData.kota,
      formData.provinsi,
    ]
      .filter(Boolean)
      .join(', ');

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col pb-10">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep('konfirmasi')}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Detail Polis
            </h1>
          </div>
        </header>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3">
          <AccordionCard
            title="Informasi Polis"
            isOpen={openPolisSections.info}
            onToggle={() =>
              setOpenPolisSections((p) => ({ ...p, info: !p.info }))
            }
          >
            <Row label="Nama Produk" value={productName} />
            <Row label="Tipe Asuransi" value="Kecelakaan" />
            <Row label="Periode Perlindungan" value={productPeriod} />
            <Row label="Premi" value={formatRupiah(productPrice)} />
          </AccordionCard>

          <AccordionCard
            title="Data Tertanggung"
            isOpen={openPolisSections.tertanggung}
            onToggle={() =>
              setOpenPolisSections((p) => ({
                ...p,
                tertanggung: !p.tertanggung,
              }))
            }
          >
            <Row
              label="Pendaftaran Untuk"
              value={insuredMode === 'self' ? 'Diri Sendiri' : 'Tertanggung Lain'}
            />
            <Row label="Nama Tertanggung" value={formData.nama || '-'} />
            <Row label="NIK e-KTP" value={formData.nik || '-'} />
            <Row label="Nomor Telepon" value={formData.telepon || '-'} />
            <Row label="Email" value={formData.email || '-'} />
            <Row
              label="Tanggal Lahir"
              value={formatDisplayDate(formData.tanggalLahir)}
            />
            <Row label="Jenis Kelamin" value={formData.jenisKelamin || '-'} />
            <Row label="Alamat tempat tinggal" value={fullAddress || '-'} />
          </AccordionCard>

          <AccordionCard
            title="Data Ahli Waris"
            isOpen={openPolisSections.ahliWaris}
            onToggle={() =>
              setOpenPolisSections((p) => ({
                ...p,
                ahliWaris: !p.ahliWaris,
              }))
            }
          >
            <Row label="Nama Ahli Waris" value={heirData.nama || '-'} />
            <Row
              label="Hubungan dengan Tertanggung"
              value={heirData.hubungan || '-'}
            />
          </AccordionCard>
        </div>
      </div>
    );
  }

  if (step === 'pilih_metode') {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep('konfirmasi')}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Pilih Metode Pembayaran
            </h1>
          </div>
        </header>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-5 space-y-5">
          <div>
            <h2 className="text-[13.5px] font-bold text-gray-900 mb-2.5">
              QRIS
            </h2>
            <button
              type="button"
              onClick={() => {
                setPaymentMethod('QRIS');
                setStep('konfirmasi');
              }}
              className="w-full bg-white hover:bg-gray-50 rounded-2xl px-4 py-3.5 shadow-2xs border border-gray-100 flex items-center justify-between transition cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <span className="font-black text-[15px] tracking-tighter text-gray-900 border-2 border-gray-900 px-1.5 py-0.5 leading-none">
                  QRIS
                </span>
                <span className="text-[13.5px] font-medium text-gray-900">
                  QRIS
                </span>
              </div>
              <ChevronRight size={18} className="text-gray-700" />
            </button>
          </div>

          <div>
            <h2 className="text-[13.5px] font-bold text-gray-900 mb-2.5">
              Transfer Bank
            </h2>
            <div className="space-y-2.5">
              {BANK_OPTIONS.map((bank) => (
                <button
                  key={bank.id}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(bank.name);
                    setStep('konfirmasi');
                  }}
                  className="w-full bg-white hover:bg-gray-50 rounded-2xl px-4 py-3.5 shadow-2xs border border-gray-100 flex items-center justify-between transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`${bank.color} text-[14px] font-black italic tracking-tight min-w-[64px] text-left`}
                    >
                      {bank.label}
                    </span>
                    <span className="text-[13.5px] font-medium text-gray-900">
                      {bank.name}
                    </span>
                  </div>
                  <ChevronRight size={18} className="text-gray-700" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'pembayaran') {
    const isBypassPaid =
      Boolean(checkoutResult?.payment_bypassed) ||
      String(checkoutResult?.status || '').toUpperCase() === 'PAID';
    const isQris = paymentMethod === 'QRIS';
    const selectedBank = BANK_OPTIONS.find((b) => b.name === paymentMethod);

    if (isBypassPaid) {
      return (
        <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-md mx-auto px-4 h-14 flex items-center gap-3">
              <h1 className="text-[16px] font-bold text-gray-900">
                Pembayaran Berhasil
              </h1>
            </div>
          </header>

          <div className="flex-1 max-w-md w-full mx-auto px-4 py-6 flex flex-col justify-between">
            <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-gray-100 p-6 space-y-5">
              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 rounded-full bg-[#E8F8EE] text-[#16A34A] flex items-center justify-center mb-3">
                  <Check size={32} strokeWidth={2.5} />
                </div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10.5px] font-semibold mb-2">
                  Mode Simulasi Pembayaran (Dev Bypass)
                </span>
                <h2 className="text-[17px] font-bold text-gray-900">
                  Polis Berhasil Diterbitkan
                </h2>
                <p className="text-[12.5px] text-gray-500 mt-1">
                  Transaksi tercatat lunas secara simulasi dan polis Anda sudah
                  aktif.
                </p>
              </div>

              <div className="pt-4 border-t border-gray-100 space-y-2.5 text-[12.5px]">
                <Row
                  label="Nomor Polis"
                  value={checkoutResult?.policy_number || '-'}
                />
                <Row
                  label="Kode Transaksi"
                  value={checkoutResult?.transaction_code || '-'}
                />
                <Row label="Produk" value={productName} />
                <Row
                  label="Metode Pembayaran"
                  value={checkoutResult?.payment_method || paymentMethod}
                />
                <Row
                  label="Status Polis"
                  value={
                    checkoutResult?.policy_status === 'ACTIVE'
                      ? 'Aktif'
                      : checkoutResult?.policy_status || 'Aktif'
                  }
                />
                <Row
                  label="Total Pembayaran"
                  value={formatRupiah(totalPayment)}
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-6 pb-2">
              <button
                type="button"
                onClick={() => router.push('/profil/polis')}
                className="w-full h-[46px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] transition cursor-pointer"
              >
                Lihat Polis Saya
              </button>
              <button
                type="button"
                onClick={() => router.push('/transaksi')}
                className="w-full h-[44px] rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-gray-800 font-semibold text-[13.5px] transition cursor-pointer"
              >
                Lihat Transaksi Saya
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-md mx-auto px-4 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep('konfirmasi')}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              {isQris ? 'QRIS' : 'Transfer Bank'}
            </h1>
          </div>
        </header>

        <div className="flex-1 max-w-md w-full mx-auto px-4 py-5 flex flex-col justify-between">
          <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-gray-100">
            <div
              className="text-white text-center py-3.5 px-4"
              style={{
                background:
                  'linear-gradient(180deg, #C81462 0%, #E11B6D 100%)',
              }}
            >
              <p className="text-[11.5px] text-white/95">
                Selesaikan Pembayaran Sebelum
              </p>
              <p className="text-[14px] font-bold mt-1">{expiredAtText}</p>
            </div>

            {isQris ? (
              <div className="p-5 flex flex-col items-center text-center">
                <p className="text-[11px] text-gray-400 mb-2">
                  Kode Transaksi: {checkoutResult?.transaction_code || '-'}
                </p>
                <h2 className="text-[15.5px] font-bold text-gray-900 mb-4">
                  SignalProtect.id
                </h2>
                <div className="w-56 h-56 p-3 rounded-xl border border-gray-200 flex items-center justify-center mb-5 bg-gray-50 text-[11px] text-gray-600 break-all">
                  {checkoutResult?.qris_payload || 'QRIS siap dibayar'}
                </div>
                <p className="text-[12px] text-gray-500">Total Pembayaran</p>
                <p className="text-[19px] font-bold text-gray-900 mt-1">
                  {formatRupiah(totalPayment)}
                </p>
              </div>
            ) : (
              <div className="px-5 py-6">
                <div className="flex flex-col items-center text-center pb-5 border-b border-gray-100">
                  <p className="text-[11px] text-gray-400 mb-1">
                    Kode Transaksi: {checkoutResult?.transaction_code || '-'}
                  </p>
                  <p className="text-[12.5px] font-medium text-gray-800 mb-2">
                    Nomor Virtual Account
                  </p>
                  <p className="text-[18px] font-bold text-gray-900 tracking-wide mb-3">
                    {vaNumber || '-'}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyVa}
                    className="inline-flex items-center gap-1.5 bg-[#FCEBF3] hover:bg-[#f9dce9] text-[#D81B60] text-[12px] font-semibold px-3.5 py-1.5 rounded-lg transition cursor-pointer"
                  >
                    {copiedVa ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedVa ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>

                <div className="py-4 border-b border-gray-100 flex items-center justify-between">
                  <div>
                    <p className="text-[12px] text-gray-600">Transfer Bank</p>
                    <p className="text-[15.5px] font-bold text-gray-900 mt-1">
                      {paymentMethod}
                    </p>
                  </div>
                  {selectedBank && (
                    <span
                      className={`${selectedBank.color} text-[18px] font-black italic tracking-tight`}
                    >
                      {selectedBank.label}
                    </span>
                  )}
                </div>

                <div className="pt-4">
                  <p className="text-[12px] text-gray-600">Total Tagihan</p>
                  <p className="text-[17.5px] font-bold text-gray-900 mt-1">
                    {formatRupiah(totalPayment)}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-6 pb-2">
            <button
              type="button"
              onClick={() => router.push('/transaksi')}
              className="w-full h-[46px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] transition cursor-pointer"
            >
              Lihat Transaksi Saya
            </button>
          </div>
        </div>
      </div>
    );
  }

  const canProceed = agreed && paymentMethod !== '' && !submittingCheckout;

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between">
      <div>
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep('ahli_waris')}
              className="p-1 -ml-1 text-gray-800 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Konfirmasi Pembelian Asuransi
            </h1>
          </div>
        </header>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3.5">
          {checkoutError && (
            <div className="rounded-xl bg-[#FDECEC] border border-[#F9C6C6] px-4 py-3 text-[12.5px] text-[#D92D20]">
              {checkoutError}
            </div>
          )}

          <div
            className="rounded-2xl p-4 text-white flex items-center justify-between gap-3 shadow-xs"
            style={{
              background:
                'linear-gradient(135deg, #830958 0%, #B81260 100%)',
            }}
          >
            <div className="flex items-center gap-3">
              <div className="bg-white rounded-xl p-2 w-14 h-11 flex items-center justify-center shrink-0">
                {productLogo ? (
                  <img
                    src={productLogo}
                    alt={productName}
                    className="max-h-8 object-contain"
                  />
                ) : (
                  <span
                    className="inline-flex h-8 w-10 items-center justify-center rounded-md text-[10px] font-extrabold text-white"
                    style={{ backgroundColor: product?.logoColor || '#0284C7' }}
                  >
                    {productProvider.slice(0, 2).toUpperCase() || 'AS'}
                  </span>
                )}
              </div>
              <div>
                <h2 className="text-[15px] font-bold">{productName}</h2>
                <p className="text-[13px] font-medium text-white/95 mt-0.5">
                  {productPrice > 0
                    ? formatRupiah(productPrice)
                    : 'Sesuai Polis'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setStep('detail_polis')}
              className="bg-white hover:bg-gray-50 text-[#D81B60] text-[11.5px] font-semibold px-3 py-1.5 rounded-lg transition shrink-0 cursor-pointer"
            >
              Detail Polis
            </button>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
            <h3 className="text-[13.5px] font-bold text-gray-900 mb-3">
              Rincian Pembelian
            </h3>
            <div className="space-y-2.5 text-[12.5px]">
              <Row label="Nama Produk" value={productName} />
              <Row label="Kategori Asuransi" value="Kecelakaan" />
              <Row label="Periode Perlindungan" value={productPeriod} />
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
            <h3 className="text-[13.5px] font-bold text-gray-900 mb-3">
              Rincian Pembayaran
            </h3>
            <div className="space-y-2.5 text-[12.5px]">
              <div className="grid grid-cols-[1fr_auto_85px] items-center">
                <span className="text-gray-500">Total Premi</span>
                <span className="text-gray-400">Rp</span>
                <span className="font-semibold text-gray-900 text-right">
                  {formatNumberOnly(productPrice)}
                </span>
              </div>

              <div className="grid grid-cols-[1fr_auto_85px] items-center pb-3 border-b border-gray-100">
                <span className="text-gray-500">Biaya Platform</span>
                <span className="text-gray-400">Rp</span>
                <span className="font-semibold text-gray-900 text-right">
                  {formatNumberOnly(platformFee)}
                </span>
              </div>

              <div className="grid grid-cols-[1fr_auto_85px] items-center pt-1 text-[13.5px]">
                <span className="font-bold text-gray-900">
                  Total Pembayaran
                </span>
                <span className="text-gray-400 text-[12.5px]">Rp</span>
                <span className="font-bold text-gray-900 text-right">
                  {formatNumberOnly(totalPayment)}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
            <h3 className="text-[13.5px] font-bold text-gray-900 mb-2.5">
              Syarat dan Ketentuan
            </h3>
            <label
              onClick={() => {
                if (!hasReadTerms) setTermsModalOpen(true);
              }}
              className="flex items-start gap-3 text-[12px] text-gray-800 leading-relaxed cursor-pointer"
            >
              <input
                type="checkbox"
                checked={agreed}
                disabled={!hasReadTerms}
                onChange={(e) => setAgreed(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-gray-300 accent-[#F5A623] shrink-0 disabled:opacity-50 cursor-pointer"
              />
              <span>
                Saya telah membaca, memahami, dan menyetujui semua{' '}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setTermsModalOpen(true);
                  }}
                  className="text-[#F5A623] font-semibold underline cursor-pointer"
                >
                  Syarat dan Ketentuan Produk
                </button>{' '}
                yang berlaku.
              </span>
            </label>
            {!hasReadTerms && (
              <p className="text-[11px] text-gray-400 mt-1.5">
                Klik &ldquo;Syarat dan Ketentuan Produk&rdquo; untuk membaca
                sebelum mencentang.
              </p>
            )}
          </div>
        </div>
      </div>

      {termsModalOpen && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <h4 className="text-[15px] font-bold text-gray-900">
                Syarat dan Ketentuan Produk
              </h4>
              <button
                type="button"
                onClick={() => setTermsModalOpen(false)}
                className="text-sm text-gray-500 hover:text-gray-900 cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto text-[12.5px] text-gray-700 space-y-2 whitespace-pre-line leading-relaxed">
              {product?.terms && product.terms.length > 0
                ? product.terms.join('\n')
                : 'Polis aktif setelah pembayaran premi terverifikasi sesuai ketentuan produk.'}
            </div>
            <button
              type="button"
              onClick={() => {
                setHasReadTerms(true);
                setAgreed(true);
                setTermsModalOpen(false);
              }}
              className="w-full h-[44px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] cursor-pointer"
            >
              Saya Sudah Membaca &amp; Menyetujui
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-t-3xl shadow-[0_-6px_24px_rgba(0,0,0,0.06)] px-4 md:px-6 pt-4 pb-6 mt-8">
        <div className="max-w-3xl mx-auto space-y-4">
          <button
            type="button"
            onClick={() => setStep('pilih_metode')}
            className="w-full bg-[#FCEBF3] hover:bg-[#f9dce9] rounded-2xl px-4 py-3 flex items-center justify-between text-left transition cursor-pointer"
          >
            <div>
              <p className="text-[12.5px] font-bold text-gray-900">
                Bayar dengan
              </p>
              <p
                className={`text-[12px] mt-0.5 ${
                  paymentMethod
                    ? 'font-medium text-gray-800'
                    : 'text-gray-400'
                }`}
              >
                {paymentMethod || 'Pilih metode pembayaran'}
              </p>
            </div>
            <span className="w-8 h-8 rounded-lg bg-[#D81B60] text-white flex items-center justify-center shrink-0">
              <ChevronRight size={18} />
            </span>
          </button>

          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[12px] text-gray-700">Total Pembayaran</p>
              <p className="text-[16px] font-bold text-gray-900 mt-0.5">
                {formatRupiah(totalPayment)}
              </p>
            </div>

            <button
              type="button"
              disabled={!canProceed}
              onClick={handleProceedPayment}
              className={`px-8 h-[46px] rounded-xl text-[14px] font-semibold text-white transition cursor-pointer ${
                canProceed
                  ? 'bg-[#F5A623] hover:bg-[#e59819]'
                  : 'bg-gray-300 cursor-not-allowed'
              }`}
            >
              {submittingCheckout ? 'Memproses...' : 'Lanjut Bayar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function AccordionCard({
  title,
  isOpen,
  onToggle,
  children,
}: {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl shadow-2xs border border-gray-100 overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-4 py-3.5 flex items-center justify-between text-left cursor-pointer"
      >
        <span className="text-[13.5px] font-bold text-gray-900">{title}</span>
        {isOpen ? (
          <ChevronUp size={18} className="text-gray-700" />
        ) : (
          <ChevronDown size={18} className="text-gray-700" />
        )}
      </button>
      {isOpen && (
        <div className="px-4 pb-4 pt-2 border-t border-gray-100 space-y-2.5 text-[12.5px]">
          {children}
        </div>
      )}
    </div>
  );
}

function FloatingInput({
  label,
  value,
  onChange,
  type = 'text',
  inputMode,
  maxLength,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  type?: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  maxLength?: number;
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
        maxLength={maxLength}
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
  error,
  searchable = false,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
  required?: boolean;
  error?: string;
  searchable?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const normalizedQuery = query.trim().toLowerCase();
  const filteredOptions =
    searchable && normalizedQuery
      ? options.filter((opt) => opt.toLowerCase().includes(normalizedQuery))
      : options;

  const handleOpen = () => {
    setIsOpen(true);
    if (searchable) setQuery('');
  };

  return (
    <div className="relative" ref={containerRef}>
      <div
        role="button"
        tabIndex={0}
        onClick={handleOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpen();
          }
        }}
        className={`w-full text-left bg-white rounded-xl px-4 h-[54px] border transition-all flex items-center justify-between cursor-pointer ${
          isOpen
            ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15'
            : error
            ? 'border-red-500'
            : 'border-gray-200 hover:border-gray-300'
        }`}
      >
        <div className="min-w-0 pr-2 flex-1">
          {searchable && isOpen ? (
            <>
              <span className="block text-[10.5px] text-gray-400 leading-none mb-1">
                {label}
                {required && <span className="text-[#D32F2F]">*</span>}
              </span>
              <input
                type="text"
                autoFocus
                value={query}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  value || `Ketik untuk mencari ${label.toLowerCase()}...`
                }
                className="w-full text-[13.5px] font-medium text-gray-900 placeholder:text-gray-400 bg-transparent focus:outline-none"
              />
            </>
          ) : value ? (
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
      </div>

      {error && (
        <p className="text-[11px] text-red-500 mt-1 px-1">{error}</p>
      )}

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.09)] border border-gray-100 py-1.5 z-40 max-h-56 overflow-y-auto">
          {filteredOptions.length === 0 ? (
            <div className="px-4 py-3 text-[12.5px] text-gray-400">
              Tidak ada {label.toLowerCase()} yang cocok di database
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = value === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    onChange(opt);
                    setQuery('');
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
            })
          )}
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-gray-600 shrink-0">{label}</span>
      <span className="font-semibold text-gray-900 text-right">{value}</span>
    </div>
  );
}

export default function BeliAsuransiKecelakaanPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <BeliAsuransiKecelakaanContent />
    </Suspense>
  );
}