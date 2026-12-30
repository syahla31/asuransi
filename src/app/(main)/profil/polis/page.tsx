'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ChevronDown, Check, FileX2 } from 'lucide-react';
import { getParticipantToken, notifyParticipantUnauthorized } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL;

type PolicyMainTab = 'diajukan' | 'aktif' | 'kedaluwarsa';

interface PolicyItem {
  id: string;
  policyNumber: string;
  tab: PolicyMainTab | 'nonaktif';
  category: string;
  provider: string;
  providerLogo: string;
  productName: string;
  period: string;
  coverageType: string;
  price: number;
  validUntil: string;
  status: string;
  rawStatus?: string;
  claimEligibility?: {
    canClaim?: boolean;
    hasCompletedFinal?: boolean;
  };
}

const TABS: { key: PolicyMainTab; label: string }[] = [
  { key: 'diajukan', label: 'Diajukan' },
  { key: 'aktif', label: 'Aktif' },
  { key: 'kedaluwarsa', label: 'Kedaluwarsa' },
];

const STATUS_FILTERS = [
  'Semua Status',
  'Menunggu pembayaran',
  'Permohonan Asuransi',
  'Permohonan Diterima',
  'Permohonan Ditolak',
];

const FALLBACK_CATEGORIES = [
  'Asuransi Kendaraan',
  'Asuransi Kecelakaan',
  'Asuransi Perjalanan',
];

