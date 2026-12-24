'use client';

import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  SquarePen,
  CarFront,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Check,
  SlidersHorizontal,
  ArrowUpDown,
  X,
  FileText,
  Plus,
} from 'lucide-react';
import {
  VEHICLE_PRODUCTS,
  VEHICLE_FORM_OPTIONS,
  INSURANCE_COMPANIES,
  VehicleCoverageCategory,
  formatRupiah,
} from '@/lib/mockVehicleProducts';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

const DEFAULT_PLATE_CODES = [
  'B', 'D', 'F', 'A', 'E', 'Z', 'H', 'G', 'AB', 'L', 'N', 'W',
  'AD', 'AA', 'K', 'R', 'S', 'AG', 'AE', 'P', 'M', 'DK', 'DR', 'BG', 'BM', 'BK',
];

type VehicleProductItem = (typeof VEHICLE_PRODUCTS)[number] & {
  logoColor?: string;
  description?: string;
  vehicleType?: string;
  marketPrice?: number;
  priceFrom?: number;
  priceTo?: number;
};

interface VehicleMasterRow {
  vehicle_type: string;
  brand_name: string;
  series_name: string;
  model_name: string;
  year: number;
}

function DaftarAsuransiKendaraanContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [vehicleData, setVehicleData] = useState({
    jenis: searchParams.get('jenis') || 'SEDAN',
    plat: searchParams.get('plat') || 'B',
    merk: searchParams.get('merk') || 'TOYOTA',
    model: searchParams.get('model') || 'TOYOTA INNOVA',
    tipe:
      searchParams.get('tipe') || 'ALL NEW KIJANG INNOVA G 2.4 A / T DIESEL',
    tahun: searchParams.get('tahun') || '2023',
  });

  const [draftVehicle, setDraftVehicle] = useState(vehicleData);
  const [products, setProducts] = useState<VehicleProductItem[]>([]);
  const [marketPrice, setMarketPrice] = useState<number>(0);
  const [loadingProducts, setLoadingProducts] = useState(true);

  const [vehicleMasterRows, setVehicleMasterRows] = useState<VehicleMasterRow[]>([]);
  const [plateCodeOptions, setPlateCodeOptions] = useState<string[]>(DEFAULT_PLATE_CODES);

  useEffect(() => {
    let active = true;
    setLoadingProducts(true);

    const qs = new URLSearchParams({
      jenis: vehicleData.jenis,
      merk: vehicleData.merk,
      model: vehicleData.model,
      tipe: vehicleData.tipe,
      tahun: vehicleData.tahun,
    }).toString();

    fetch(`${API_BASE}/api/v1/vehicles/products?${qs}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        setMarketPrice(Number(payload?.market_price || 0));
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        const normalized: VehicleProductItem[] = rows.map(
          (row: Record<string, unknown>) => ({
            id: String(row.id || ''),
            name: String(row.name || 'Produk Asuransi Kendaraan'),
            provider: String(row.provider || 'Mitra Asuransi'),
            logo: String(row.logo || ''),
            logoColor: String(row.logoColor || '#0284C7'),
            vehicleType: String(row.vehicleType || ''),
            marketPrice: Number(row.marketPrice || 0),
            priceFrom: Number(row.priceFrom || 0),
            priceTo: Number(row.priceTo || 0),
            coverageCategory:
              row.coverageCategory === 'Total Lost Only (TLO)'
                ? 'Total Lost Only (TLO)'
                : ('Comprehensive' as VehicleCoverageCategory),
            coverageBadge: String(
              row.coverageBadge || row.coverageCategory || 'Comprehensive'
            ),
            price: Number(row.price || 0),
            originalPrice: Number(row.originalPrice || row.price || 0),
            discountLabel: String(row.discountLabel || ''),
            description: String(row.description || ''),
            highlights: Array.isArray(row.highlights)
              ? row.highlights.map(String)
              : ['Bengkel Rekanan', 'Layanan Derek', 'Klaim Aplikasi'],
            benefits: Array.isArray(row.benefits)
              ? (row.benefits as {
                  risk: string;
                  coverage: string;
                  isCheck?: boolean;
                }[])
              : [],
          })
        );
        setProducts(normalized);
      })
      .catch(() => {
        if (!active) return;
        setProducts([]);
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });

    return () => {
      active = false;
    };
  }, [
    vehicleData.jenis,
    vehicleData.merk,
    vehicleData.model,
    vehicleData.tipe,
    vehicleData.tahun,
  ]);

  const [selectedCategory, setSelectedCategory] = useState<
    'Semua Kategori' | VehicleCoverageCategory
  >('Semua Kategori');
  const [selectedCompanies, setSelectedCompanies] = useState<string[]>([]);
  const [draftCompanies, setDraftCompanies] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<'default' | 'lowest' | 'highest'>(
    'default'
  );

  const [expandedBenefits, setExpandedBenefits] = useState<
    Record<string, boolean>
  >({});
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [isCompareView, setIsCompareView] = useState(false);
  const [activeCompareId, setActiveCompareId] = useState<string>('');
  const [openCompareInfo, setOpenCompareInfo] = useState<
    Record<string, boolean>
  >({});
  const [activeSheet, setActiveSheet] = useState<
    'edit_vehicle' | 'category' | 'filter' | 'sort' | null
  >(null);

  useEffect(() => {
    if (activeSheet !== 'edit_vehicle') return;
    let active = true;

    Promise.all([
      fetch(`${API_BASE}/api/v1/vehicles/master`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch(`${API_BASE}/api/v1/vehicles/options`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]).then(([masterPayload, optPayload]) => {
      if (!active) return;
      if (Array.isArray(masterPayload?.data)) {
        setVehicleMasterRows(masterPayload.data);
      }
      if (
        Array.isArray(optPayload?.data?.plate_codes) &&
        optPayload.data.plate_codes.length > 0
      ) {
        setPlateCodeOptions(optPayload.data.plate_codes);
      }
    });

    return () => {
      active = false;
    };
  }, [activeSheet]);

  const editOptions = useMemo(() => {
    const uniq = (arr: string[]) =>
      Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean))).sort();

    const byJenis = vehicleMasterRows.filter(
      (r) =>
        !vehicleData.jenis ||
        r.vehicle_type.toLowerCase() === vehicleData.jenis.toLowerCase()
    );
    const merks = uniq(byJenis.map((r) => r.brand_name));

    const byMerk = byJenis.filter(
      (r) =>
        !draftVehicle.merk ||
        r.brand_name.toLowerCase() === draftVehicle.merk.toLowerCase()
    );
    const models = uniq(byMerk.map((r) => r.series_name || r.model_name));

    const byModel = byMerk.filter(
      (r) =>
        !draftVehicle.model ||
        r.series_name.toLowerCase() === draftVehicle.model.toLowerCase() ||
        r.model_name.toLowerCase() === draftVehicle.model.toLowerCase()
    );
    const tipes = uniq(byModel.map((r) => r.model_name));

    const byTipe = byModel.filter(
      (r) =>
        !draftVehicle.tipe ||
        r.model_name.toLowerCase() === draftVehicle.tipe.toLowerCase()
    );
    const tahuns = Array.from(
      new Set(byTipe.map((r) => String(r.year || '')).filter(Boolean))
    ).sort((a, b) => Number(b) - Number(a));

    return {
      merks: merks.length > 0 ? merks : VEHICLE_FORM_OPTIONS.merk,
      models: models.length > 0 ? models : [draftVehicle.model].filter(Boolean),
      tipes: tipes.length > 0 ? tipes : VEHICLE_FORM_OPTIONS.tipeByModel.default,
      tahuns: tahuns.length > 0 ? tahuns : VEHICLE_FORM_OPTIONS.tahun,
    };
  }, [
    vehicleMasterRows,
    vehicleData.jenis,
    draftVehicle.merk,
    draftVehicle.model,
    draftVehicle.tipe,
  ]);

  const companyOptions = useMemo(() => {
    const names = Array.from(
      new Set(products.map((p) => p.provider).filter(Boolean))
    );
    return names.length > 0 ? names : INSURANCE_COMPANIES;
  }, [products]);

  const toggleBenefit = (id: string) => {
    setExpandedBenefits((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  };

  const filteredProducts = products
    .filter((item) => {
      const matchCategory =
        selectedCategory === 'Semua Kategori' ||
        item.coverageCategory === selectedCategory;
      const matchCompany =
        selectedCompanies.length === 0 ||
        selectedCompanies.includes(item.provider);
      return matchCategory && matchCompany;
    })
    .sort((a, b) => {
      if (sortBy === 'lowest') return a.price - b.price;
      if (sortBy === 'highest') return b.price - a.price;
      return 0;
    });

  const comparedProducts = products.filter((p) => compareIds.includes(p.id));

  const vehicleSummaryText = `${vehicleData.plat}, ${
    vehicleData.merk.charAt(0) + vehicleData.merk.slice(1).toLowerCase()
  }, ${vehicleData.model
    .split(' ')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ')}`;

  const queryVehicle = new URLSearchParams(vehicleData).toString();

  if (isCompareView) {
    const currentProduct =
      comparedProducts.find((p) => p.id === activeCompareId) ||
      comparedProducts[0] ||
      products[0];

    if (!currentProduct) {
      return null;
    }

    const isTlo = currentProduct.coverageCategory === 'Total Lost Only (TLO)';

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsCompareView(false)}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Perbandingan Produk Asuransi
              </h1>
            </div>
          </header>

          <div className="bg-white border-b border-gray-100 py-3.5 px-4 md:px-6">
            <div className="max-w-3xl mx-auto grid grid-cols-3 gap-2.5">
              {[0, 1, 2].map((slotIdx) => {
                const item = comparedProducts[slotIdx];
                if (!item) {
                  return (
                    <button
                      key={slotIdx}
                      type="button"
                      onClick={() => setIsCompareView(false)}
                      className="rounded-xl bg-[#FCEBF3] hover:bg-[#f9dce9] p-3 flex flex-col items-center justify-center text-center min-h-[112px] transition cursor-pointer"
                    >
                      <Plus size={20} className="text-[#D81B60] mb-1.5" />
                      <span className="text-[10.5px] font-medium text-[#D81B60] leading-tight">
                        Tambah Produk
                        <br />
                        Asuransi
                      </span>
                    </button>
                  );
                }

                const isSelected = currentProduct.id === item.id;

                return (
                  <div
                    key={item.id}
                    onClick={() => setActiveCompareId(item.id)}
                    className={`relative rounded-xl p-2.5 flex flex-col items-center justify-between text-center min-h-[112px] transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#FFF7FB] border-2 border-[#D81B60]'
                        : 'bg-white border border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const nextIds = compareIds.filter(
                          (cid) => cid !== item.id
                        );
                        setCompareIds(nextIds);
                        if (nextIds.length === 0) {
                          setIsCompareView(false);
                        } else if (activeCompareId === item.id) {
                          setActiveCompareId(nextIds[0]);
                        }
                      }}
                      className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#FCEBF3] text-[#D81B60] flex items-center justify-center shadow-2xs cursor-pointer"
                    >
                      <X size={11} strokeWidth={2.5} />
                    </button>

                    <div className="h-9 flex items-center justify-center mt-1">
                      <ProductLogo
                        logo={item.logo}
                        provider={item.provider}
                        color={item.logoColor}
                        className="max-h-7 max-w-[70px] object-contain"
                      />
                    </div>

                    <p className="text-[11px] text-gray-800 line-clamp-1 w-full mt-1">
                      {item.name}
                    </p>

                    <p className="text-[10.5px] font-bold text-gray-900 mt-0.5">
                      {item.price > 0 ? formatRupiah(item.price) : 'Sesuai Polis'}
                      {item.price > 0 && (
                        <span className="font-normal">/Tahun</span>
                      )}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl p-3.5 shadow-2xs border border-gray-100">
                <p className="text-[11.5px] text-gray-500">
                  Periode Perlindungan
                </p>
                <p className="text-[14px] font-bold text-gray-900 mt-1">
                  1 Tahun
                </p>
              </div>
              <div className="bg-white rounded-2xl p-3.5 shadow-2xs border border-gray-100">
                <p className="text-[11.5px] text-gray-500">
                  Kisaran harga mobil
                </p>
                <p className="text-[14px] font-bold text-gray-900 mt-1">
                  {marketPrice > 0 ? formatRupiah(marketPrice) : 'Belum tersedia'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden shadow-2xs border border-gray-100">
              <div
                className="text-white text-[13px] font-bold px-4 py-3"
                style={{
                  background:
                    'linear-gradient(90deg, #B81260 0%, #DF1B6B 100%)',
                }}
              >
                Jaminan Perlindungan Asuransi Kendaraan
              </div>
              <div className="bg-white divide-y divide-gray-100 text-[12.5px]">
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-gray-700">Menanggung kerusakan</span>
                  <span className="font-bold text-gray-900 text-right">
                    {isTlo
                      ? 'Sebagian & Total Saja'
                      : 'Sebagian & Total (All Risk)'}
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-gray-700">
                    Menanggung kehilangan kendaraan
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-gray-900 shrink-0">
                    <Check
                      size={15}
                      className="text-[#2E7D32]"
                      strokeWidth={2.5}
                    />
                    <span>Ya</span>
                  </span>
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-gray-700">
                    Menanggung pencurian kendaraan
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold text-gray-900 shrink-0">
                    <Check
                      size={15}
                      className="text-[#2E7D32]"
                      strokeWidth={2.5}
                    />
                    <span>Ya</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {[
                {
                  key: 'snk',
                  title: 'Syarat dan Ketentuan',
                  body: 'Usia kendaraan maksimal 10 tahun untuk paket Comprehensive dan 15 tahun untuk paket TLO. Polis aktif setelah pembayaran premi terverifikasi.',
                },
                {
                  key: 'pengecualian',
                  title: 'Pengecualian',
                  body: 'Kerusakan akibat pengemudi tidak memiliki SIM sah, melanggar rambu lalu lintas, atau digunakan untuk balapan/tindak kejahatan.',
                },
                {
                  key: 'klaim',
                  title: 'Cara Klaim',
                  body: 'Laporkan kejadian maksimal 5x24 jam melalui menu Klaim Polis di aplikasi dengan melampirkan foto kerusakan, STNK, dan SIM pengemudi.',
                },
              ].map((sec) => {
                const isOpen = !!openCompareInfo[sec.key];
                return (
                  <div
                    key={sec.key}
                    className="bg-white rounded-2xl shadow-2xs border border-gray-100 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCompareInfo((p) => ({
                          ...p,
                          [sec.key]: !p[sec.key],
                        }))
                      }
                      className="w-full px-4 py-3.5 flex items-center justify-between text-left cursor-pointer"
                    >
                      <span className="text-[13.5px] font-semibold text-gray-900">
                        {sec.title}
                      </span>
                      <ChevronRight
                        size={18}
                        className={`text-gray-700 transition-transform ${
                          isOpen ? 'rotate-90' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-4 pb-3.5 pt-2 border-t border-gray-100 text-[12px] text-gray-600 leading-relaxed">
                        {sec.body}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-6 pb-6">
          <button
            type="button"
            onClick={() =>
              router.push(
                `/asuransi/kendaraan/${currentProduct.id}/beli?${queryVehicle}`
              )
            }
            className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
          >
            Beli Asuransi Ini
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col pb-24">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-[16px] font-bold text-gray-900">
            Daftar Asuransi Kendaraan
          </h1>
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4">
        <div className="grid grid-cols-2 gap-2.5 mb-3">
          <button
            type="button"
            onClick={() => {
              setDraftVehicle(vehicleData);
              setActiveSheet('edit_vehicle');
            }}
            className="bg-[#FFF4E0] hover:bg-[#ffecd0] rounded-xl px-3.5 py-2.5 flex items-center gap-2 text-left transition cursor-pointer"
          >
            <SquarePen size={16} className="text-[#F5A623] shrink-0" />
            <span className="text-[12px] font-medium text-gray-900 truncate">
              {vehicleSummaryText}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSheet('category')}
            className="bg-[#FFF4E0] hover:bg-[#ffecd0] rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CarFront size={16} className="text-[#F5A623] shrink-0" />
              <span className="text-[12px] font-medium text-gray-900 truncate">
                {selectedCategory === 'Total Lost Only (TLO)'
                  ? 'TLO'
                  : selectedCategory}
              </span>
            </div>
            <ChevronDown size={15} className="text-gray-700 shrink-0" />
          </button>
        </div>

        {selectedCompanies.length > 0 && (
          <div className="mb-3">
            <button
              type="button"
              onClick={() => setSelectedCompanies([])}
              className="inline-flex items-center gap-1.5 bg-white border border-[#D81B60] text-[#D81B60] text-[11.5px] font-medium px-3 py-1 rounded-full hover:bg-[#FCEBF3] transition cursor-pointer"
            >
              <span>Hapus Filter</span>
              <X size={13} />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-[12.5px] text-gray-800">
          <p>
            {loadingProducts ? (
              'Memuat daftar Asuransi Kendaraan...'
            ) : (
              <>
                Menampilkan{' '}
                <span className="font-bold">{filteredProducts.length}</span>{' '}
                Asuransi Kendaraan ({vehicleData.jenis})
              </>
            )}
          </p>
          {marketPrice > 0 && (
            <span className="text-[11.5px] text-gray-600">
              Harga pasar: <strong>{formatRupiah(marketPrice)}</strong>
            </span>
          )}
        </div>

        {loadingProducts ? (
          <div className="space-y-3.5">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-44 rounded-2xl bg-white border border-gray-100 animate-pulse"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-gray-100">
            <p className="text-[13.5px] font-semibold text-gray-800">
              Belum ada produk yang cocok untuk jenis dan kisaran harga kendaraan ini.
            </p>
            <p className="text-[12px] text-gray-500 mt-1">
              Pastikan di backoffice ada produk aktif dengan jenis kendaraan & rentang harga yang sesuai.
            </p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredProducts.map((product) => {
              const isBenefitOpen = !!expandedBenefits[product.id];
              const isCompared = compareIds.includes(product.id);

              return (
                <div
                  key={product.id}
                  className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100"
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="bg-[#FCEBF3] text-[#D81B60] text-[11px] font-semibold px-3 py-1 rounded-full">
                      {product.coverageBadge}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleCompare(product.id)}
                      className={`flex items-center gap-2 px-3 py-1 rounded-lg border text-[12px] font-medium transition cursor-pointer ${
                        isCompared
                          ? 'bg-[#FCEBF3] border-[#D81B60] text-[#D81B60]'
                          : 'bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      <span>Bandingkan</span>
                      <span
                        className={`w-4 h-4 rounded flex items-center justify-center border ${
                          isCompared
                            ? 'bg-[#D81B60] border-[#D81B60] text-white'
                            : 'bg-white border-gray-300'
                        }`}
                      >
                        {isCompared && <Check size={11} strokeWidth={3} />}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center gap-3 pb-3.5 border-b border-gray-100">
                    <div className="w-15 h-11 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                      <ProductLogo
                        logo={product.logo}
                        provider={product.provider}
                        color={product.logoColor}
                        className="max-h-7 max-w-full object-contain"
                      />
                    </div>
                    <h2 className="text-[14.5px] font-bold text-gray-900">
                      {product.name}
                    </h2>
                  </div>

                  <div className="flex flex-wrap gap-2 py-3 border-b border-gray-100">
                    {product.highlights.map((hl) => (
                      <span
                        key={hl}
                        className="inline-flex items-center gap-1.5 bg-gray-50 text-gray-800 text-[11px] font-medium px-2.5 py-1 rounded-full"
                      >
                        <span className="w-3.5 h-3.5 rounded-full bg-[#2E7D32] text-white flex items-center justify-center shrink-0">
                          <Check size={9} strokeWidth={3} />
                        </span>
                        <span>{hl}</span>
                      </span>
                    ))}
                  </div>

                  <div className="py-3 flex items-end justify-between gap-2">
                    <span className="text-[13px] font-medium text-gray-800">
                      Premi
                    </span>
                    <div className="text-right">
                      <p className="text-[15.5px] font-bold text-gray-900 mt-0.5">
                        {product.price > 0
                          ? formatRupiah(product.price)
                          : 'Sesuai Polis'}
                        {product.price > 0 && (
                          <span className="text-[12px] font-normal text-gray-600">
                            / Tahun
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => toggleBenefit(product.id)}
                      className="h-[40px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[12.5px] flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <span>Lihat Manfaat Polis</span>
                      {isBenefitOpen ? (
                        <ChevronUp size={15} />
                      ) : (
                        <ChevronDown size={15} />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        router.push(
                          `/asuransi/kendaraan/${product.id}/beli?${queryVehicle}`
                        )
                      }
                      className="h-[40px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[12.5px] transition cursor-pointer"
                    >
                      Beli Sekarang
                    </button>
                  </div>

                  {isBenefitOpen && (
                    <div className="mt-3.5 rounded-xl overflow-hidden border border-gray-100">
                      <div
                        className="text-white text-[12.5px] font-bold px-3.5 py-2.5"
                        style={{
                          background:
                            'linear-gradient(90deg, #B81260 0%, #DF1B6B 100%)',
                        }}
                      >
                        Manfaat yang kamu dapat
                      </div>
                      <div className="bg-white px-3.5 py-3 text-[12px] text-gray-700 leading-relaxed">
                        {product.description ||
                          'Perlindungan menyeluruh sesuai ketentuan polis.'}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {compareIds.length > 0 ? (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-[0_-6px_24px_rgba(0,0,0,0.08)] z-30">
          <div className="max-w-3xl mx-auto">
            <div className="grid grid-cols-3 divide-x divide-gray-100 border-b border-gray-100">
              {[0, 1, 2].map((slotIdx) => {
                const item = comparedProducts[slotIdx];
                if (!item) {
                  return (
                    <div
                      key={slotIdx}
                      className="p-3 bg-gray-50/70 flex flex-col items-center justify-center text-center min-h-[78px]"
                    >
                      <FileText size={16} className="text-gray-400 mb-1" />
                      <span className="text-[10px] text-gray-400 leading-tight">
                        Pilih Produk
                        <br />
                        Asuransi lainnya
                      </span>
                    </div>
                  );
                }
                return (
                  <div
                    key={item.id}
                    className="p-3 relative flex flex-col items-center justify-center text-center min-h-[78px]"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCompare(item.id)}
                      className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#FCEBF3] text-[#D81B60] flex items-center justify-center cursor-pointer"
                    >
                      <X size={10} strokeWidth={3} />
                    </button>
                    <ProductLogo
                      logo={item.logo}
                      provider={item.provider}
                      color={item.logoColor}
                      className="h-5 object-contain mb-1"
                    />
                    <p className="text-[10.5px] font-medium text-gray-900 line-clamp-1">
                      {item.name}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="p-3 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCompareIds([])}
                className="h-[42px] rounded-xl bg-[#FCEBF3] hover:bg-[#f9dce9] text-[#D81B60] font-semibold text-[13.5px] transition cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={compareIds.length < 2}
                onClick={() => {
                  setActiveCompareId(compareIds[0]);
                  setIsCompareView(true);
                }}
                className={`h-[42px] rounded-xl font-semibold text-[13.5px] text-white transition cursor-pointer ${
                  compareIds.length >= 2
                    ? 'bg-[#D81B60] hover:bg-[#b81550]'
                    : 'bg-gray-300 cursor-not-allowed'
                }`}
              >
                Lihat Perbandingan
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-30">
          <div className="max-w-3xl mx-auto grid grid-cols-2 divide-x divide-gray-200 h-13">
            <button
              type="button"
              onClick={() => {
                setDraftCompanies(selectedCompanies);
                setActiveSheet('filter');
              }}
              className="flex items-center justify-center gap-2 text-[13.5px] font-semibold text-gray-900 hover:bg-gray-50 cursor-pointer"
            >
              <SlidersHorizontal size={16} />
              <span>
                Filter
                {selectedCompanies.length > 0
                  ? ` (${selectedCompanies.length})`
                  : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSheet('sort')}
              className="flex items-center justify-center gap-2 text-[13.5px] font-semibold text-gray-900 hover:bg-gray-50 cursor-pointer"
            >
              <ArrowUpDown size={16} />
              <span>Urutkan</span>
            </button>
          </div>
        </div>
      )}

      {activeSheet === 'filter' && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-end md:items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-t-3xl md:rounded-2xl p-5 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[16px] font-bold text-gray-900">Filter</h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="p-1 text-gray-700 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <p className="text-[13.5px] font-bold text-gray-900 mb-3">
              Perusahaan Asuransi
            </p>
            <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
              {companyOptions.map((company) => {
                const checked = draftCompanies.includes(company);
                return (
                  <label
                    key={company}
                    onClick={() =>
                      setDraftCompanies((prev) =>
                        prev.includes(company)
                          ? prev.filter((c) => c !== company)
                          : [...prev, company]
                      )
                    }
                    className="flex items-center gap-3 cursor-pointer select-none"
                  >
                    <span
                      className={`w-5 h-5 rounded flex items-center justify-center border transition ${
                        checked
                          ? 'bg-[#F5A623] border-[#F5A623] text-white'
                          : 'bg-white border-gray-300'
                      }`}
                    >
                      {checked && <Check size={13} strokeWidth={3} />}
                    </span>
                    <span className="text-[13.5px] text-gray-800">
                      {company}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-5 mt-4">
              <button
                type="button"
                onClick={() => setDraftCompanies([])}
                className="h-[44px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[14px] transition cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedCompanies(draftCompanies);
                  setActiveSheet(null);
                }}
                className="h-[44px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] transition cursor-pointer"
              >
                Terapkan
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSheet === 'category' && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-end md:items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-t-3xl md:rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[16px] font-bold text-gray-900">
                Kategori Asuransi Kendaraan
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="p-1 text-gray-700 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4 pb-2">
              {(
                [
                  'Semua Kategori',
                  'Comprehensive',
                  'Total Lost Only (TLO)',
                ] as const
              ).map((cat) => {
                const isSelected = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      setActiveSheet(null);
                    }}
                    className="w-full flex items-center gap-3 text-left cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        isSelected ? 'border-[#F5A623]' : 'border-gray-300'
                      }`}
                    >
                      {isSelected && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                      )}
                    </span>
                    <span className="text-[14px] font-medium text-gray-900">
                      {cat}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {activeSheet === 'edit_vehicle' && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-end md:items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-t-3xl md:rounded-2xl p-5 max-h-[88vh] flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[16px] font-bold text-gray-900">
                Ubah Data Kendaraan
              </h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="p-1 text-gray-700 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
              <SheetSelect
                label="Merk Mobil"
                value={draftVehicle.merk}
                options={editOptions.merks}
                onChange={(val) =>
                  setDraftVehicle({
                    ...draftVehicle,
                    merk: val,
                    model: '',
                    tipe: '',
                    tahun: '',
                  })
                }
              />
              <SheetSelect
                label="Model Mobil"
                value={draftVehicle.model}
                options={editOptions.models}
                onChange={(val) =>
                  setDraftVehicle({
                    ...draftVehicle,
                    model: val,
                    tipe: '',
                    tahun: '',
                  })
                }
              />
              <SheetSelect
                label="Tipe Mobil"
                value={draftVehicle.tipe}
                options={editOptions.tipes}
                onChange={(val) =>
                  setDraftVehicle({ ...draftVehicle, tipe: val, tahun: '' })
                }
              />
              <SheetSelect
                label="Plat Mobil"
                value={draftVehicle.plat}
                options={plateCodeOptions}
                allowCustomInput
                onChange={(val) =>
                  setDraftVehicle({ ...draftVehicle, plat: val.toUpperCase() })
                }
              />
              <SheetSelect
                label="Tahun Mobil"
                value={draftVehicle.tahun}
                options={editOptions.tahuns}
                onChange={(val) =>
                  setDraftVehicle({ ...draftVehicle, tahun: val })
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-5 mt-3">
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="h-[44px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[14px] transition cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                onClick={() => {
                  const normalized = {
                    ...draftVehicle,
                    plat: draftVehicle.plat.trim().toUpperCase(),
                  };
                  setVehicleData(normalized);
                  setActiveSheet(null);
                  const nextQs = new URLSearchParams(normalized).toString();
                  router.replace(`/asuransi/kendaraan/daftar?${nextQs}`);
                }}
                className="h-[44px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] transition cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSheet === 'sort' && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-end md:items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-t-3xl md:rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[16px] font-bold text-gray-900">Urutkan</h3>
              <button
                type="button"
                onClick={() => setActiveSheet(null)}
                className="p-1 text-gray-700 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
            <div className="space-y-4 pb-2">
              {[
                { key: 'default', label: 'Rekomendasi Terbaik' },
                { key: 'lowest', label: 'Harga Premi Terendah' },
                { key: 'highest', label: 'Harga Premi Tertinggi' },
              ].map((opt) => {
                const isSelected = sortBy === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      setSortBy(opt.key as typeof sortBy);
                      setActiveSheet(null);
                    }}
                    className="w-full flex items-center gap-3 text-left cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        isSelected ? 'border-[#F5A623]' : 'border-gray-300'
                      }`}
                    >
                      {isSelected && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                      )}
                    </span>
                    <span className="text-[14px] font-medium text-gray-900">
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ProductLogo({
  logo,
  provider,
  color,
  className,
}: {
  logo: string;
  provider: string;
  color?: string;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [logo]);

  const isUrl =
    logo.startsWith('/') ||
    logo.startsWith('http://') ||
    logo.startsWith('https://') ||
    logo.startsWith('data:');

  if (isUrl && !broken) {
    return (
      <img
        src={logo}
        alt={provider}
        onError={() => setBroken(true)}
        className={className}
      />
    );
  }

  const initials = (provider || 'AS')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <span
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[10px] font-extrabold text-white"
      style={{ backgroundColor: color || '#0284C7' }}
    >
      {initials || 'AS'}
    </span>
  );
}

function SheetSelect({
  label,
  value,
  options,
  onChange,
  allowCustomInput = false,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
  allowCustomInput?: boolean;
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

  const cleanVal = value.trim().toUpperCase();
  const filtered =
    allowCustomInput && cleanVal
      ? options.filter((o) => o.toUpperCase().startsWith(cleanVal))
      : options;

  return (
    <div className="relative" ref={containerRef}>
      {allowCustomInput ? (
        <div
          onClick={() => setIsOpen(true)}
          className={`bg-white rounded-xl px-4 h-[54px] border transition-all flex items-center justify-between gap-2 cursor-text ${
            isOpen
              ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15'
              : 'border-gray-200 hover:border-gray-300'
          }`}
        >
          <div className="min-w-0 flex-1 flex flex-col justify-center">
            <span className="block text-[10.5px] text-gray-400 leading-none mb-1">
              {label}
            </span>
            <input
              type="text"
              maxLength={12}
              value={value}
              onFocus={() => setIsOpen(true)}
              onChange={(e) =>
                onChange(
                  e.target.value.replace(/[^a-zA-Z0-9\s]/g, '').toUpperCase()
                )
              }
              className="w-full text-[13px] font-medium text-gray-900 bg-transparent focus:outline-none"
            />
          </div>
          <ChevronDown
            size={17}
            className={`shrink-0 transition-transform ${
              isOpen ? 'rotate-180 text-[#D81B60]' : 'text-gray-600'
            }`}
          />
        </div>
      ) : (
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
            <span className="block text-[10.5px] text-gray-400 leading-none mb-1">
              {label}
            </span>
            <span className="block text-[13px] font-medium text-gray-900 truncate">
              {value || `Pilih ${label}`}
            </span>
          </div>
          <ChevronDown
            size={17}
            className={`shrink-0 transition-transform ${
              isOpen ? 'rotate-180 text-[#D81B60]' : 'text-gray-600'
            }`}
          />
        </button>
      )}

      {isOpen && filtered.length > 0 && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.12)] border border-gray-100 py-1.5 z-50 max-h-48 overflow-y-auto">
          {filtered.map((opt) => {
            const isSelected = value.toUpperCase() === opt.toUpperCase();
            return (
              <button
                key={opt}
                type="button"
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                className={`w-full px-4 py-2 text-left text-[13px] flex items-center justify-between cursor-pointer ${
                  isSelected
                    ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                    : 'text-gray-700 hover:bg-gray-50 font-medium'
                }`}
              >
                <span className="truncate pr-2">{opt}</span>
                {isSelected && <Check size={14} className="text-[#D81B60]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function DaftarAsuransiKendaraanPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <DaftarAsuransiKendaraanContent />
    </Suspense>
  );
}