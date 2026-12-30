'use client';

import React, { useState, useRef, useEffect, useMemo, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { X, ChevronDown, Check } from 'lucide-react';

const VEHICLE_DRAFT_STORAGE_KEY = 'sp_vehicle_draft';

interface VehicleDraft {
  jenis: string;
  plat: string;
  merk: string;
  model: string;
  tipe: string;
  tahun: string;
}

function isVehicleDraftComplete(v: VehicleDraft): boolean {
  return Boolean(
    v.jenis.trim() &&
      v.plat.trim() &&
      v.merk.trim() &&
      v.model.trim() &&
      v.tipe.trim() &&
      v.tahun.trim()
  );
}

function readStoredVehicleDraft(): Partial<VehicleDraft> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(VEHICLE_DRAFT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<VehicleDraft>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveVehicleDraft(v: VehicleDraft) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(VEHICLE_DRAFT_STORAGE_KEY, JSON.stringify(v));
  } catch {
    // ignore storage errors
  }
}

interface VehicleMasterOptionRow {
  vehicle_category?: string;
  vehicle_type: string;
  brand_name: string;
  series_name?: string;
  model_name: string;
  year: number | string;
}

const DEFAULT_PLAT_OPTIONS = [
  'A',
  'AA',
  'AB',
  'AD',
  'AE',
  'AG',
  'B',
  'BA',
  'BB',
  'BD',
  'BE',
  'BG',
  'BH',
  'BK',
  'BL',
  'BM',
  'BN',
  'BP',
  'D',
  'DA',
  'DB',
  'DC',
  'DD',
  'DE',
  'DG',
  'DH',
  'DK',
  'DL',
  'DM',
  'DN',
  'DP',
  'DR',
  'DS',
  'DT',
  'E',
  'EA',
  'EB',
  'ED',
  'F',
  'G',
  'H',
  'K',
  'KB',
  'KH',
  'KT',
  'KU',
  'L',
  'M',
  'N',
  'P',
  'PA',
  'PB',
  'R',
  'S',
  'T',
  'W',
  'Z',
];

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

function BeliKendaraanGateContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const productId = String(params?.id || '');

  const [dbVehicleTypes, setDbVehicleTypes] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<VehicleMasterOptionRow[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [redirecting, setRedirecting] = useState(false);

  const [vehicleData, setVehicleData] = useState<VehicleDraft>({
    jenis: '',
    plat: '',
    merk: '',
    model: '',
    tipe: '',
    tahun: '',
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const stored = readStoredVehicleDraft();
    const resolved: VehicleDraft = {
      jenis: (searchParams.get('jenis') || stored.jenis || '').trim(),
      plat: (searchParams.get('plat') || stored.plat || '').trim().toUpperCase(),
      merk: (searchParams.get('merk') || stored.merk || '').trim(),
      model: (searchParams.get('model') || stored.model || '').trim(),
      tipe: (searchParams.get('tipe') || stored.tipe || '').trim(),
      tahun: (searchParams.get('tahun') || stored.tahun || '').trim(),
    };

    setVehicleData(resolved);
    setHydrated(true);

    if (productId && isVehicleDraftComplete(resolved)) {
      saveVehicleDraft(resolved);
      setRedirecting(true);
      const nextParams = new URLSearchParams({ ...resolved });
      const planIdParam = (searchParams.get('planId') || '').trim();
      const planNameParam = (searchParams.get('planName') || '').trim();
      if (planIdParam) nextParams.set('planId', planIdParam);
      if (planNameParam) nextParams.set('planName', planNameParam);
      router.replace(
        `/asuransi/kendaraan/${encodeURIComponent(productId)}/beli/form?${nextParams.toString()}`
      );
    }
  }, [productId, router, searchParams]);

  useEffect(() => {
    let active = true;
    setLoadingOptions(true);

    fetch(`${API_BASE}/api/v1/vehicles/master?limit=10000`, {
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;

        const typesFromApi: string[] = Array.isArray(payload?.vehicle_types)
          ? Array.from(
              new Set(
                payload.vehicle_types
                  .map((t: unknown) => String(t || '').trim())
                  .filter(Boolean)
              )
            )
          : [];

        const rows: VehicleMasterOptionRow[] = Array.isArray(payload?.data)
          ? payload.data
          : [];

        setDbVehicleTypes(typesFromApi);
        setCatalog(rows);
      })
      .catch(() => {
        if (!active) return;
        setDbVehicleTypes([]);
        setCatalog([]);
      })
      .finally(() => {
        if (active) setLoadingOptions(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const jenisOptions = useMemo(() => {
    if (dbVehicleTypes.length > 0) {
      return [...dbVehicleTypes].sort((a, b) => a.localeCompare(b, 'id'));
    }
    const set = new Set<string>();
    for (const r of catalog) {
      const v = (r.vehicle_type || '').trim();
      if (v) set.add(v);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [dbVehicleTypes, catalog]);

  const merkOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of catalog) {
      if (
        vehicleData.jenis &&
        (r.vehicle_type || '').trim().toLowerCase() !==
          vehicleData.jenis.trim().toLowerCase()
      ) {
        continue;
      }
      const b = (r.brand_name || '').trim();
      if (b) set.add(b);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [catalog, vehicleData.jenis]);

  const modelOptions = useMemo(() => {
    if (!vehicleData.merk) return [];
    const set = new Set<string>();
    for (const r of catalog) {
      if (
        vehicleData.jenis &&
        (r.vehicle_type || '').trim().toLowerCase() !==
          vehicleData.jenis.trim().toLowerCase()
      ) {
        continue;
      }
      if (
        (r.brand_name || '').trim().toLowerCase() !==
        vehicleData.merk.trim().toLowerCase()
      ) {
        continue;
      }
      const m = (r.series_name || r.model_name || '').trim();
      if (m) set.add(m);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [catalog, vehicleData.jenis, vehicleData.merk]);

  const tipeOptions = useMemo(() => {
    if (!vehicleData.model) return [];
    const set = new Set<string>();
    for (const r of catalog) {
      if (
        vehicleData.jenis &&
        (r.vehicle_type || '').trim().toLowerCase() !==
          vehicleData.jenis.trim().toLowerCase()
      ) {
        continue;
      }
      if (
        (r.brand_name || '').trim().toLowerCase() !==
        vehicleData.merk.trim().toLowerCase()
      ) {
        continue;
      }
      const m = (r.series_name || r.model_name || '').trim();
      if (m.toLowerCase() !== vehicleData.model.trim().toLowerCase()) {
        continue;
      }
      const t = (r.model_name || '').trim();
      if (t) set.add(t);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [catalog, vehicleData.jenis, vehicleData.merk, vehicleData.model]);

  const tahunOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of catalog) {
      if (
        vehicleData.jenis &&
        (r.vehicle_type || '').trim().toLowerCase() !==
          vehicleData.jenis.trim().toLowerCase()
      ) {
        continue;
      }
      if (
        vehicleData.merk &&
        (r.brand_name || '').trim().toLowerCase() !==
          vehicleData.merk.trim().toLowerCase()
      ) {
        continue;
      }
      if (vehicleData.model) {
        const m = (r.series_name || r.model_name || '').trim();
        if (m.toLowerCase() !== vehicleData.model.trim().toLowerCase()) {
          continue;
        }
      }
      if (
        vehicleData.tipe &&
        (r.model_name || '').trim().toLowerCase() !==
          vehicleData.tipe.trim().toLowerCase()
      ) {
        continue;
      }
      const y = String(r.year || '').trim();
      if (y && Number(y) > 0) set.add(y);
    }
    return Array.from(set).sort((a, b) => Number(b) - Number(a));
  }, [
    catalog,
    vehicleData.jenis,
    vehicleData.merk,
    vehicleData.model,
    vehicleData.tipe,
  ]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized: VehicleDraft = {
      jenis: vehicleData.jenis.trim(),
      plat: vehicleData.plat.trim().toUpperCase(),
      merk: vehicleData.merk.trim(),
      model: vehicleData.model.trim(),
      tipe: vehicleData.tipe.trim(),
      tahun: vehicleData.tahun.trim(),
    };
    if (!isVehicleDraftComplete(normalized)) {
      setErrorMsg('Harap lengkapi seluruh data kendaraan terlebih dahulu.');
      return;
    }
    setErrorMsg('');
    setIsSearching(true);
    saveVehicleDraft(normalized);

    const nextParams = new URLSearchParams({ ...normalized });
    const planIdParam = (searchParams.get('planId') || '').trim();
    const planNameParam = (searchParams.get('planName') || '').trim();
    if (planIdParam) nextParams.set('planId', planIdParam);
    if (planNameParam) nextParams.set('planName', planNameParam);
    const query = nextParams.toString();
    const targetPath = productId
      ? `/asuransi/kendaraan/${encodeURIComponent(productId)}/beli/form?${query}`
      : `/asuransi/kendaraan/daftar?${query}`;
    router.push(targetPath);
  };

  if (!hydrated || redirecting || isSearching) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col items-center justify-center px-6 text-center">
        <div className="flex items-center gap-2 mb-5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F4A4C0] animate-bounce [animation-delay:-0.3s]" />
          <span className="w-3 h-3 rounded-full bg-[#D81B60] animate-bounce [animation-delay:-0.15s]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#E95B8F] animate-bounce" />
        </div>
        <p className="text-[14.5px] font-medium text-[#D81B60]">
          Menyiapkan formulir pembelian...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Tutup"
            className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
          >
            <X size={21} />
          </button>
          <h1 className="text-[16px] font-bold text-gray-900">
            Asuransi Kendaraan
          </h1>
        </div>
      </header>

      <section
        className="w-full py-5 px-4 md:px-6 text-white relative overflow-hidden"
        style={{
          background: 'linear-gradient(135deg, #B81260 0%, #DF1B6B 100%)',
        }}
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
          <div className="max-w-[235px] sm:max-w-md">
            <h2 className="text-[16px] md:text-xl font-bold leading-snug">
              Biar Kendaraan Aman, Kamu Pun Tenang
            </h2>
            <p className="text-[12px] md:text-sm text-white/90 mt-1.5 leading-relaxed">
              Proteksi kendaraan kamu dari kejadian tak terduga setiap harinya
            </p>
          </div>

          <div className="w-20 h-20 rounded-2xl bg-white/15 backdrop-blur-2xs flex items-center justify-center shrink-0">
            <img
              src="/images/mobil.png"
              alt="Asuransi Kendaraan"
              className="w-16 h-16 object-contain"
            />
          </div>
        </div>
      </section>

      <form
        onSubmit={handleSubmit}
        className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-5 flex flex-col justify-between"
      >
        <div className="space-y-3.5">
          <p className="text-[13.5px] font-medium text-gray-900 mb-1">
            Cek produk asuransi terbaik untuk kendaraan kamu!
          </p>

          <VehicleSelectField
            label="Jenis Kendaraan"
            value={vehicleData.jenis}
            options={jenisOptions}
            placeholder={
              loadingOptions
                ? 'Memuat jenis kendaraan...'
                : 'Pilih Jenis Kendaraan'
            }
            disabled={loadingOptions || jenisOptions.length === 0}
            onChange={(val) => {
              setVehicleData({
                ...vehicleData,
                jenis: val,
                merk: '',
                model: '',
                tipe: '',
                tahun: '',
              });
              setErrorMsg('');
            }}
          />

          <VehicleSelectField
            label="Plat Kendaraan"
            value={vehicleData.plat}
            options={DEFAULT_PLAT_OPTIONS}
            placeholder="Pilih Plat Kendaraan"
            onChange={(val) => {
              setVehicleData({ ...vehicleData, plat: val });
              setErrorMsg('');
            }}
          />

          <VehicleSelectField
            label="Merk Kendaraan"
            value={vehicleData.merk}
            options={merkOptions}
            placeholder={
              loadingOptions
                ? 'Memuat merk kendaraan...'
                : vehicleData.jenis
                ? 'Pilih Merk Kendaraan'
                : 'Pilih Jenis Kendaraan dahulu'
            }
            disabled={
              loadingOptions || !vehicleData.jenis || merkOptions.length === 0
            }
            onChange={(val) => {
              setVehicleData({
                ...vehicleData,
                merk: val,
                model: '',
                tipe: '',
                tahun: '',
              });
              setErrorMsg('');
            }}
          />

          <VehicleSelectField
            label="Model Kendaraan"
            value={vehicleData.model}
            options={modelOptions}
            placeholder={
              vehicleData.merk
                ? 'Pilih Model Kendaraan'
                : 'Pilih Merk Kendaraan dahulu'
            }
            disabled={!vehicleData.merk || modelOptions.length === 0}
            onChange={(val) => {
              setVehicleData({
                ...vehicleData,
                model: val,
                tipe: '',
                tahun: '',
              });
              setErrorMsg('');
            }}
          />

          <VehicleSelectField
            label="Tipe Kendaraan"
            value={vehicleData.tipe}
            options={tipeOptions}
            placeholder={
              vehicleData.model
                ? 'Pilih Tipe Kendaraan'
                : 'Pilih Model Kendaraan dahulu'
            }
            disabled={!vehicleData.model || tipeOptions.length === 0}
            onChange={(val) => {
              setVehicleData({ ...vehicleData, tipe: val, tahun: '' });
              setErrorMsg('');
            }}
          />

          <VehicleSelectField
            label="Tahun Kendaraan"
            value={vehicleData.tahun}
            options={tahunOptions}
            placeholder={
              vehicleData.tipe
                ? 'Pilih Tahun Kendaraan'
                : 'Pilih Tipe Kendaraan dahulu'
            }
            disabled={!vehicleData.tipe || tahunOptions.length === 0}
            onChange={(val) => {
              setVehicleData({ ...vehicleData, tahun: val });
              setErrorMsg('');
            }}
          />

          {errorMsg && (
            <p className="text-[12px] text-[#D32F2F] font-medium pt-1">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="pt-8 pb-4">
          <button
            type="submit"
            className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[15px] transition cursor-pointer"
          >
            Lanjutkan Pembelian
          </button>
        </div>
      </form>
    </div>
  );
}

export default function BeliAsuransiKendaraanPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#F7F7F7] flex items-center justify-center text-[13px] text-gray-500">
          Menyiapkan formulir pembelian...
        </div>
      }
    >
      <BeliKendaraanGateContent />
    </Suspense>
  );
}

function VehicleSelectField({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
  placeholder?: string;
  disabled?: boolean;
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
        disabled={disabled}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full text-left bg-white rounded-xl px-4 h-[54px] border transition-all flex items-center justify-between ${
          disabled
            ? 'border-gray-200 opacity-75 cursor-not-allowed'
            : isOpen
            ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15 cursor-pointer'
            : 'border-gray-200 hover:border-gray-300 cursor-pointer'
        }`}
      >
        <div className="min-w-0 pr-2">
          {value ? (
            <>
              <span className="block text-[10.5px] text-gray-400 leading-none mb-1">
                {label}
              </span>
              <span className="block text-[13.5px] font-medium text-gray-900 truncate">
                {value}
              </span>
            </>
          ) : (
            <span className="block text-[13.5px] text-gray-500 truncate">
              {placeholder || label}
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

      {isOpen && options.length > 0 && (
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
                <span className="truncate pr-2">{opt}</span>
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