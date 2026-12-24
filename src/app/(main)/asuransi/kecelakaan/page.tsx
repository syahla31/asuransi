'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Check,
  X,
  FileText,
  Plus,
  SlidersHorizontal,
  ArrowUpDown,
} from 'lucide-react';
import { BannerItem, fetchPublicBanners } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL;

interface AccidentBenefit {
  risk: string;
  coverage: string;
  isCheck?: boolean;
}

interface AccidentPlanItem {
  planName: string;
  premi: number;
  protectionPeriod: string;
  maxPurchase: string;
  features: string[];
  benefits: AccidentBenefit[];
}

interface AccidentProductItem {
  id: string;
  name: string;
  provider: string;
  logo: string;
  logoColor?: string;
  periodLabel: string;
  price: number;
  description?: string;
  terms?: string[];
  exclusions?: string[];
  plans: AccidentPlanItem[];
}

function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

function parsePeriodDays(label: string): number {
  const lower = (label || '').toLowerCase();
  const num = parseInt(lower.replace(/[^\d]/g, ''), 10) || 1;
  if (lower.includes('tahun')) return num * 365;
  if (lower.includes('bulan')) return num * 30;
  if (lower.includes('minggu')) return num * 7;
  return num;
}

function ProviderLogo({
  logo,
  provider,
  color,
  imgClassName = 'h-9 w-auto max-w-[104px] object-contain',
}: {
  logo: string;
  provider: string;
  color?: string;
  imgClassName?: string;
}) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [logo]);

  const isUrl =
    !!logo &&
    (logo.startsWith('/') ||
      logo.startsWith('http://') ||
      logo.startsWith('https://') ||
      logo.startsWith('data:'));

  if (isUrl && !broken) {
    return (
      <img
        src={logo}
        alt={provider}
        onError={() => setBroken(true)}
        className={imgClassName}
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
      className="inline-flex h-7 px-2 items-center justify-center rounded-md text-[10px] font-extrabold text-white"
      style={{ backgroundColor: color || '#0284C7' }}
    >
      {initials || 'AS'}
    </span>
  );
}

