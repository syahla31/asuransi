'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { X, ChevronDown, Check } from 'lucide-react';
import { BannerItem, fetchPublicBanners } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export default function CariAsuransiKendaraanPage() {
  const router = useRouter();

  const [platOptions, setPlatOptions] = useState<string[]>([]);
  const [jenisOptions, setJenisOptions] = useState<string[]>([]);
  const [merkOptions, setMerkOptions] = useState<string[]>([]);
  const [modelOptions, setModelOptions] = useState<string[]>([]);
  const [tipeOptions, setTipeOptions] = useState<string[]>([]);
  const [tahunOptions, setTahunOptions] = useState<string[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);

  const [vehicleData, setVehicleData] = useState({
    jenis: '',
    plat: '',
    merk: '',
    model: '',
    tipe: '',
    tahun: '',
  });
  const [errorMsg, setErrorMsg] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [heroBanner, setHeroBanner] = useState<BannerItem | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublicBanners('kendaraan')
      .then((rows) => {
        if (!active || rows.length === 0) return;
        setHeroBanner(rows[0]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingOptions(true);

    const qs = new URLSearchParams();
    if (vehicleData.jenis) qs.set('vehicle_type', vehicleData.jenis);
    if (vehicleData.merk) qs.set('brand', vehicleData.merk);
    if (vehicleData.model) qs.set('series', vehicleData.model);
    if (vehicleData.tipe) qs.set('model', vehicleData.tipe);

    const query = qs.toString() ? `?${qs.toString()}` : '';

    fetch(`${API_BASE}/api/v1/vehicles/options${query}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const d = payload?.data || {};
        setPlatOptions(Array.isArray(d.plate_codes) ? d.plate_codes : []);
        setJenisOptions(Array.isArray(d.vehicle_types) ? d.vehicle_types : []);
        setMerkOptions(Array.isArray(d.brands) ? d.brands : []);
        setModelOptions(Array.isArray(d.series) ? d.series : []);
        setTipeOptions(Array.isArray(d.models) ? d.models : []);
        setTahunOptions(Array.isArray(d.years) ? d.years : []);
      })
      .catch(() => {
        if (!active) return;
        setPlatOptions([]);
        setJenisOptions([]);
        setMerkOptions([]);
        setModelOptions([]);
        setTipeOptions([]);
        setTahunOptions([]);
      })
      .finally(() => {
        if (active) setLoadingOptions(false);
      });

    return () => {
      active = false;
    };
  }, [vehicleData.jenis, vehicleData.merk, vehicleData.model, vehicleData.tipe]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !vehicleData.jenis ||
      !vehicleData.plat.trim() ||
      !vehicleData.merk ||
      !vehicleData.model ||
      !vehicleData.tipe ||
      !vehicleData.tahun
    ) {
      setErrorMsg('Harap lengkapi seluruh data kendaraan terlebih dahulu.');
      return;
    }
    setErrorMsg('');
    setIsSearching(true);

    const normalized = {
      ...vehicleData,
      plat: vehicleData.plat.trim().toUpperCase(),
    };
    try {
      sessionStorage.setItem('sp_vehicle_draft', JSON.stringify(normalized));
    } catch {
      // ignore storage errors
    }
    const query = new URLSearchParams(normalized).toString();
    setTimeout(() => {
      router.push(`/asuransi/kendaraan/daftar?${query}`);
    }, 800);
  };

  if (isSearching) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col items-center justify-center px-6 text-center">
        <div className="flex items-center gap-2 mb-5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#F4A4C0] animate-bounce [animation-delay:-0.3s]" />
          <span className="w-3 h-3 rounded-full bg-[#D81B60] animate-bounce [animation-delay:-0.15s]" />
          <span className="w-2.5 h-2.5 rounded-full bg-[#E95B8F] animate-bounce" />
        </div>
        <p className="text-[14.5px] font-medium text-[#D81B60]">
          Sedang mencari asuransi terbaik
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
          background:
            heroBanner?.bg_color ||
            'linear-gradient(135deg, #B81260 0%, #DF1B6B 100%)',
        }}
      >
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
          <div className="max-w-[235px] sm:max-w-md">
            <h2 className="text-[16px] md:text-xl font-bold leading-snug">
              {heroBanner?.title || 'Biar Kendaraan Aman, Kamu Pun Tenang'}
            </h2>
            <p className="text-[12px] md:text-sm text-white/90 mt-1.5 leading-relaxed">
              {heroBanner?.subtitle ||
                'Proteksi kendaraan kamu dari kejadian tak terduga setiap harinya'}
            </p>
          </div>

          <div className="w-20 h-20 rounded-2xl bg-white/15 backdrop-blur-2xs flex items-center justify-center shrink-0">
            <img
              src={heroBanner?.image_url || '/images/mobil.png'}
              alt={heroBanner?.title || 'Asuransi Kendaraan'}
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
              loadingOptions ? 'Memuat jenis kendaraan...' : 'Pilih Jenis Kendaraan'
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

          <PlateComboboxField
            label="Plat Kendaraan"
            value={vehicleData.plat}
            options={platOptions}
            placeholder={
              loadingOptions
                ? 'Memuat plat kendaraan...'
                : 'Pilih atau ketik kode Plat Kendaraan (misal: B)'
            }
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
            disabled={loadingOptions || !vehicleData.jenis || merkOptions.length === 0}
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
              vehicleData.merk ? 'Pilih Model Kendaraan' : 'Pilih Merk Kendaraan dahulu'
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
              vehicleData.model ? 'Pilih Tipe Kendaraan' : 'Pilih Model Kendaraan dahulu'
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
              vehicleData.tipe ? 'Pilih Tahun Kendaraan' : 'Pilih Tipe Kendaraan dahulu'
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
            Cari Produk Asuransi
          </button>
        </div>
      </form>
    </div>
  );
}

function PlateComboboxField({
  label,
  value,
  options,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
  placeholder?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

  const cleanValue = value.trim().toUpperCase();
  const filteredOptions = cleanValue
    ? options.filter((opt) => opt.toUpperCase().startsWith(cleanValue))
    : options;

  const showCustomOption =
    cleanValue.length > 0 &&
    !options.some((opt) => opt.toUpperCase() === cleanValue);

  return (
    <div className="relative" ref={containerRef}>
      <div
        onClick={() => {
          inputRef.current?.focus();
          setIsOpen(true);
        }}
        className={`w-full bg-white rounded-xl px-4 h-[54px] border transition-all flex items-center justify-between gap-2 cursor-text ${
          isOpen
            ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15'
            : 'border-gray-200 hover:border-gray-300'
        }`}
      >
        <div className="min-w-0 flex-1 flex flex-col justify-center">
          {value && (
            <span className="block text-[10.5px] text-gray-400 leading-none mb-1">
              {label}
            </span>
          )}
          <input
            ref={inputRef}
            type="text"
            maxLength={12}
            value={value}
            autoComplete="off"
            onFocus={() => setIsOpen(true)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                setIsOpen(false);
              }
            }}
            onChange={(e) => {
              onChange(
                e.target.value.replace(/[^a-zA-Z0-9\s]/g, '').toUpperCase()
              );
              setIsOpen(true);
            }}
            placeholder={placeholder || label}
            className="w-full text-[13.5px] font-medium text-gray-900 placeholder:text-gray-500 placeholder:font-normal bg-transparent focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((prev) => !prev);
          }}
          aria-label={`Buka pilihan ${label}`}
          className="p-1 text-gray-700 hover:text-[#D81B60] cursor-pointer"
        >
          <ChevronDown
            size={18}
            className={`shrink-0 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#D81B60]' : 'text-gray-700'
            }`}
          />
        </button>
      </div>

      {isOpen && (showCustomOption || filteredOptions.length > 0) && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.09)] border border-gray-100 py-1.5 z-40 max-h-56 overflow-y-auto">
          {showCustomOption && (
            <button
              type="button"
              onClick={() => {
                onChange(cleanValue);
                setIsOpen(false);
              }}
              className="w-full px-4 py-2.5 text-left text-[13px] flex items-center justify-between bg-[#FFF4E0]/70 text-[#B81260] font-semibold hover:bg-[#FFF4E0] transition-colors cursor-pointer"
            >
              <span className="truncate pr-2">
                Gunakan kode plat &ldquo;{cleanValue}&rdquo;
              </span>
              <Check size={15} className="shrink-0" strokeWidth={2.5} />
            </button>
          )}

          {filteredOptions.map((opt) => {
            const isSelected = cleanValue === opt.toUpperCase();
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