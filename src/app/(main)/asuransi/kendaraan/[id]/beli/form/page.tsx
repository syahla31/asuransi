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
import { VEHICLE_PRODUCTS, formatRupiah } from '@/lib/mockVehicleProducts';
import {
  BYPASS_VEHICLE_INSPECTION,
  dataUrlToFile,
  fetchParticipantProfile,
  getParticipantToken,
  uploadParticipantVehicleDocument,
  type VehicleDocUploadFolderKey,
} from '@/lib/api';
import { getOptionalGeoInfo } from '@/lib/imageWatermark';
import MediaStampOverlay, {
  type MediaStampMetadata,
} from '@/components/MediaStampOverlay';

function generateApplicationDraftCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `APP-${y}${m}${d}-${rand}`;
}

const DOC_UPLOAD_META: Record<
  DocKey,
  { folderKey: VehicleDocUploadFolderKey; label: string; apiDocKey: string }
> = {
  ktp: { folderKey: 'ktp', label: 'ktp', apiDocKey: 'app-ktp' },
  stnk: { folderKey: 'stnk', label: 'stnk', apiDocKey: 'app-stnk' },
  nomorRangka: { folderKey: 'vin', label: 'vin', apiDocKey: 'app-vin' },
  depan: { folderKey: 'front', label: 'front', apiDocKey: 'veh-front' },
  kanan: { folderKey: 'right', label: 'right', apiDocKey: 'veh-right' },
  belakang: { folderKey: 'rear', label: 'rear', apiDocKey: 'veh-rear' },
  kiri: { folderKey: 'left', label: 'left', apiDocKey: 'veh-left' },
};

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/+$/, '');

const PURCHASE_DRAFT_STORAGE_KEY = 'sp_vehicle_purchase_draft';

interface RegionOption {
  id: string;
  province_name?: string;
  city_name?: string;
  district_name?: string;
}

interface ExtensionLimitTier {
  limit: string;
  additional_premium: string;
}

interface CoverageExtensionItem {
  id: string;
  extension_type: string;
  extension_name: string;
  insurance_scope: string;
  premium_option: string;
  free_limit_amount: string;
  premium_calc_method: string;
  additional_premium_value: string;
  limit_tiers: ExtensionLimitTier[];
  insured_person_option: string;
  min_insured_person: string;
  max_insured_person: string;
  own_risk_option?: string;
  own_risk_calc_method?: string;
  own_risk_value?: string;
}

interface PeriodOptionItem {
  label: string;
  multiplier: number;
  premi?: number;
}

interface ExtensionSelectionState {
  selected: boolean;
  selectedLimit: string;
  insuredCount: number;
}

function resolveLogoSrc(raw: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (val.startsWith('/api/')) return `${API_BASE}${val}`;
  return val;
}

function isLogoImageUrl(raw: string): boolean {
  return (
    raw.startsWith('/') ||
    raw.startsWith('http://') ||
    raw.startsWith('https://') ||
    raw.startsWith('data:')
  );
}

function parseNumericFlexible(raw: string): number {
  const cleaned = String(raw || '')
    .trim()
    .replace(/rp/gi, '')
    .replace(/%/g, '')
    .replace(/\s+/g, '');
  if (!cleaned) return 0;
  // Format Indonesia: titik ribuan, koma desimal
  if (cleaned.includes(',') && cleaned.includes('.')) {
    return Number(cleaned.replace(/\./g, '').replace(',', '.')) || 0;
  }
  if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      return Number(cleaned.replace(',', '.')) || 0;
    }
    return Number(cleaned.replace(/,/g, '')) || 0;
  }
  if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    if (parts.length === 2 && parts[1].length <= 2) {
      return Number(cleaned) || 0;
    }
    return Number(cleaned.replace(/\./g, '')) || 0;
  }
  return Number(cleaned) || 0;
}

function isValidLimitLabel(raw: string): boolean {
  const clean = String(raw || '').trim();
  return clean !== '' && clean !== '-';
}

function getValidLimitTiers(ext: CoverageExtensionItem): ExtensionLimitTier[] {
  return (ext.limit_tiers || []).filter(
    (t) =>
      isValidLimitLabel(t?.limit) ||
      String(t?.additional_premium || '').trim() !== ''
  );
}

function getSelectableLimitTiers(
  ext: CoverageExtensionItem
): ExtensionLimitTier[] {
  return (ext.limit_tiers || []).filter((t) => isValidLimitLabel(t?.limit));
}

function isFreeExtensionOption(ext: CoverageExtensionItem): boolean {
  const optLower = (ext.premium_option || '').toLowerCase();
  return (
    optLower.includes('gratis') ||
    optLower.includes('free') ||
    optLower.includes('tanpa biaya')
  );
}

function calcExtensionPremium(
  ext: CoverageExtensionItem,
  sel: ExtensionSelectionState | undefined,
  marketPrice: number,
  basePremium: number
): number {
  if (!sel?.selected) return 0;
  const methodLower = (ext.premium_calc_method || '').toLowerCase();
  const isPercent =
    methodLower.includes('persen') ||
    methodLower.includes('percent') ||
    methodLower.includes('%');
  const percentBase = marketPrice > 0 ? marketPrice : basePremium;
  const validTiers = getValidLimitTiers(ext);

  let rawVal = '';
  let valueIsPercent = isPercent;

  if (validTiers.length > 0) {
    const chosenTier =
      (sel.selectedLimit
        ? validTiers.find((t) => t.limit === sel.selectedLimit)
        : undefined) || validTiers[0];
    rawVal =
      String(chosenTier?.additional_premium || '').trim() ||
      String(ext.additional_premium_value || '').trim();
    if (rawVal.includes('%')) valueIsPercent = true;
  } else {
    if (isFreeExtensionOption(ext)) {
      return 0;
    }
    rawVal = String(ext.additional_premium_value || '').trim();
    if (rawVal.includes('%')) valueIsPercent = true;
  }

  const num = parseNumericFlexible(rawVal);
  if (num <= 0) return 0;

  let amount = valueIsPercent ? Math.round((num / 100) * percentBase) : Math.round(num);
  const count = Math.max(1, sel.insuredCount || 1);
  if (
    count > 1 &&
    /orang|jiwa|penumpang|tertanggung/i.test(
      `${ext.premium_calc_method || ''} ${ext.insured_person_option || ''}`
    )
  ) {
    amount *= count;
  }
  return amount;
}