export default function PolisSayaPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<PolicyMainTab>('diajukan');
  const [selectedStatus, setSelectedStatus] = useState('Semua Status');
  const [selectedCategory, setSelectedCategory] = useState('Semua Asuransi');
  const [openDropdown, setOpenDropdown] = useState<'status' | 'category' | null>(null);
  const [categories, setCategories] = useState<string[]>(FALLBACK_CATEGORIES);
  const [policies, setPolicies] = useState<PolicyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const filterBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      setOpenDropdown(null);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const token = getParticipantToken();
    if (!token || !API_BASE) return;

    fetch(`${API_BASE}/api/v1/policies/categories`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const rows: string[] = Array.isArray(payload?.data) ? payload.data : [];
        if (rows.length > 0) {
          setCategories(rows);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const token = getParticipantToken();
    if (!token || !API_BASE) {
      setPolicies([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const params = new URLSearchParams({
      tab: activeTab,
      category: selectedCategory,
      ...(activeTab === 'diajukan' ? { status: selectedStatus } : {}),
    });

    fetch(`${API_BASE}/api/v1/policies?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
      .then((res) => {
        if (res.status === 401) {
          notifyParticipantUnauthorized('session_expired', token);
          return Promise.reject();
        }
        return res.ok ? res.json() : Promise.reject();
      })
      .then((payload) => {
        if (!active) return;
        const rows: PolicyItem[] = Array.isArray(payload?.data) ? payload.data : [];
        // Tab Kedaluwarsa hanya untuk polis yang habis masa berlakunya,
        // bukan polis yang ditutup karena klaim manfaat final telah selesai.
        const filtered = rows.filter((pol) => {
          if (pol.tab === 'nonaktif') return false;
          if (pol.claimEligibility?.hasCompletedFinal) return false;
          if (
            activeTab === 'kedaluwarsa' &&
            pol.status.toLowerCase().includes('klaim selesai')
          ) {
            return false;
          }
          return true;
        });
        setPolicies(filtered);
      })
      .catch(() => {
        if (!active) return;
        setPolicies([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, selectedCategory, selectedStatus]);

  const categoryOptions = useMemo(() => {
    const merged = new Set<string>([
      'Semua Asuransi',
      ...categories,
      ...policies.map((p) => p.category).filter(Boolean),
    ]);
    return Array.from(merged);
  }, [categories, policies]);

  const getStatusColor = (status: string) => {
    const s = status.toLowerCase();
    if (s.includes('menunggu') || s.includes('permohonan asuransi')) return 'text-[#F5A623]';
    if (s.includes('diterima') || s === 'aktif') return 'text-[#2E7D32]';
    return 'text-[#D32F2F]';
  };

  const formatPeriodDisplay = (raw: string) =>
    (raw || '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b(\w)/g, (ch) => ch.toUpperCase()) || '-';

  const formatValidUntilDisplay = (pol: PolicyItem) => {
    const rawSt = (pol.rawStatus || '').toUpperCase().trim();
    const dispSt = (pol.status || '').toLowerCase().trim();
    if (
      rawSt === 'SUBMITTED' ||
      rawSt === 'REVIEW' ||
      rawSt === 'IN_REVIEW' ||
      rawSt === 'PENDING_REVIEW' ||
      dispSt === 'permohonan asuransi'
    ) {
      return '-';
    }
    return pol.validUntil || '-';
  };

  return (
    <div className="min-h-dvh bg-[#F7F7F7] pb-12">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setOpenDropdown(null);
              router.back();
            }}
            className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <span className="text-[15.5px] font-semibold text-gray-900">Kembali</span>
        </div>
      </header>

      <section
        className="w-full px-4 md:px-6 text-white relative overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #830958 0%, #B81260 100%)' }}
      >
        <div className="max-w-4xl mx-auto min-h-[84px] md:min-h-[92px] flex items-center justify-between gap-4 relative">
          <h1 className="text-[20px] md:text-2xl font-bold tracking-tight whitespace-nowrap relative z-10 py-6 pr-6">
            Polis Saya
          </h1>
          <img
            src="/images/POLIS.png"
            alt="Ilustrasi Polis"
            className="h-[80px] md:h-[88px] w-auto object-contain object-right-bottom shrink-0 self-end pointer-events-none select-none"
          />
        </div>
      </section>

      <div className="bg-white border-b border-gray-200 sticky top-14 z-20">
        <div className="max-w-4xl mx-auto grid grid-cols-3">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setOpenDropdown(null);
                }}
                className={`py-3.5 text-[13px] font-semibold text-center relative transition-colors cursor-pointer ${
                  isActive ? 'text-[#D81B60]' : 'text-gray-700 hover:text-gray-900'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#D81B60]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 md:px-6 pt-4">
        <div
          ref={filterBarRef}
          className={`grid gap-2.5 mb-4 ${
            activeTab === 'diajukan' ? 'grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {activeTab === 'diajukan' && (
            <div className="relative">
              <button
                type="button"
                onClick={() =>
                  setOpenDropdown((prev) => (prev === 'status' ? null : 'status'))
                }
                className={`w-full bg-white border rounded-full px-4 py-2.5 text-[12.5px] font-medium flex items-center justify-between gap-2 shadow-2xs transition-all cursor-pointer ${
                  openDropdown === 'status'
                    ? 'border-[#F5A623] ring-2 ring-[#F5A623]/15 text-[#C9820A]'
                    : 'border-gray-200 text-gray-800 hover:border-gray-300'
                }`}
              >
                <span className="truncate">
                  {selectedStatus === 'Semua Status' ? 'Status' : selectedStatus}
                </span>
                <ChevronDown size={16} className="shrink-0" />
              </button>

              {openDropdown === 'status' && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-2xl shadow-lg border border-gray-100 py-1.5 z-30">
                  {STATUS_FILTERS.map((st) => {
                    const isSelected = selectedStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          setSelectedStatus(st);
                          setOpenDropdown(null);
                        }}
                        className={`w-full px-4 py-2.5 text-left text-[12px] flex items-center justify-between cursor-pointer ${
                          isSelected
                            ? 'bg-[#FFF6E5] text-[#C9820A] font-semibold'
                            : 'text-gray-700 hover:bg-[#FFF6E5]/55 font-medium'
                        }`}
                      >
                        <span>{st}</span>
                        {isSelected && <Check size={14} className="text-[#C9820A]" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenDropdown((prev) => (prev === 'category' ? null : 'category'))
              }
              className={`w-full bg-white border rounded-full px-4 py-2.5 text-[12.5px] font-medium flex items-center justify-between gap-2 shadow-2xs transition-all cursor-pointer ${
                openDropdown === 'category'
                  ? 'border-[#F5A623] ring-2 ring-[#F5A623]/15 text-[#C9820A]'
                  : 'border-gray-200 text-gray-800 hover:border-gray-300'
              }`}
            >
              <span className="truncate">{selectedCategory}</span>
              <ChevronDown size={16} className="shrink-0" />
            </button>

            {openDropdown === 'category' && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-2xl shadow-lg border border-gray-100 py-1.5 z-30">
                {categoryOptions.map((category) => {
                  const isSelected = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(category);
                        setOpenDropdown(null);
                      }}
                      className={`w-full px-4 py-2.5 text-left text-[12px] flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-[#FFF6E5] text-[#C9820A] font-semibold'
                          : 'text-gray-700 hover:bg-[#FFF6E5]/55 font-medium'
                      }`}
                    >
                      <span>{category}</span>
                      {isSelected && <Check size={14} className="text-[#C9820A]" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="space-y-3.5">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-36 rounded-2xl bg-white border border-gray-100 animate-pulse"
              />
            ))}
          </div>
        ) : policies.length === 0 ? (
          <div className="py-24 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-gray-200/70 text-gray-400 flex items-center justify-center mb-3">
              <FileX2 size={32} />
            </div>
            <p className="text-[13px] font-medium text-gray-400">Tidak ada polis</p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {policies.map((pol) => (
              <Link
                key={pol.id}
                href={`/profil/polis/${pol.id}`}
                onClick={() => setOpenDropdown(null)}
                className="block bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 hover:border-gray-200 transition"
              >
                <div className="mb-3">
                  <span className="inline-block bg-[#FFF3DF] text-[#F5A623] text-[11px] font-semibold px-3 py-1 rounded-full">
                    {pol.category}
                  </span>
                </div>

                <div className="flex items-center gap-4 pb-4 border-b border-gray-100/90">
                  <div className="w-16 h-12 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-2 shrink-0">
                    {pol.providerLogo ? (
                      <img
                        src={pol.providerLogo}
                        alt={pol.productName}
                        className="max-h-8 max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[11.5px] font-extrabold text-[#0284C7]">
                        {(pol.provider || 'AS').slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-bold text-gray-900 truncate leading-snug">
                      {pol.productName}
                    </h3>
                    <p className="text-[12px] text-gray-600 mt-1">
                      Periode Perlindungan :{' '}
                      <span className="font-bold text-gray-900">
                        {formatPeriodDisplay(pol.period)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-3.5 flex items-center justify-between gap-4 text-[12px]">
                  <div>
                    <p className="text-gray-500">Status Polis</p>
                    <p className={`font-bold mt-0.5 ${getStatusColor(pol.status)}`}>
                      {pol.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-gray-500">Berlaku sampai</p>
                    <p className="font-bold text-gray-900 mt-0.5">
                      {formatValidUntilDisplay(pol)}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}