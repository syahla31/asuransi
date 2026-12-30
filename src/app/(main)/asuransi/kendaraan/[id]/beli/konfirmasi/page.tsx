'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, ChevronDown, ChevronUp } from 'lucide-react';
import { VEHICLE_PRODUCTS, formatRupiah } from '@/lib/mockVehicleProducts';
import {
  BYPASS_VEHICLE_INSPECTION,
  submitVehicleCheckout,
  type VehicleCheckoutResult,
} from '@/lib/api';

const PURCHASE_DRAFT_STORAGE_KEY = 'sp_vehicle_purchase_draft';

interface StoredPurchaseDraft {
  draftCode?: string;
  productId?: string;
  planId?: string;
  planName?: string;
  productName?: string;
  providerName?: string;
  providerLogo?: string;
  coverageCategory?: string;
  basePremium?: number;
  periodLabel?: string;
  durationMultiplier?: number;
  selectedExtensions?: Array<{
    id: string;
    extension_name: string;
    selected_limit?: string;
    insured_count?: number;
    additional_premium?: number;
  }>;
  extensionsTotal?: number;
  totalPremium?: number;
  inspectionBypassed?: boolean;
  insured?: {
    full_name?: string;
    nik?: string;
    phone?: string;
    email?: string;
    birth_date?: string;
    gender?: string;
    province?: string;
    city?: string;
    district?: string;
    address_detail?: string;
  };
  vehicle?: {
    vehicle_type?: string;
    plate_code?: string;
    brand?: string;
    model?: string;
    variant?: string;
    year?: string;
    plate_number?: string;
    chassis_number?: string;
    engine_number?: string;
    usage_type?: string;
    condition_label?: string;
  };
  documents?: Array<{
    doc_key: string;
    object_key: string;
    file_url: string;
    captured_at?: string;
    uploaded_at?: string;
    latitude?: number | null;
    longitude?: number | null;
    location_text?: string;
    source?: string;
  }>;
  inspectionAreas?: Array<{
    slug: string;
    side_name?: string;
    duration_sec?: number;
    duration_label?: string;
    video_url?: string;
    captured_at?: string;
    uploaded_at?: string;
    latitude?: number | null;
    longitude?: number | null;
    location_text?: string;
    source?: string;
    has_customer_damage: boolean;
    panels: Array<{
      panel_name: string;
      notes: string;
      duration_label?: string;
      video_url?: string;
      photo_url?: string;
      captured_at?: string;
      uploaded_at?: string;
      latitude?: number | null;
      longitude?: number | null;
      location_text?: string;
      source?: string;
    }>;
  }>;
}

function KonfirmasiPermohonanKendaraanContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const productId = String(params?.id || '');
  const product =
    VEHICLE_PRODUCTS.find((p) => p.id === productId) || VEHICLE_PRODUCTS[0];

  const [step, setStep] = useState<'declaration' | 'summary' | 'detail_polis'>(
    'declaration'
  );
  const [agreed, setAgreed] = useState(false);
  const [modalState, setModalState] = useState<'none' | 'confirm' | 'success'>(
    'none'
  );
  const [draft, setDraft] = useState<StoredPurchaseDraft | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitResult, setSubmitResult] =
    useState<VehicleCheckoutResult | null>(null);

  useEffect(() => {
    // Re-hydrate sessionStorage & reset transient state whenever React <Activity>
    // re-activates under cacheComponents: true (or when productId changes).
    setModalState('none');
    setSubmitError('');
    setSubmitting(false);
    setSubmitResult(null);
    setStep('declaration');
    setAgreed(false);
    setOpenSections({
      info: true,
      perluasan: true,
      tertanggung: true,
      kendaraan: true,
    });

    try {
      const raw = sessionStorage.getItem(PURCHASE_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredPurchaseDraft;
        if (parsed && typeof parsed === 'object') {
          setDraft(parsed);
        } else {
          setDraft(null);
        }
      } else {
        setDraft(null);
      }
    } catch {
      setDraft(null);
    }

    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }

    return () => {
      setModalState('none');
      setSubmitError('');
    };
  }, [productId]);

  // Accordion state untuk layar Detail Polis
  const [openSections, setOpenSections] = useState({
    info: true,
    perluasan: true,
    tertanggung: true,
    kendaraan: true,
  });

  // Helper format tampilan teks rapi (tanpa mengubah data payload API)
  const formatPeriodLabel = (raw: string) =>
    raw
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b(\w)/g, (ch) => ch.toUpperCase());

  const formatAddressLines = (raw: string) => {
    const clean = raw
      .split(',')
      .map((s) => s.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    return clean.join(', ');
  };

  // Ambil data dari sessionStorage draft + query params sebelumnya
  const selectedPlanId = (
    draft?.planId ||
    searchParams.get('planId') ||
    ''
  ).trim();
  const selectedPlanName = (
    draft?.planName ||
    searchParams.get('planName') ||
    ''
  ).trim();
  const rawDisplayProductName = (draft?.productName || product.name || '').replace(/\s+/g, ' ').trim();
  const displayProductName =
    selectedPlanName &&
    !rawDisplayProductName.toLowerCase().endsWith(selectedPlanName.toLowerCase())
      ? `${rawDisplayProductName} - ${selectedPlanName}`
      : rawDisplayProductName;
  const displayCoverageBadge =
    draft?.coverageCategory || product.coverageBadge || 'Comprehensive';
  const displayLogo = draft?.providerLogo || product.logo;
  const totalPremi =
    Number(draft?.totalPremium) ||
    Number(searchParams.get('totalPremi')) ||
    product.price;
  const periode = formatPeriodLabel(
    draft?.periodLabel || searchParams.get('periode') || '1 Tahun'
  );
  const perluasanRaw = searchParams.get('perluasan');
  const perluasanList =
    draft?.selectedExtensions && draft.selectedExtensions.length > 0
      ? draft.selectedExtensions.map((e) => e.extension_name)
      : perluasanRaw
      ? perluasanRaw.split(',').filter(Boolean)
      : [];

  const namaTertanggung =
    draft?.insured?.full_name || searchParams.get('nama') || '-';
  const nik = draft?.insured?.nik || searchParams.get('nik') || '-';
  const telepon = draft?.insured?.phone || searchParams.get('telepon') || '-';
  const email = draft?.insured?.email || searchParams.get('email') || '-';
  const birthDate = draft?.insured?.birth_date || '-';
  const gender = draft?.insured?.gender || '-';
  const fullAddress =
    formatAddressLines(
      [
        draft?.insured?.address_detail,
        draft?.insured?.district,
        draft?.insured?.city,
        draft?.insured?.province,
      ]
        .filter(Boolean)
        .join(', ')
    ) || '-';

  const jenisKendaraan =
    draft?.vehicle?.vehicle_type || searchParams.get('jenis') || '-';
  const merkKendaraan =
    draft?.vehicle?.brand || searchParams.get('merk') || '-';
  const modelKendaraan =
    draft?.vehicle?.model || searchParams.get('model') || '-';
  const tipeKendaraan =
    draft?.vehicle?.variant || searchParams.get('tipe') || '-';
  const tahunKendaraan =
    draft?.vehicle?.year || searchParams.get('tahun') || '-';
  const platNomor =
    draft?.vehicle?.plate_number || searchParams.get('platNomor') || '-';
  const nomorRangka =
    draft?.vehicle?.chassis_number || searchParams.get('nomorRangka') || '-';
  const nomorMesin =
    draft?.vehicle?.engine_number || searchParams.get('nomorMesin') || '-';
  const usageType = draft?.vehicle?.usage_type || '-';
  const conditionLabel = draft?.vehicle?.condition_label || '-';

  const handleConfirmSubmit = async () => {
    if (submitting) return;
    setSubmitError('');

    const activeDraftCode =
      draft?.draftCode || searchParams.get('draftCode') || '';
    if (!activeDraftCode) {
      setSubmitError(
        'Kode draft permohonan tidak ditemukan. Silakan ulangi dari langkah unggah dokumen.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitVehicleCheckout({
        draft_code: activeDraftCode,
        product_id: draft?.productId || productId,
        plan_id: selectedPlanId || undefined,
        plan_name: selectedPlanName || displayCoverageBadge,
        period_label: periode,
        duration_multiplier: draft?.durationMultiplier || 1,
        agreed_terms: true,
        inspection_bypassed: Boolean(
          draft?.inspectionBypassed ||
            searchParams.get('inspectionBypassed') === '1' ||
            BYPASS_VEHICLE_INSPECTION
        ),
        extensions: (draft?.selectedExtensions || []).map((e) => ({
          id: e.id,
          extension_name: e.extension_name,
          selected_limit: e.selected_limit || '',
          insured_count: e.insured_count || 1,
        })),
        insured: {
          full_name: namaTertanggung === '-' ? '' : namaTertanggung,
          nik: nik === '-' ? '' : nik,
          phone: telepon === '-' ? '' : telepon,
          email: email === '-' ? '' : email,
          birth_date: birthDate === '-' ? '' : birthDate,
          gender: gender === '-' ? '' : gender,
          province: draft?.insured?.province || '',
          city: draft?.insured?.city || '',
          district: draft?.insured?.district || '',
          address_detail: draft?.insured?.address_detail || fullAddress,
        },
        vehicle: {
          vehicle_type: jenisKendaraan === '-' ? '' : jenisKendaraan,
          plate_code: draft?.vehicle?.plate_code || searchParams.get('plat') || '',
          brand: merkKendaraan === '-' ? '' : merkKendaraan,
          model: modelKendaraan === '-' ? '' : modelKendaraan,
          variant: tipeKendaraan === '-' ? '' : tipeKendaraan,
          year: tahunKendaraan === '-' ? '' : tahunKendaraan,
          plate_number: platNomor === '-' ? '' : platNomor,
          chassis_number: nomorRangka === '-' ? '' : nomorRangka,
          engine_number: nomorMesin === '-' ? '' : nomorMesin,
          usage_type: usageType === '-' ? '' : usageType,
          condition_label: conditionLabel === '-' ? '' : conditionLabel,
        },
        documents: draft?.documents || [],
        inspection_areas: draft?.inspectionAreas || [],
      });

      setSubmitResult(result);
      try {
        sessionStorage.removeItem(PURCHASE_DRAFT_STORAGE_KEY);
        sessionStorage.removeItem('sp_vehicle_draft');
      } catch {
        // ignore storage errors
      }
      setModalState('success');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengirim permohonan asuransi kendaraan. Silakan coba lagi.';
      setSubmitError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  /* ==========================================================================
   * LAYAR 3: DETAIL POLIS FULL-SCREEN (DETAIL POLIS.PNG)
   * ======================================================================== */
  if (step === 'detail_polis') {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col pb-10">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep('summary')}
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
          {/* 1. Informasi Polis */}
          <AccordionCard
            title="Informasi Polis"
            isOpen={openSections.info}
            onToggle={() =>
              setOpenSections((s) => ({ ...s, info: !s.info }))
            }
          >
            <Row label="Nama Produk" value={displayProductName} />
            {selectedPlanName && <Row label="Plan" value={selectedPlanName} />}
            <Row label="Tipe Asuransi" value="Kendaraan" />
            <Row label="Kategori" value={displayCoverageBadge} />
            <Row label="Periode Perlindungan" value={periode} />
            <Row label="Premi" value={formatRupiah(totalPremi)} />
          </AccordionCard>

          {/* 2. Perluasan Jaminan Asuransi */}
          <AccordionCard
            title="Perluasan Jaminan Asuransi"
            isOpen={openSections.perluasan}
            onToggle={() =>
              setOpenSections((s) => ({ ...s, perluasan: !s.perluasan }))
            }
          >
            <div className="space-y-2 text-[12.5px] text-gray-800">
              {perluasanList.length === 0 ? (
                <p className="text-gray-500">Tidak ada perluasan tambahan</p>
              ) : (
                perluasanList.map((item, idx) => <p key={idx}>{item}</p>)
              )}
            </div>
          </AccordionCard>

          {/* 3. Data Tertanggung */}
          <AccordionCard
            title="Data Tertanggung"
            isOpen={openSections.tertanggung}
            onToggle={() =>
              setOpenSections((s) => ({ ...s, tertanggung: !s.tertanggung }))
            }
          >
            <Row label="Nama Tertanggung" value={namaTertanggung} />
            <Row label="NIK e-KTP" value={nik} />
            <Row label="Nomor Telepon" value={telepon} />
            <Row label="Email" value={email} />
            <Row label="Tanggal Lahir" value={birthDate} />
            <Row label="Jenis Kelamin" value={gender} />
            <Row label="Alamat tempat tinggal" value={fullAddress} />
          </AccordionCard>

          {/* 4. Data Kendaraan */}
          <AccordionCard
            title="Data Kendaraan"
            isOpen={openSections.kendaraan}
            onToggle={() =>
              setOpenSections((s) => ({ ...s, kendaraan: !s.kendaraan }))
            }
          >
            <Row label="Jenis Kendaraan" value={jenisKendaraan} />
            <Row label="Merk Kendaraan" value={merkKendaraan} />
            <Row label="Model Kendaraan" value={modelKendaraan} />
            <Row label="Tipe Kendaraan" value={tipeKendaraan} />
            <Row label="Tahun Kendaraan" value={tahunKendaraan} />
            <Row label="Plat Nomor" value={platNomor} />
            <Row label="Nomor Rangka" value={nomorRangka} />
            <Row label="Nomor Mesin" value={nomorMesin} />
            <Row label="Jenis Penggunaan" value={usageType} />
            <Row label="Kondisi Kendaraan" value={conditionLabel} />
          </AccordionCard>
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * LAYAR 1: PERNYATAAN & SYARAT KETENTUAN (ISI FORM.PNG & ISI FORM-1.PNG)
   * ======================================================================== */
  if (step === 'declaration') {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center">
              <button
                type="button"
                onClick={() => router.back()}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3.5">
            <p className="text-[13.5px] font-medium text-gray-900">
              Yang bertanda-tangan dibawah ini, kami/saya :
            </p>

            {/* Kartu 4 Poin Pernyataan */}
            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <ol className="list-decimal pl-4 space-y-2 text-[12.5px] text-gray-800 leading-relaxed">
                <li>
                  Menyatakan bahwa keterangan tersebut di atas dan keterangan
                  tertulis lainnya dibuat dengan sejujurnya dan sesuai dengan
                  keadaan sebenarnya menurut pengetahuan kami/saya atau yang
                  seharusnya kami/saya ketahui.
                </li>
                <li>
                  Menyadari bahwa Surat Permohonan Asuransi Umum ini akan
                  digunakan sebagai dasar dan merupakan bagian yang tidak
                  terpisahkan dari polis yang akan diterbitkan, oleh karenanya
                  ketidakbenaran merupakan pelanggaran atau tidak terpenuhinya
                  kewajiban penyampaian fakta material. Pelanggaran tersebut
                  mengakibatkan ditolaknya setiap klaim yang diajukan.
                </li>
                <li>
                  Mengerti bahwa pertanggungan yang diminta ini baru berlaku
                  setelah mendapat persetujuan tertulis dari Penanggung.
                </li>
                <li>
                  Menyatakan bahwa telah mendapatkan penjelasan atas produk
                  yang dibeli dari pihak Penanggung dan telah memahami serta
                  menerima syarat dan ketentuan dari produk tersebut.
                </li>
              </ol>
            </div>

            {/* Kartu Checkbox Persetujuan */}
            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <label
                onClick={() => setAgreed((prev) => !prev)}
                className="flex items-start gap-3 cursor-pointer select-none"
              >
                <span
                  className={`w-5 h-5 mt-0.5 rounded flex items-center justify-center border transition shrink-0 ${
                    agreed
                      ? 'bg-[#F5A623] border-[#F5A623] text-white'
                      : 'bg-white border-gray-300'
                  }`}
                >
                  {agreed && <Check size={13} strokeWidth={3} />}
                </span>
                <span className="text-[12.5px] text-gray-800 leading-relaxed">
                  Saya telah membaca, memahami, dan menyetujui semua{' '}
                  <span className="text-[#F5A623] font-semibold">
                    Syarat dan Ketentuan
                  </span>{' '}
                  yang berlaku.
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Tombol Konfirmasi Bawah */}
        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-8 pb-6">
          <button
            type="button"
            disabled={!agreed}
            onClick={() => setStep('summary')}
            className={`w-full h-[48px] rounded-xl font-semibold text-[14.5px] text-white transition cursor-pointer ${
              agreed
                ? 'bg-[#F5A623] hover:bg-[#e59819]'
                : 'bg-[#D6D6D6] cursor-not-allowed'
            }`}
          >
            Konfirmasi
          </button>
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * LAYAR 2: KONFIRMASI PERMOHONAN ASURANSI KENDARAAN (KONFIRMASI.PNG)
   * ======================================================================== */
  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between">
      <div>
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep('declaration')}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Konfirmasi Permohonan Asuransi Kendaraan
            </h1>
          </div>
        </header>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-4">
          {/* Kartu Produk Amber / Warm Neutral + Tombol Detail Polis */}
          <div className="rounded-2xl p-4 bg-[#FFFBF2] border border-[#F5A623]/30 flex items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3 min-w-0">
              <div className="bg-white border border-gray-100 rounded-xl p-1.5 w-14 h-11 flex items-center justify-center shrink-0">
                {displayLogo ? (
                  <img
                    src={displayLogo}
                    alt={displayProductName}
                    className="max-h-7 max-w-full object-contain"
                  />
                ) : (
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-[#F5A623] text-[10px] font-extrabold text-white">
                    {(displayProductName || 'AS').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-[15px] font-bold text-gray-900 truncate">
                  {displayProductName}
                </h2>
                <p className="text-[13px] font-semibold text-[#C9820A] mt-0.5 tabular-nums">
                  {formatRupiah(totalPremi)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setStep('detail_polis')}
              className="bg-[#FFF6E5] hover:bg-[#ffefd1] text-[#C9820A] border border-[#F5A623]/35 text-[11.5px] font-semibold px-3 py-1.5 rounded-lg transition shrink-0 cursor-pointer"
            >
              Detail Polis
            </button>
          </div>

          {/* Kartu Rincian Pembelian */}
          <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
            <h3 className="text-[13.5px] font-bold text-gray-900 mb-3">
              Rincian Pembelian
            </h3>
            <div className="space-y-2.5 text-[12.5px]">
              <Row label="Nama Produk" value={displayProductName} />
              {selectedPlanName && <Row label="Plan" value={selectedPlanName} />}
              <Row label="Kategori Asuransi" value="Kendaraan" />
              <Row label="Jenis Pertanggungan" value={displayCoverageBadge} />
              <Row label="Premi" value={formatRupiah(totalPremi)} />
              <Row label="Periode Perlindungan" value={periode} />
            </div>
          </div>

          {/* Catatan Info Pembayaran Setelah Disetujui */}
          <div className="flex items-start gap-3 px-1">
            <span className="w-5 h-5 rounded-full bg-[#B71C1C] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
              i
            </span>
            <p className="text-[12.5px] text-gray-800 leading-relaxed">
              Proses pembayaran asuransi dilakukan setelah Permohonan Asuransi
              Kendaraan sudah disetujui oleh Pihak Asuransi.
            </p>
          </div>
        </div>
      </div>

      {/* Footer Tombol Kuning: Kirim Permohonan Asuransi */}
      <div className="bg-white border-t border-gray-100 px-4 md:px-6 py-4 mt-8 sticky bottom-0 z-30">
        <div className="max-w-3xl mx-auto">
          <button
            type="button"
            onClick={() => setModalState('confirm')}
            className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
          >
            Kirim Permohonan Asuransi
          </button>
        </div>
      </div>

      {/* ======================================================================
       * MODAL 1: KONFIRMASI KIRIM PERMOHONAN (KONFIRMASI-1.PNG)
       * ==================================================================== */}
      {modalState === 'confirm' && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#F5A623] bg-[#FFF6E5] flex items-center justify-center">
              <span className="text-[28px] font-bold text-[#C9820A] leading-none">
                i
              </span>
            </div>

            <h3 className="text-[16.5px] font-bold text-gray-900 mb-2.5">
              Kirim Permohonan Asuransi
            </h3>

            <p className="text-[12.5px] text-gray-700 leading-relaxed">
              Pastikan data/keterangan yang dilampirkan sudah sesuai dan benar.
            </p>
            <p className="text-[12.5px] text-gray-700 mt-3 mb-5">
              Lanjut kirim permohonan asuransi?
            </p>

            {submitError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11.5px] text-red-700 text-left">
                {submitError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setSubmitError('');
                  setModalState('none');
                }}
                className="h-[42px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[13.5px] transition cursor-pointer disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmSubmit}
                className="h-[42px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] transition cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {submitting ? 'Mengirim...' : 'Ya, Kirim'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================================
       * MODAL 2: PERMOHONAN ASURANSI TERKIRIM (KONFIRMASI-2.PNG)
       * ==================================================================== */}
      {modalState === 'success' && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#F5A623] bg-[#FFF6E5] flex items-center justify-center">
              <Check size={30} className="text-[#C9820A]" strokeWidth={2.8} />
            </div>

            <h3 className="text-[16.5px] font-bold text-gray-900 mb-2.5">
              Permohonan Asuransi Terkirim
            </h3>

            <p className="text-[12.5px] text-gray-700 leading-relaxed">
              Permohonan Asuransi Kendaraan Anda akan segera kami review dan
              proses.
            </p>
            <p className="text-[12.5px] text-gray-700 mt-3 mb-6">
              Lihat status permohonan asuransi di menu{' '}
              <span className="font-bold text-gray-900">Polis Saya</span>
            </p>

            <button
              type="button"
              onClick={() => router.push('/profil/polis')}
              className="px-6 h-[42px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[13.5px] transition cursor-pointer"
            >
              Lihat Polis Saya
            </button>
          </div>
        </div>
      )}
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-gray-500 shrink-0">{label}</span>
      <span className="font-semibold text-gray-900 text-right leading-relaxed break-words max-w-[65%]">
        {value}
      </span>
    </div>
  );
}

export default function KonfirmasiPermohonanKendaraanPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <KonfirmasiPermohonanKendaraanContent />
    </Suspense>
  );
}