function CariAsuransiKecelakaanContent() {
  const router = useRouter();

  const [products, setProducts] = useState<AccidentProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [heroBanner, setHeroBanner] = useState<BannerItem | null>(null);

  useEffect(() => {
    let active = true;
    fetchPublicBanners('kecelakaan')
      .then((rows) => {
        if (!active || rows.length === 0) return;
        setHeroBanner(rows[0]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const [selectedCompanies, setSelectedCompanies] = useState<string[]>([]);
  const [draftCompanies, setDraftCompanies] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<
    'default' | 'lowest' | 'highest' | 'shortest'
  >('default');
  const [activeSheet, setActiveSheet] = useState<'filter' | 'sort' | null>(
    null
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

  useEffect(() => {
    let active = true;
    setLoading(true);

    fetch(`${API_BASE}/api/v1/accident/products`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        setProducts(rows);
      })
      .catch(() => {
        if (!active) return;
        setProducts([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const companyOptions = useMemo(() => {
    return Array.from(
      new Set(products.map((p) => p.provider).filter(Boolean))
    ).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products
      .filter((item) => {
        if (selectedCompanies.length === 0) return true;
        return selectedCompanies.includes(item.provider);
      })
      .sort((a, b) => {
        if (sortBy === 'lowest') return a.price - b.price;
        if (sortBy === 'highest') return b.price - a.price;
        if (sortBy === 'shortest') {
          return (
            parsePeriodDays(a.periodLabel) - parsePeriodDays(b.periodLabel)
          );
        }
        return 0;
      });
  }, [products, selectedCompanies, sortBy]);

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

  const comparedProducts = products.filter((p) => compareIds.includes(p.id));

  if (isCompareView) {
    const currentProduct =
      comparedProducts.find((p) => p.id === activeCompareId) ||
      comparedProducts[0] ||
      products[0];

    if (!currentProduct) return null;

    const firstPlan = currentProduct.plans?.[0];

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-6">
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
                        if (nextIds.length === 0) setIsCompareView(false);
                        else if (activeCompareId === item.id)
                          setActiveCompareId(nextIds[0]);
                      }}
                      className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-[#FCEBF3] text-[#D81B60] flex items-center justify-center cursor-pointer"
                    >
                      <X size={11} strokeWidth={2.5} />
                    </button>

                    <div className="h-9 flex items-center justify-center mt-1">
                      <ProviderLogo
                        logo={item.logo}
                        provider={item.provider}
                        color={item.logoColor}
                        imgClassName="max-h-7 max-w-[76px] object-contain"
                      />
                    </div>
                    <p className="text-[11px] text-gray-800 line-clamp-1 w-full mt-1">
                      {item.name}
                    </p>
                    <p className="text-[10.5px] font-bold text-gray-900 mt-0.5">
                      {item.price > 0
                        ? formatRupiah(item.price)
                        : 'Sesuai Polis'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl p-3.5 border border-gray-100">
                <p className="text-[11.5px] text-gray-500">
                  Periode Perlindungan
                </p>
                <p className="text-[14px] font-bold text-gray-900 mt-1">
                  {firstPlan?.protectionPeriod || currentProduct.periodLabel}
                </p>
              </div>
              <div className="bg-white rounded-2xl p-3.5 border border-gray-100">
                <p className="text-[11.5px] text-gray-500">
                  Maksimal Pembelian
                </p>
                <p className="text-[14px] font-bold text-gray-900 mt-1">
                  {firstPlan?.maxPurchase || '1 Polis'}
                </p>
              </div>
            </div>

            {firstPlan?.benefits && firstPlan.benefits.length > 0 && (
              <div className="rounded-2xl overflow-hidden border border-gray-100">
                <div
                  className="text-white text-[13px] font-bold px-4 py-3"
                  style={{
                    background:
                      'linear-gradient(90deg, #B81260 0%, #DF1B6B 100%)',
                  }}
                >
                  Manfaat Perlindungan
                </div>
                <div className="bg-white divide-y divide-gray-100 text-[12.5px]">
                  {firstPlan.benefits.map((b, idx) => (
                    <div
                      key={idx}
                      className="px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <span className="text-gray-700">{b.risk}</span>
                      <span className="font-bold text-gray-900 text-right">
                        {b.coverage || 'Terjamin'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {[
              {
                key: 'snk',
                title: 'Syarat dan Ketentuan',
                body:
                  currentProduct.terms && currentProduct.terms.length > 0
                    ? currentProduct.terms.join('\n')
                    : 'Polis aktif setelah pembayaran premi terverifikasi.',
              },
              {
                key: 'pengecualian',
                title: 'Pengecualian',
                body:
                  currentProduct.exclusions &&
                  currentProduct.exclusions.length > 0
                    ? currentProduct.exclusions.join('\n')
                    : 'Mengikuti ketentuan pengecualian umum polis.',
              },
            ].map((sec) => {
              const isOpen = !!openCompareInfo[sec.key];
              return (
                <div
                  key={sec.key}
                  className="bg-white rounded-2xl border border-gray-100 overflow-hidden"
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
                    <div className="px-4 pb-3.5 pt-2 border-t border-gray-100 text-[12px] text-gray-600 whitespace-pre-line leading-relaxed">
                      {sec.body}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-6">
          <button
            type="button"
            onClick={() =>
              router.push(`/asuransi/kecelakaan/${currentProduct.id}/beli`)
            }
            className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
          >
            Beli Sekarang
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col pb-32">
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
            Cari Asuransi Kecelakaan
          </h1>
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3.5">
        <div
          className="rounded-2xl text-white px-5 py-4 flex items-center justify-between gap-4"
          style={{
            background: heroBanner?.bg_color || '#F5A623',
          }}
        >
          <div>
            <h2 className="text-[16px] font-bold">
              {heroBanner?.title || 'Asuransi Kecelakaan Diri'}
            </h2>
            <p className="text-[12px] text-white/95 mt-0.5 leading-relaxed">
              {heroBanner?.subtitle ||
                'Dapatkan perlindungan finansial ketika terjadi risiko tidak terduga'}
            </p>
          </div>
          <div className="w-14 h-14 rounded-2xl bg-[#FFF6E5] flex items-center justify-center p-2 shrink-0">
            <img
              src={heroBanner?.image_url || '/images/kecelakaan.png'}
              alt={heroBanner?.title || 'Asuransi Kecelakaan Diri'}
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        {selectedCompanies.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setSelectedCompanies([])}
              className="inline-flex items-center gap-1.5 bg-white border border-[#D81B60] text-[#D81B60] text-[11.5px] font-medium px-3 py-1 rounded-full hover:bg-[#FCEBF3] transition cursor-pointer"
            >
              <span>Hapus Filter ({selectedCompanies.length})</span>
              <X size={13} />
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-3.5">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-44 rounded-2xl bg-white border border-gray-100 animate-pulse"
              />
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-gray-100 text-[13px] text-gray-600">
            {products.length === 0
              ? 'Belum ada produk asuransi kecelakaan aktif di database.'
              : 'Tidak ada produk yang cocok dengan filter yang dipilih.'}
          </div>
        ) : (
          filteredProducts.map((product) => {
            const isOpen = !!expandedBenefits[product.id];
            const isCompared = compareIds.includes(product.id);
            const firstPlan = product.plans?.[0];

            return (
              <div
                key={product.id}
                className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100"
              >
                <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-gray-100">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-10 min-w-[64px] max-w-[104px] flex items-center justify-start shrink-0">
                      <ProviderLogo
                        logo={product.logo}
                        provider={product.provider}
                        color={product.logoColor}
                      />
                    </div>
                    <h3 className="text-[15px] font-bold text-gray-900 truncate">
                      {product.name}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleCompare(product.id)}
                    className={`flex items-center gap-2 px-3 py-1 rounded-lg border text-[12px] font-medium shrink-0 transition cursor-pointer ${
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

                <div className="py-3 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-gray-400">
                      Periode Perlindungan
                    </p>
                    <p className="text-[13px] font-medium text-gray-800 mt-0.5">
                      {product.periodLabel}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-gray-400">Premi</p>
                    <p className="text-[15.5px] font-bold text-gray-900 mt-0.5">
                      {product.price > 0
                        ? formatRupiah(product.price)
                        : 'Sesuai Polis'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => toggleBenefit(product.id)}
                    className="h-[40px] rounded-xl border border-[#F5A623]/60 bg-white hover:bg-[#FFF4E0]/60 text-[#F5A623] font-semibold text-[12.5px] flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <span>Lihat Manfaat Polis</span>
                    {isOpen ? (
                      <ChevronUp size={15} />
                    ) : (
                      <ChevronDown size={15} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      router.push(`/asuransi/kecelakaan/${product.id}/beli`)
                    }
                    className="h-[40px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[12.5px] transition cursor-pointer"
                  >
                    Beli Sekarang
                  </button>
                </div>

                {isOpen && (
                  <div className="mt-3.5 rounded-xl overflow-hidden border border-gray-100">
                    <div
                      className="text-white text-[12.5px] font-bold px-3.5 py-2.5"
                      style={{
                        background:
                          'linear-gradient(90deg, #B81260 0%, #DF1B6B 100%)',
                      }}
                    >
                      Manfaat yang kamu dapat ({firstPlan?.planName || 'Plan 1'})
                    </div>
                    <div className="bg-white divide-y divide-gray-100 text-[12px]">
                      {firstPlan?.benefits && firstPlan.benefits.length > 0 ? (
                        firstPlan.benefits.map((b, idx) => (
                          <div
                            key={idx}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                          >
                            <span className="text-gray-700">{b.risk}</span>
                            <span className="font-semibold text-gray-900 text-right">
                              {b.coverage || 'Terjamin'}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="px-3.5 py-3 text-gray-700">
                          {product.description ||
                            'Perlindungan kecelakaan diri sesuai ketentuan polis.'}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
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
                      <FileText size={15} className="text-gray-400 mb-1" />
                      <span className="text-[10px] text-gray-400">
                        Pilih Produk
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
                    <div className="h-6 flex items-center justify-center mb-1">
                      <ProviderLogo
                        logo={item.logo}
                        provider={item.provider}
                        color={item.logoColor}
                        imgClassName="max-h-5 max-w-[72px] object-contain"
                      />
                    </div>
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
                className="h-[42px] rounded-xl bg-[#FCEBF3] text-[#D81B60] font-semibold text-[13.5px] cursor-pointer"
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
                className={`h-[42px] rounded-xl font-semibold text-[13.5px] text-white cursor-pointer ${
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
              {companyOptions.length === 0 ? (
                <p className="text-[12.5px] text-gray-400">
                  Belum ada perusahaan asuransi tersedia.
                </p>
              ) : (
                companyOptions.map((company) => {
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
                })
              )}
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
                { key: 'shortest', label: 'Periode Perlindungan Terpendek' },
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

export default function CariAsuransiKecelakaanPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <CariAsuransiKecelakaanContent />
    </Suspense>
  );
}