function hasInsuredCountDropdown(ext: CoverageExtensionItem): {
  enabled: boolean;
  min: number;
  max: number;
} {
  const opt = (ext.insured_person_option || '').toLowerCase().trim();
  const maxParsed = Number(String(ext.max_insured_person || '').replace(/\D/g, '')) || 0;
  const minParsed = Number(String(ext.min_insured_person || '').replace(/\D/g, '')) || 1;
  const disabledOpt =
    opt === '' || opt === 'tidak' || opt === 'no' || opt === 'none';
  if (disabledOpt && maxParsed <= 1) {
    return { enabled: false, min: 1, max: 1 };
  }
  const min = Math.max(1, minParsed);
  const max = Math.min(50, maxParsed >= min ? maxParsed : Math.max(min, 4));
  return { enabled: max >= min && (!disabledOpt || maxParsed > 1), min, max };
}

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

  const productId = String(params?.id || '');
  const product =
    VEHICLE_PRODUCTS.find((p) => p.id === productId) || VEHICLE_PRODUCTS[0];

  const [step, setStep] = useState<
    'perluasan' | 'tertanggung' | 'kendaraan' | 'dokumen'
  >('perluasan');

  // STEP 0: Perluasan Jaminan Asuransi (dinamis dari DB)
  const [extLoading, setExtLoading] = useState(true);
  const [extError, setExtError] = useState('');
  const [productNameDb, setProductNameDb] = useState('');
  const [planIdDb, setPlanIdDb] = useState('');
  const [planNameDb, setPlanNameDb] = useState('');
  const [providerNameDb, setProviderNameDb] = useState('');
  const [providerLogoDb, setProviderLogoDb] = useState('');
  const [providerLogoColorDb, setProviderLogoColorDb] = useState('#0284C7');
  const [providerLogoBroken, setProviderLogoBroken] = useState(false);
  const [coverageCategoryDb, setCoverageCategoryDb] = useState('');
  const [basePremiumDb, setBasePremiumDb] = useState(0);
  const [marketPriceDb, setMarketPriceDb] = useState(0);
  const [dbPeriodOptions, setDbPeriodOptions] = useState<PeriodOptionItem[]>(
    []
  );
  const [dbExtensions, setDbExtensions] = useState<CoverageExtensionItem[]>([]);
  const [selectedPeriodLabel, setSelectedPeriodLabel] = useState('1 Tahun');
  const [extSelections, setExtSelections] = useState<
    Record<string, ExtensionSelectionState>
  >({});

  // STEP 1: Data Diri Tertanggung (prefill otomatis dari profil DB, tetap editable)
  const [personalData, setPersonalData] = useState({
    nama: '',
    telepon: '',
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

  // State wilayah dinamis (cascading: Provinsi -> Kota/Kab -> Kecamatan)
  const [provinceOptions, setProvinceOptions] = useState<RegionOption[]>([]);
  const [cityOptions, setCityOptions] = useState<RegionOption[]>([]);
  const [districtOptions, setDistrictOptions] = useState<RegionOption[]>([]);
  const [selectedProvinceId, setSelectedProvinceId] = useState('');
  const [selectedCityId, setSelectedCityId] = useState('');
  const [loadingProvinces, setLoadingProvinces] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);

  useEffect(() => {
    if (step !== 'tertanggung' || !API_BASE) return;
    let active = true;
    setLoadingProvinces(true);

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
      })
      .finally(() => {
        if (active) setLoadingProvinces(false);
      });

    return () => {
      active = false;
    };
  }, [step]);

  useEffect(() => {
    if (!selectedProvinceId || !API_BASE) {
      setCityOptions([]);
      setDistrictOptions([]);
      return;
    }
    let active = true;
    setLoadingCities(true);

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
      })
      .finally(() => {
        if (active) setLoadingCities(false);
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
    setLoadingDistricts(true);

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
      })
      .finally(() => {
        if (active) setLoadingDistricts(false);
      });

    return () => {
      active = false;
    };
  }, [selectedCityId]);

  useEffect(() => {
    if (!getParticipantToken()) return;
    let active = true;

    fetchParticipantProfile()
      .then((prof) => {
        if (!active || !prof) return;
        const genderRaw = String(prof.gender || '').trim().toLowerCase();
        const normalizedGender =
          genderRaw === 'perempuan' || genderRaw === 'female'
            ? 'Perempuan'
            : genderRaw === 'laki-laki' ||
              genderRaw === 'laki laki' ||
              genderRaw === 'male'
            ? 'Laki-laki'
            : '';
        const cleanPhone = String(prof.phone_number || '').replace(/\D/g, '');
        const cleanNik = String(prof.nik_number || '').replace(/\D/g, '');
        const cleanBirth = String(prof.birth_date || '').trim().slice(0, 10);
        const cleanEmail = String(prof.email || '').trim();
        const cleanAddress = String(prof.address_detail || '').trim();
        const cleanName = String(prof.full_name || '').trim();

        setPersonalData((prev) => ({
          ...prev,
          nama: prev.nama || cleanName,
          telepon: prev.telepon || cleanPhone,
          nik: prev.nik || cleanNik,
          email: prev.email || cleanEmail,
          tanggalLahir: prev.tanggalLahir || cleanBirth,
          jenisKelamin: prev.jenisKelamin || normalizedGender,
          alamat: prev.alamat || cleanAddress,
        }));
      })
      .catch(() => {
        // Biarkan form tetap bisa diisi manual jika profil gagal dimuat
      });

    return () => {
      active = false;
    };
  }, []);

  // STEP 2: Data Kendaraan (6 field awal dari query pencarian / fallback sessionStorage)
  const [vehicleDetail, setVehicleDetail] = useState({
    jenis: searchParams.get('jenis') || '',
    plat: searchParams.get('plat') || '',
    merk: searchParams.get('merk') || '',
    model: searchParams.get('model') || '',
    tipe: searchParams.get('tipe') || '',
    tahun: searchParams.get('tahun') || '',
    platNomor: '',
    nomorRangka: '',
    nomorMesin: '',
    jenisPenggunaan: '',
    kondisiKendaraan: '',
  });

  useEffect(() => {
    let stored: Record<string, string> = {};
    try {
      const raw = sessionStorage.getItem('sp_vehicle_draft');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          stored = parsed as Record<string, string>;
        }
      }
    } catch {
      // ignore storage errors
    }
    const nextBase = {
      jenis: (searchParams.get('jenis') || stored.jenis || '').trim(),
      plat: (searchParams.get('plat') || stored.plat || '').trim().toUpperCase(),
      merk: (searchParams.get('merk') || stored.merk || '').trim(),
      model: (searchParams.get('model') || stored.model || '').trim(),
      tipe: (searchParams.get('tipe') || stored.tipe || '').trim(),
      tahun: (searchParams.get('tahun') || stored.tahun || '').trim(),
    };
    setVehicleDetail((prev) => ({
      ...prev,
      jenis: nextBase.jenis || prev.jenis,
      plat: nextBase.plat || prev.plat,
      merk: nextBase.merk || prev.merk,
      model: nextBase.model || prev.model,
      tipe: nextBase.tipe || prev.tipe,
      tahun: nextBase.tahun || prev.tahun,
    }));
    if (
      nextBase.jenis &&
      nextBase.plat &&
      nextBase.merk &&
      nextBase.model &&
      nextBase.tipe &&
      nextBase.tahun
    ) {
      try {
        sessionStorage.setItem('sp_vehicle_draft', JSON.stringify(nextBase));
      } catch {
        // ignore storage errors
      }
    }
  }, [searchParams]);

  // STEP 3: Dokumen Pendukung & Kamera Viewfinder
  const [draftCode, setDraftCode] = useState<string>('');
  const [docs, setDocs] = useState<Partial<Record<DocKey, string>>>({});
  const [docFiles, setDocFiles] = useState<Partial<Record<DocKey, File>>>({});
  const [docMeta, setDocMeta] = useState<
    Partial<Record<DocKey, MediaStampMetadata>>
  >({});
  const [uploadedDocs, setUploadedDocs] = useState<
    Partial<
      Record<
        DocKey,
        { object_key: string; file_url: string; preview: string }
      >
    >
  >({});
  const [uploadingDocs, setUploadingDocs] = useState(false);
  const [docsUploadError, setDocsUploadError] = useState('');
  const [cameraTarget, setCameraTarget] = useState<DocKey | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedMeta, setCapturedMeta] = useState<MediaStampMetadata | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cachedGeoRef = useRef<{
    fetchedAt: number;
    latitude: number | null;
    longitude: number | null;
    location_text?: string;
  } | null>(null);
  const pendingGeoRef = useRef<Promise<{
    latitude: number | null;
    longitude: number | null;
    location_text?: string;
  }> | null>(null);

  const resolveGeoCached = () => {
    const now = Date.now();
    if (cachedGeoRef.current && now - cachedGeoRef.current.fetchedAt < 120_000) {
      return Promise.resolve({
        latitude: cachedGeoRef.current.latitude,
        longitude: cachedGeoRef.current.longitude,
        location_text: cachedGeoRef.current.location_text,
      });
    }
    if (pendingGeoRef.current) return pendingGeoRef.current;

    const p = getOptionalGeoInfo(3500, 2500)
      .then((geo) => {
        const res = {
          latitude: geo.latitude,
          longitude: geo.longitude,
          location_text: geo.addressText || undefined,
        };
        if (geo.latitude !== null && geo.longitude !== null) {
          cachedGeoRef.current = { fetchedAt: Date.now(), ...res };
        }
        return res;
      })
      .catch(() => ({
        latitude: null,
        longitude: null,
        location_text: undefined,
      }))
      .finally(() => {
        pendingGeoRef.current = null;
      });

    pendingGeoRef.current = p;
    return p;
  };

  const ensureDraftCode = (): string => {
    if (draftCode) return draftCode;
    try {
      const raw = sessionStorage.getItem(PURCHASE_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          parsed.productId === productId &&
          typeof parsed.draftCode === 'string' &&
          parsed.draftCode.trim()
        ) {
          setDraftCode(parsed.draftCode.trim());
          return parsed.draftCode.trim();
        }
      }
    } catch {
      // ignore storage errors
    }
    const generated = generateApplicationDraftCode();
    setDraftCode(generated);
    return generated;
  };

  useEffect(() => {
    ensureDraftCode();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const captureMetadataAsync = async (
    source: 'camera' | 'gallery' | 'fallback',
    targetKey: DocKey
  ) => {
    const baseMeta: MediaStampMetadata = {
      captured_at: new Date().toISOString(),
      source,
    };
    setCapturedMeta(baseMeta);
    const geo = await resolveGeoCached();
    if (geo.latitude !== null && geo.longitude !== null) {
      const enriched: MediaStampMetadata = {
        ...baseMeta,
        latitude: geo.latitude,
        longitude: geo.longitude,
        location_text: geo.location_text,
      };
      setCapturedMeta((curr) =>
        curr && curr.captured_at === baseMeta.captured_at ? enriched : curr
      );
      setDocMeta((prev) =>
        prev[targetKey]?.captured_at === baseMeta.captured_at
          ? { ...prev, [targetKey]: enriched }
          : prev
      );
    }
  };

  const openCameraFor = (key: DocKey) => {
    setDocsUploadError('');
    setCameraTarget(key);
    setCapturedPreview(null);
    setCapturedFile(null);
    setCapturedMeta(null);
  };

  const handleShutter = () => {
    if (!cameraTarget) return;
    setCapturedFile(null);
    setCapturedPreview(
      generateMockPreviewSvg(DOC_META[cameraTarget].sampleLabel, cameraTarget)
    );
    void captureMetadataAsync('fallback', cameraTarget);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !cameraTarget) return;
    setCapturedFile(file);
    void captureMetadataAsync('gallery', cameraTarget);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCapturedPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSavePhoto = () => {
    if (!cameraTarget || !capturedPreview) return;
    setDocs((prev) => ({ ...prev, [cameraTarget]: capturedPreview }));
    if (capturedFile) {
      setDocFiles((prev) => ({ ...prev, [cameraTarget]: capturedFile }));
    } else {
      setDocFiles((prev) => {
        const next = { ...prev };
        delete next[cameraTarget];
        return next;
      });
    }
    if (capturedMeta) {
      setDocMeta((prev) => ({ ...prev, [cameraTarget]: capturedMeta }));
    }
    setUploadedDocs((prev) => {
      const next = { ...prev };
      delete next[cameraTarget];
      return next;
    });
    setCameraTarget(null);
    setCapturedPreview(null);
    setCapturedFile(null);
    setCapturedMeta(null);
  };

  const handleBack = () => {
    if (step === 'dokumen') setStep('kendaraan');
    else if (step === 'kendaraan') setStep('tertanggung');
    else if (step === 'tertanggung') setStep('perluasan');
    else router.back();
  };

  useEffect(() => {
    if (!productId || !API_BASE) return;
    let active = true;
    setExtLoading(true);
    setExtError('');

    // Resolve planId / planName dari query string (fallback draft untuk produk sama)
    let savedDraftForPlan: Record<string, unknown> | null = null;
    try {
      const raw = sessionStorage.getItem(PURCHASE_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.productId === productId) {
          savedDraftForPlan = parsed;
        }
      }
    } catch {
      // ignore
    }
    const qPlanId = (
      searchParams.get('planId') ||
      (typeof savedDraftForPlan?.planId === 'string'
        ? savedDraftForPlan.planId
        : '')
    ).trim();
    const qPlanName = (
      searchParams.get('planName') ||
      (typeof savedDraftForPlan?.planName === 'string'
        ? savedDraftForPlan.planName
        : '')
    ).trim();

    const qs = new URLSearchParams();
    if (vehicleDetail.merk) qs.set('merk', vehicleDetail.merk);
    if (vehicleDetail.model) qs.set('model', vehicleDetail.model);
    if (vehicleDetail.tipe) qs.set('tipe', vehicleDetail.tipe);
    if (vehicleDetail.tahun) qs.set('tahun', vehicleDetail.tahun);
    if (qPlanId) qs.set('plan_id', qPlanId);
    if (qPlanName) qs.set('plan_name', qPlanName);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';

    fetch(
      `${API_BASE}/api/v1/vehicles/products/${encodeURIComponent(
        productId
      )}/extensions${suffix}`,
      { cache: 'no-store' }
    )
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const prod = payload?.data?.product || {};
        const exts: CoverageExtensionItem[] = Array.isArray(
          payload?.data?.extensions
        )
          ? (payload.data.extensions as CoverageExtensionItem[]).map((ext) => ({
              ...ext,
              limit_tiers: getValidLimitTiers(ext).map((t) => ({
                limit: isValidLimitLabel(t.limit) ? String(t.limit).trim() : '',
                additional_premium: String(t.additional_premium || '').trim(),
              })),
            }))
          : [];

        setProductNameDb(String(prod.name || ''));
        setPlanIdDb(String(prod.plan_id || qPlanId || ''));
        setPlanNameDb(String(prod.plan_name || qPlanName || ''));
        setProviderNameDb(String(prod.provider_name || ''));
        setCoverageCategoryDb(String(prod.coverage_category || ''));
        setBasePremiumDb(Number(prod.base_premium || 0));
        setMarketPriceDb(Number(prod.market_price || 0));
        setDbExtensions(exts);

        const directLogo = resolveLogoSrc(
          String(prod.logo_url || prod.logo || '')
        );
        const directColor = String(
          prod.logo_color || prod.logoColor || ''
        ).trim();
        if (directColor) setProviderLogoColorDb(directColor);
        if (directLogo) {
          setProviderLogoBroken(false);
          setProviderLogoDb(directLogo);
        } else {
          fetch(`${API_BASE}/api/v1/vehicles/products`, { cache: 'no-store' })
            .then((r) => (r.ok ? r.json() : Promise.reject()))
            .then((listPayload) => {
              if (!active) return;
              const rows = Array.isArray(listPayload?.data)
                ? listPayload.data
                : [];
              const match = rows.find(
                (row: Record<string, unknown>) =>
                  String(row?.productId || row?.id || '') === productId
              );
              if (!match) return;
              const fallbackLogo = resolveLogoSrc(
                String(match.logo_url || match.logo || '')
              );
              const fallbackColor = String(
                match.logoColor || match.logo_color || ''
              ).trim();
              if (fallbackColor) setProviderLogoColorDb(fallbackColor);
              if (fallbackLogo) {
                setProviderLogoBroken(false);
                setProviderLogoDb(fallbackLogo);
              }
            })
            .catch(() => {
              // ignore: fallback to provider initials badge
            });
        }

        const apiPeriods: PeriodOptionItem[] = Array.isArray(
          prod.period_options
        )
          ? prod.period_options
              .map((p: Record<string, unknown>) => ({
                label: String(p.label || '').trim(),
                multiplier: Number(p.multiplier || 1) || 1,
                premi: Number(p.premi || 0),
              }))
              .filter((p: PeriodOptionItem) => Boolean(p.label))
          : [];

        setDbPeriodOptions(apiPeriods);

        // Hydrate pilihan sebelumnya dari sessionStorage (jika produk sama)
        let savedDraft: Record<string, unknown> | null = null;
        try {
          const raw = sessionStorage.getItem(PURCHASE_DRAFT_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.productId === productId) {
              savedDraft = parsed;
            }
          }
        } catch {
          // ignore
        }

        if (savedDraft && typeof savedDraft.periodLabel === 'string') {
          setSelectedPeriodLabel(savedDraft.periodLabel);
        } else if (apiPeriods.length > 0) {
          setSelectedPeriodLabel(apiPeriods[0].label);
        } else if (prod.period_label) {
          setSelectedPeriodLabel(String(prod.period_label));
        }

        if (savedDraft && Array.isArray(savedDraft.selectedExtensions)) {
          const hydratedMap: Record<string, ExtensionSelectionState> = {};
          for (const se of savedDraft.selectedExtensions as Array<{
            id?: string;
            selected_limit?: string;
            insured_count?: number;
          }>) {
            if (!se?.id) continue;
            const matchedExt = exts.find((e) => e.id === se.id);
            const selectable = matchedExt
              ? getSelectableLimitTiers(matchedExt)
              : [];
            const savedLimit = String(se.selected_limit || '').trim();
            const sanitizedLimit = selectable.some(
              (t) => t.limit === savedLimit
            )
              ? savedLimit
              : selectable[0]?.limit || '';
            hydratedMap[se.id] = {
              selected: true,
              selectedLimit: sanitizedLimit,
              insuredCount: Number(se.insured_count || 1) || 1,
            };
          }
          setExtSelections(hydratedMap);
        }
      })
      .catch(() => {
        if (!active) return;
        setExtError('Gagal memuat opsi perluasan jaminan dari server.');
        setDbExtensions([]);
      })
      .finally(() => {
        if (active) setExtLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    productId,
    searchParams,
    vehicleDetail.merk,
    vehicleDetail.model,
    vehicleDetail.tipe,
    vehicleDetail.tahun,
  ]);

  const effectivePeriodOptions: PeriodOptionItem[] =
    dbPeriodOptions.length > 1
      ? dbPeriodOptions
      : [
          {
            label: dbPeriodOptions[0]?.label || '1 Tahun',
            multiplier: 1,
            premi: basePremiumDb,
          },
          { label: '2 Tahun', multiplier: 2, premi: basePremiumDb * 2 },
          { label: '3 Tahun', multiplier: 3, premi: basePremiumDb * 3 },
        ];

  const activePeriodOption =
    effectivePeriodOptions.find((p) => p.label === selectedPeriodLabel) ||
    effectivePeriodOptions[0] || { label: '1 Tahun', multiplier: 1 };

  const basePremiumForSelectedPeriod =
    dbPeriodOptions.length > 1 && (activePeriodOption.premi || 0) > 0
      ? activePeriodOption.premi || 0
      : basePremiumDb;

  const selectedExtensionDetails = dbExtensions
    .filter((ext) => Boolean(extSelections[ext.id]?.selected))
    .map((ext) => {
      const sel = extSelections[ext.id];
      const additionalPremium = calcExtensionPremium(
        ext,
        sel,
        marketPriceDb,
        basePremiumForSelectedPeriod
      );
      const selectableTiers = getSelectableLimitTiers(ext);
      const validSelectedLimit = selectableTiers.some(
        (t) => t.limit === sel?.selectedLimit
      )
        ? sel?.selectedLimit || ''
        : selectableTiers[0]?.limit || '';
      return {
        id: ext.id,
        extension_name: ext.extension_name,
        extension_type: ext.extension_type,
        selected_limit: validSelectedLimit,
        insured_count: sel?.insuredCount || 1,
        additional_premium: additionalPremium,
      };
    });

  const extensionsTotal = selectedExtensionDetails.reduce(
    (sum, item) => sum + item.additional_premium,
    0
  );
  const periodMultiplier =
    dbPeriodOptions.length > 1 ? 1 : Math.max(1, activePeriodOption.multiplier);
  const totalPremium =
    (basePremiumForSelectedPeriod + extensionsTotal) * periodMultiplier;

  const persistPurchaseDraft = (override?: {
    draftCode?: string;
    documents?: Array<
      {
        doc_key: string;
        object_key: string;
        file_url: string;
      } & MediaStampMetadata
    >;
  }) => {
    try {
      const activeDraftCode = override?.draftCode || ensureDraftCode();
      const rawPrev = sessionStorage.getItem(PURCHASE_DRAFT_STORAGE_KEY);
      const prevParsed = rawPrev ? JSON.parse(rawPrev) : {};
      const prevForSameProduct =
        prevParsed && prevParsed.productId === productId ? prevParsed : {};

      const serializedDocs =
        override?.documents ??
        (Object.keys(uploadedDocs) as DocKey[])
          .filter((k) => uploadedDocs[k]?.object_key)
          .map((k) => ({
            doc_key: DOC_UPLOAD_META[k].apiDocKey,
            object_key: uploadedDocs[k]!.object_key,
            file_url: uploadedDocs[k]!.file_url,
            ...(docMeta[k] || {}),
          }));

      sessionStorage.setItem(
        PURCHASE_DRAFT_STORAGE_KEY,
        JSON.stringify({
          ...prevForSameProduct,
          draftCode: activeDraftCode,
          productId,
          planId: planIdDb || searchParams.get('planId') || '',
          planName: planNameDb || searchParams.get('planName') || '',
          productName: productNameDb || product.name,
          providerName: providerNameDb || product.provider,
          providerLogo: providerLogoDb || '',
          coverageCategory: coverageCategoryDb || product.coverageBadge,
          basePremium: basePremiumForSelectedPeriod,
          periodLabel: activePeriodOption.label,
          durationMultiplier: periodMultiplier,
          selectedExtensions: selectedExtensionDetails,
          extensionsTotal,
          totalPremium,
          insured: {
            full_name: personalData.nama,
            nik: personalData.nik,
            phone: personalData.telepon,
            email: personalData.email,
            birth_date: personalData.tanggalLahir,
            gender: personalData.jenisKelamin,
            province: personalData.provinsi,
            city: personalData.kota,
            district: personalData.kecamatan,
            address_detail: personalData.alamat,
          },
          vehicle: {
            vehicle_type: vehicleDetail.jenis,
            plate_code: vehicleDetail.plat,
            brand: vehicleDetail.merk,
            model: vehicleDetail.model,
            variant: vehicleDetail.tipe,
            year: vehicleDetail.tahun,
            plate_number: vehicleDetail.platNomor,
            chassis_number: vehicleDetail.nomorRangka,
            engine_number: vehicleDetail.nomorMesin,
            usage_type: vehicleDetail.jenisPenggunaan,
            condition_label: vehicleDetail.kondisiKendaraan,
          },
          documents: serializedDocs,
        })
      );
    } catch {
      // ignore storage errors
    }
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
            <div className="relative w-full max-w-md rounded-2xl overflow-hidden bg-white shadow-xl">
              <img
                src={capturedPreview}
                alt={meta.headerTitle}
                className="w-full h-56 object-cover"
              />
              <MediaStampOverlay metadata={capturedMeta} compact />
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
   * STEP 0: PERLUASAN JAMINAN ASURANSI
   * ======================================================================== */
  if (step === 'perluasan') {
    const periodSuffix =
      activePeriodOption.label.trim().replace(/^1\s+/i, '') ||
      activePeriodOption.label;

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col pb-28">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-13 flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Perluasan Jaminan Asuransi
            </h1>
          </div>
        </header>

        {/* Compact Product Header Bar langsung di bawah top bar */}
        <div className="bg-white border-b border-gray-100">
          <div className="max-w-3xl mx-auto px-4 md:px-6 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-11 h-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                {providerLogoDb &&
                isLogoImageUrl(providerLogoDb) &&
                !providerLogoBroken ? (
                  <img
                    src={providerLogoDb}
                    alt={providerNameDb || product.provider}
                    onError={() => setProviderLogoBroken(true)}
                    className="max-h-7 max-w-full object-contain"
                  />
                ) : (
                  <span
                    className="inline-flex h-6.5 w-6.5 items-center justify-center rounded-md text-[10px] font-extrabold text-white"
                    style={{ backgroundColor: providerLogoColorDb || '#0284C7' }}
                  >
                    {(providerNameDb || product.provider || 'AS')
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((w) => w[0]?.toUpperCase() || '')
                      .join('') || 'AS'}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <h2 className="text-[13.5px] font-bold text-gray-900 truncate leading-snug">
                  {(() => {
                    const base = (productNameDb || product.name).trim();
                    const plan = (planNameDb || searchParams.get('planName') || '').trim();
                    if (!plan) return base;
                    return base.toLowerCase().endsWith(plan.toLowerCase())
                      ? base
                      : `${base} - ${plan}`;
                  })()}
                </h2>
                <p className="text-[11px] text-gray-500 truncate">
                  {[providerNameDb, coverageCategoryDb]
                    .filter(Boolean)
                    .join(' • ') || 'Asuransi Kendaraan'}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] text-gray-500 leading-none">
                Premi Dasar
              </p>
              <p className="text-[13px] font-bold text-gray-900 mt-0.5 tabular-nums">
                {basePremiumForSelectedPeriod > 0
                  ? formatRupiah(basePremiumForSelectedPeriod)
                  : 'Sesuai Polis'}
              </p>
            </div>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-3">
          {/* Satu kartu putih terpadu: Daftar Perluasan + Lama Perlindungan */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-2xs">
            <div className="px-4 py-3 border-b border-gray-100 rounded-t-2xl">
              <h3 className="text-[13.5px] font-bold text-gray-900">
                Perluasan Jaminan Asuransi
              </h3>
            </div>

            {extError && (
              <div className="mx-4 mt-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[12px] text-red-700">
                {extError}
              </div>
            )}

            {extLoading ? (
              <div className="p-3.5 space-y-2">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-11 rounded-xl bg-gray-100 animate-pulse"
                  />
                ))}
              </div>
            ) : dbExtensions.length === 0 ? (
              <div className="px-4 py-5 text-[12px] text-gray-500 text-center">
                Belum ada opsi perluasan jaminan dari provider di database. Anda
                dapat langsung melanjutkan.
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {dbExtensions.map((ext) => {
                  const selectableTiers = getSelectableLimitTiers(ext);
                  const sel = extSelections[ext.id] || {
                    selected: false,
                    selectedLimit: selectableTiers[0]?.limit || '',
                    insuredCount:
                      Math.max(
                        1,
                        Number(
                          String(ext.min_insured_person || '').replace(
                            /\D/g,
                            ''
                          )
                        ) || 1
                      ) || 1,
                  };
                  const activeLimitValue = selectableTiers.some(
                    (t) => t.limit === sel.selectedLimit
                  )
                    ? sel.selectedLimit
                    : selectableTiers[0]?.limit || '';
                  const countCfg = hasInsuredCountDropdown(ext);
                  const countOptions = countCfg.enabled
                    ? Array.from(
                        { length: countCfg.max - countCfg.min + 1 },
                        (_, idx) => `${countCfg.min + idx} Orang`
                      )
                    : [];
                  const toggleExtension = () => {
                    setExtSelections((prev) => {
                      const curr = prev[ext.id];
                      if (curr?.selected) {
                        return {
                          ...prev,
                          [ext.id]: { ...curr, selected: false },
                        };
                      }
                      const nextLimit = selectableTiers.some(
                        (t) => t.limit === curr?.selectedLimit
                      )
                        ? curr!.selectedLimit
                        : selectableTiers[0]?.limit || '';
                      return {
                        ...prev,
                        [ext.id]: {
                          selected: true,
                          selectedLimit: nextLimit,
                          insuredCount: curr?.insuredCount || countCfg.min,
                        },
                      };
                    });
                  };

                  return (
                    <div
                      key={ext.id}
                      className={`transition-colors ${
                        sel.selected ? 'bg-[#FFFBF2]' : 'bg-white'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={toggleExtension}
                        className="w-full px-4 py-3 flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <span
                          className={`w-4.5 h-4.5 rounded flex items-center justify-center border shrink-0 transition-colors ${
                            sel.selected
                              ? 'bg-[#F5A623] border-[#F5A623] text-white'
                              : 'bg-white border-gray-300'
                          }`}
                        >
                          {sel.selected && <Check size={11} strokeWidth={3} />}
                        </span>
                        <p className="text-[13px] font-medium text-gray-900 leading-snug min-w-0">
                          {ext.extension_name}
                        </p>
                      </button>

                      {sel.selected &&
                        (selectableTiers.length > 0 || countCfg.enabled) && (
                          <div className="pl-11 pr-4 pb-3 pt-0.5 space-y-2">
                            {selectableTiers.length > 0 && (
                              <FloatingSelectField
                                accent="amber"
                                label="Harga / Limit Pertanggungan"
                                value={activeLimitValue}
                                options={selectableTiers.map((t) => t.limit)}
                                onChange={(val) =>
                                  setExtSelections((prev) => ({
                                    ...prev,
                                    [ext.id]: {
                                      ...sel,
                                      selected: true,
                                      selectedLimit: val,
                                    },
                                  }))
                                }
                              />
                            )}
                            {countCfg.enabled && (
                              <FloatingSelectField
                                accent="amber"
                                label="Jumlah Tertanggung / Penumpang"
                                value={`${sel.insuredCount} Orang`}
                                options={countOptions}
                                onChange={(val) => {
                                  const num =
                                    Number(val.replace(/\D/g, '')) ||
                                    countCfg.min;
                                  setExtSelections((prev) => ({
                                    ...prev,
                                    [ext.id]: {
                                      ...sel,
                                      selected: true,
                                      insuredCount: num,
                                    },
                                  }));
                                }}
                              />
                            )}
                          </div>
                        )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Lama Perlindungan menyatu di bagian bawah kartu */}
            <div className="border-t border-gray-100 px-4 py-3.5 space-y-2 bg-white rounded-b-2xl">
              <h3 className="text-[13px] font-bold text-gray-900">
                Lama Perlindungan
              </h3>
              <FloatingSelectField
                accent="amber"
                label="Pilih Lama Perlindungan"
                value={activePeriodOption.label}
                options={effectivePeriodOptions.map((o) => o.label)}
                onChange={(val) => setSelectedPeriodLabel(val)}
              />
            </div>
          </div>
        </div>

        {/* Footer Sticky Sederhana: 1 baris Total Premi + CTA Lanjutkan */}
        <div
          data-sticky-footer="true"
          className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 px-4 md:px-6 py-3 z-30 shadow-[0_-4px_16px_rgba(0,0,0,0.05)]"
        >
          <div className="max-w-3xl mx-auto space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] font-semibold text-gray-800">
                Total Premi
              </span>
              <div className="flex items-baseline gap-1 shrink-0">
                <span className="text-[16px] font-bold text-[#111827] tabular-nums">
                  {formatRupiah(totalPremium)}
                </span>
                <span className="text-[12px] font-normal text-gray-500">
                  / {periodSuffix}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                persistPurchaseDraft();
                setStep('tertanggung');
              }}
              className="w-full h-[46px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
            >
              Lanjutkan
            </button>
          </div>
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
              label={loadingProvinces ? 'Memuat Provinsi...' : 'Provinsi'}
              searchable
              disabled={loadingProvinces}
              value={personalData.provinsi}
              options={provinceOptions
                .map((p) => p.province_name || '')
                .filter(Boolean)}
              onChange={(v) => {
                const found = provinceOptions.find(
                  (p) => p.province_name === v
                );
                setSelectedProvinceId(found?.id || '');
                setSelectedCityId('');
                setCityOptions([]);
                setDistrictOptions([]);
                setPersonalData((prev) => ({
                  ...prev,
                  provinsi: v,
                  kota: '',
                  kecamatan: '',
                }));
              }}
              required
            />

            <FloatingSelectField
              label={
                !selectedProvinceId
                  ? 'Pilih Provinsi dahulu'
                  : loadingCities
                  ? 'Memuat Kota/Kab...'
                  : 'Kota/Kab'
              }
              searchable
              disabled={!selectedProvinceId || loadingCities}
              value={personalData.kota}
              options={cityOptions.map((c) => c.city_name || '').filter(Boolean)}
              onChange={(v) => {
                const found = cityOptions.find((c) => c.city_name === v);
                setSelectedCityId(found?.id || '');
                setDistrictOptions([]);
                setPersonalData((prev) => ({
                  ...prev,
                  kota: v,
                  kecamatan: '',
                }));
              }}
              required
            />

            <FloatingSelectField
              label={
                !selectedCityId
                  ? 'Pilih Kota/Kab dahulu'
                  : loadingDistricts
                  ? 'Memuat Kecamatan...'
                  : 'Kecamatan'
              }
              searchable
              disabled={!selectedCityId || loadingDistricts}
              value={personalData.kecamatan}
              options={districtOptions
                .map((d) => d.district_name || '')
                .filter(Boolean)}
              onChange={(v) =>
                setPersonalData((prev) => ({ ...prev, kecamatan: v }))
              }
              required
            />

            <div className="bg-white rounded-xl px-4 py-3.5 border border-gray-200 focus-within:border-[#F5A623] transition-colors">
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

  const handleFinishInspection = async () => {
    if (!isDocsComplete || uploadingDocs) return;
    setDocsUploadError('');
    setUploadingDocs(true);

    try {
      const activeDraftCode = ensureDraftCode();
      const docKeys: DocKey[] = [
        'ktp',
        'stnk',
        'nomorRangka',
        'depan',
        'kanan',
        'belakang',
        'kiri',
      ];
      const nextUploaded = { ...uploadedDocs };
      const payloadDocs: Array<
        {
          doc_key: string;
          object_key: string;
          file_url: string;
        } & MediaStampMetadata
      > = [];

      // Tunggu sebentar jika GPS/reverse-geocode masih berlangsung agar lat/lng ikut masuk ke payload & checkout_snapshot
      const latestGeo = pendingGeoRef.current
        ? await pendingGeoRef.current
        : cachedGeoRef.current;

      for (const k of docKeys) {
        const preview = docs[k];
        if (!preview) continue;

        const meta = DOC_UPLOAD_META[k];
        const cached = nextUploaded[k];
        const rawMeta = docMeta[k];
        const hasOwnCoords =
          typeof rawMeta?.latitude === 'number' &&
          typeof rawMeta?.longitude === 'number';
        const captureInfo: MediaStampMetadata = {
          captured_at: rawMeta?.captured_at || new Date().toISOString(),
          source: rawMeta?.source || (docFiles[k] ? 'gallery' : 'fallback'),
          ...(hasOwnCoords
            ? {
                latitude: rawMeta!.latitude,
                longitude: rawMeta!.longitude,
                location_text: rawMeta!.location_text,
              }
            : latestGeo &&
              latestGeo.latitude !== null &&
              latestGeo.longitude !== null
            ? {
                latitude: latestGeo.latitude,
                longitude: latestGeo.longitude,
                location_text: latestGeo.location_text,
              }
            : {}),
        };
        if (cached && cached.preview === preview && cached.object_key) {
          payloadDocs.push({
            doc_key: meta.apiDocKey,
            object_key: cached.object_key,
            file_url: cached.file_url,
            ...captureInfo,
          });
          continue;
        }

        const rawFile = docFiles[k];
        const fileToUpload =
          rawFile ||
          dataUrlToFile(
            preview,
            `${meta.label}.${preview.includes('image/svg+xml') ? 'svg' : 'jpg'}`
          );

        const uploaded = await uploadParticipantVehicleDocument({
          file: fileToUpload,
          fileName: fileToUpload.name || `${meta.label}.jpg`,
          draftCode: activeDraftCode,
          target: meta.folderKey,
          label: meta.label,
        });

        const uploadedAt = new Date().toISOString();
        const fileUrl = `/api/backoffice/v1/storage/preview?key=${encodeURIComponent(
          uploaded.object_key
        )}`;
        nextUploaded[k] = {
          object_key: uploaded.object_key,
          file_url: fileUrl,
          preview,
        };
        payloadDocs.push({
          doc_key: meta.apiDocKey,
          object_key: uploaded.object_key,
          file_url: fileUrl,
          ...captureInfo,
          uploaded_at: uploadedAt,
        });
      }

      setUploadedDocs(nextUploaded);
      persistPurchaseDraft({
        draftCode: activeDraftCode,
        documents: payloadDocs,
      });

      const nextParams = new URLSearchParams(searchParams.toString());
      nextParams.set('draftCode', activeDraftCode);
      nextParams.set('nama', personalData.nama);
      nextParams.set('nik', personalData.nik);
      nextParams.set('telepon', personalData.telepon);
      nextParams.set('email', personalData.email);
      nextParams.set('platNomor', vehicleDetail.platNomor);
      nextParams.set('nomorRangka', vehicleDetail.nomorRangka);
      nextParams.set('nomorMesin', vehicleDetail.nomorMesin);
      nextParams.set('totalPremi', String(Math.round(totalPremium)));
      nextParams.set('periode', activePeriodOption.label);
      const effPlanId = (planIdDb || searchParams.get('planId') || '').trim();
      const effPlanName = (planNameDb || searchParams.get('planName') || '').trim();
      if (effPlanId) nextParams.set('planId', effPlanId);
      if (effPlanName) nextParams.set('planName', effPlanName);
      if (selectedExtensionDetails.length > 0) {
        nextParams.set(
          'perluasan',
          selectedExtensionDetails.map((e) => e.extension_name).join(',')
        );
      } else {
        nextParams.delete('perluasan');
      }
      if (BYPASS_VEHICLE_INSPECTION) {
        try {
          const rawDraft = sessionStorage.getItem(PURCHASE_DRAFT_STORAGE_KEY);
          const parsedDraft = rawDraft ? JSON.parse(rawDraft) : {};
          sessionStorage.setItem(
            PURCHASE_DRAFT_STORAGE_KEY,
            JSON.stringify({
              ...(parsedDraft && typeof parsedDraft === 'object'
                ? parsedDraft
                : {}),
              inspectionBypassed: true,
              inspectionAreas: [],
            })
          );
        } catch {
          // ignore storage errors
        }
        nextParams.set('inspectionBypassed', '1');
        router.push(
          `/asuransi/kendaraan/${encodeURIComponent(
            productId || product.id
          )}/beli/konfirmasi?${nextParams.toString()}`
        );
        return;
      }

      router.push(
        `/asuransi/kendaraan/${encodeURIComponent(
          productId || product.id
        )}/beli/inspeksi?${nextParams.toString()}`
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah dokumen pendukung. Silakan coba lagi.';
      setDocsUploadError(msg);
    } finally {
      setUploadingDocs(false);
    }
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

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-3.5 pb-6 space-y-3">
          <h2 className="text-[13.5px] font-medium text-gray-900">
            Lengkapi dokumen pendukung berikut
          </h2>

          {docsUploadError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[12px] text-red-700">
              {docsUploadError}
            </div>
          )}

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

          <div className="bg-white rounded-xl p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] border border-gray-100/80">
            <h3 className="text-[13.5px] font-bold text-gray-900 mb-3">
              Foto Kendaraan
            </h3>

            <div className="grid grid-cols-2 gap-x-3 gap-y-3.5">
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

      <div className="bg-white border-t border-gray-100 px-4 md:px-6 py-3.5 sticky bottom-0 z-40 shadow-[0_-2px_10px_rgba(0,0,0,0.04)]">
        <div className="max-w-3xl mx-auto">
          <button
            type="button"
            disabled={!isDocsComplete || uploadingDocs}
            onClick={handleFinishInspection}
            className={`w-full h-[46px] rounded-xl font-semibold text-[14px] transition ${
              isDocsComplete && !uploadingDocs
                ? 'bg-[#F5A623] hover:bg-[#e59819] text-white shadow-xs cursor-pointer'
                : 'bg-[#DCDCDC] text-white cursor-not-allowed'
            }`}
          >
            {uploadingDocs
              ? 'Mengunggah dokumen...'
              : BYPASS_VEHICLE_INSPECTION
              ? 'Lanjut Konfirmasi'
              : 'Lanjut Inspeksi Kendaraan'}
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
    <div
      className={`relative ${isOpen ? 'z-50' : 'z-0'}`}
      ref={containerRef}
    >
      {/* Trigger Field */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full text-left bg-white rounded-xl px-4 h-[54px] border transition-all flex items-center justify-between cursor-pointer ${
          isOpen
            ? 'border-[#F5A623] ring-2 ring-[#F5A623]/15'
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
            className={isOpen ? 'text-[#F5A623]' : 'text-gray-800'}
          />
        ) : (
          <ChevronDown
            size={18}
            className={`transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#F5A623]' : 'text-gray-700'
            }`}
          />
        )}
      </button>

      {error && <p className="text-[11px] text-red-500 mt-1 px-1">{error}</p>}

      {/* Popover Kalender Custom */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-2 w-[310px] sm:w-[330px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-[0_14px_34px_rgba(0,0,0,0.14)] border border-gray-200/80 p-4 z-[60]">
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
                  className="bg-[#FFF6E5] text-[#C9820A] text-[12.5px] font-bold px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer hover:bg-[#ffefd1] transition"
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
                    className="absolute left-0 top-9 w-36 max-h-48 overflow-y-auto overscroll-contain rounded-xl border border-gray-200/80 bg-white shadow-lg py-1 z-[70]"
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
                              ? 'bg-[#FFF6E5] text-[#C9820A] font-semibold'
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
                    className="absolute left-0 top-9 w-24 max-h-48 overflow-y-auto overscroll-contain rounded-xl border border-gray-200/80 bg-white shadow-lg py-1 z-[70]"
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
                              ? 'bg-[#FFF6E5] text-[#C9820A] font-semibold'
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
                        ? 'bg-[#F5A623] text-white font-bold shadow-xs'
                        : 'text-gray-800 hover:bg-[#FFF6E5] hover:text-[#C9820A]'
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
              className="text-[12px] font-semibold text-gray-500 hover:text-[#C9820A] px-2 py-1 cursor-pointer"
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

function FilledCameraIcon({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M9.2 4L7.6 6H5C3.9 6 3 6.9 3 8V18C3 19.1 3.9 20 5 20H19C20.1 20 21 19.1 21 18V8C21 6.9 20.1 6 19 6H16.4L14.8 4H9.2ZM12 9.25C14.07 9.25 15.75 10.93 15.75 13C15.75 15.07 14.07 16.75 12 16.75C9.93 16.75 8.25 15.07 8.25 13C8.25 10.93 9.93 9.25 12 9.25Z"
        fill="#F5A623"
      />
      <circle cx="12" cy="13" r="2.1" fill="#F5A623" />
    </svg>
  );
}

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
    <div className="bg-white rounded-xl p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] border border-gray-100/80">
      <h3 className="text-[13.5px] font-bold text-gray-900 mb-2.5 leading-snug">
        {title}
        {required && <span className="text-[#D32F2F]">*</span>}
      </h3>

      {preview ? (
        <button
          type="button"
          onClick={onClick}
          className="w-full h-[108px] rounded-lg overflow-hidden bg-gray-100 border border-gray-200 flex items-center justify-center relative group cursor-pointer"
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
          className="w-full h-[108px] rounded-lg bg-[#FFF6E5] hover:bg-[#ffefd1] border border-dashed border-[#F5A623] flex flex-col items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <FilledCameraIcon size={24} />
          <span className="text-[11.5px] font-medium text-[#E59819]">
            Ambil Foto
          </span>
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
      <p className="text-[12px] font-medium text-gray-900 mb-1.5 leading-tight">
        {label}
        <span className="text-[#D32F2F]">*</span>
      </p>

      {preview ? (
        <button
          type="button"
          onClick={onClick}
          className="w-full h-[96px] rounded-lg overflow-hidden bg-gray-100 border border-gray-200 relative group cursor-pointer"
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
          className="w-full h-[96px] rounded-lg bg-[#FFF6E5] hover:bg-[#ffefd1] border border-dashed border-[#F5A623] flex flex-col items-center justify-center gap-1 transition cursor-pointer"
        >
          <FilledCameraIcon size={22} />
          <span className="text-[11.5px] font-medium text-[#E59819]">
            Ambil Foto
          </span>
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
    <div className="relative bg-white rounded-xl px-4 h-[54px] border border-gray-200 focus-within:border-[#F5A623] flex flex-col justify-center transition-colors">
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
  searchable = false,
  disabled = false,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
  required?: boolean;
  searchable?: boolean;
  disabled?: boolean;
  accent?: 'pink' | 'amber';
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [openUpward, setOpenUpward] = useState(false);
  const [menuMaxHeight, setMenuMaxHeight] = useState(224);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeBorderClass =
    'border-[#F5A623] ring-2 ring-[#F5A623]/15 cursor-pointer';
  const activeChevronClass = 'text-[#F5A623]';
  const activeInputBorderClass = 'focus:border-[#F5A623]';
  const activeItemClass = 'bg-[#FFF6E5] text-[#C9820A] font-semibold';
  const activeCheckClass = 'text-[#C9820A]';

  const updateDropdownPlacement = () => {
    const el = containerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const stickyFooter = document.querySelector('[data-sticky-footer="true"]');
    const footerRect = stickyFooter
      ? stickyFooter.getBoundingClientRect()
      : null;
    const bottomLimit =
      footerRect && footerRect.top > 0
        ? Math.min(window.innerHeight, footerRect.top)
        : window.innerHeight;
    const headerEl = document.querySelector('header');
    const topLimit = headerEl ? Math.max(0, headerEl.getBoundingClientRect().bottom) : 0;

    const spaceBelow = Math.max(0, bottomLimit - rect.bottom - 12);
    const spaceAbove = Math.max(0, rect.top - topLimit - 12);
    const estimatedMenuHeight = searchable ? 260 : 210;

    const shouldOpenUp =
      spaceBelow < estimatedMenuHeight && spaceAbove > spaceBelow;
    const availableSpace = shouldOpenUp ? spaceAbove : spaceBelow;
    const searchAllowance = searchable ? 52 : 14;

    setOpenUpward(shouldOpenUp);
    setMenuMaxHeight(
      Math.min(224, Math.max(120, Math.floor(availableSpace - searchAllowance)))
    );
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setSearchQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateDropdownPlacement();
    const handleReposition = () => updateDropdownPlacement();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, searchable, options.length]);

  const visibleOptions =
    searchable && searchQuery.trim()
      ? options.filter((opt) =>
          opt.toLowerCase().includes(searchQuery.trim().toLowerCase())
        )
      : options;

  return (
    <div
      className={`relative ${isOpen ? 'z-50' : 'z-0'}`}
      ref={containerRef}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setIsOpen((prev) => {
            const next = !prev;
            if (next) {
              updateDropdownPlacement();
            } else {
              setSearchQuery('');
            }
            return next;
          });
        }}
        className={`w-full text-left bg-white rounded-xl px-4 h-[54px] border transition-all flex items-center justify-between ${
          disabled
            ? 'border-gray-200 bg-gray-50 opacity-75 cursor-not-allowed'
            : isOpen
            ? activeBorderClass
            : 'border-gray-200 hover:border-gray-300 cursor-pointer'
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
            isOpen ? `rotate-180 ${activeChevronClass}` : 'text-gray-700'
          }`}
        />
      </button>

      {isOpen && !disabled && (
        <div
          className={`absolute left-0 right-0 bg-white rounded-xl shadow-[0_12px_28px_rgba(0,0,0,0.12)] border border-gray-200/80 py-1.5 z-[60] ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {searchable && (
            <div className="px-2.5 pb-1.5">
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Cari ${label.toLowerCase()}...`}
                className={`w-full h-9 rounded-lg border border-gray-200 px-3 text-[12.5px] text-gray-900 placeholder:text-gray-400 ${activeInputBorderClass} focus:outline-none`}
              />
            </div>
          )}
          <div
            className="overflow-y-auto overscroll-contain"
            style={{ maxHeight: `${menuMaxHeight}px` }}
          >
            {visibleOptions.length === 0 ? (
              <div className="px-4 py-2.5 text-[12.5px] text-gray-400">
                Tidak ada data ditemukan
              </div>
            ) : (
              visibleOptions.map((opt) => {
                const isSelected = value === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      onChange(opt);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                    className={`w-full px-4 py-2.5 text-left text-[13px] flex items-center justify-between transition-colors cursor-pointer ${
                      isSelected
                        ? activeItemClass
                        : 'text-gray-700 hover:bg-[#FFF6E5]/55 font-medium'
                    }`}
                  >
                    <span className="truncate pr-2">{opt}</span>
                    {isSelected && (
                      <Check
                        size={15}
                        className={`${activeCheckClass} shrink-0`}
                        strokeWidth={2.5}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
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
