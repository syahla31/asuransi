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
    return () => document.removeEventListener('mousedown', handleOutside);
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

  return (
    <div className="min-h-dvh bg-[#F7F7F7] pb-12">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <span className="text-[15.5px] font-semibold text-gray-900">Kembali</span>
        </div>
      </header>

      <section
        className="w-full py-6 px-4 md:px-6 text-white relative overflow-hidden"
        style={{ background: 'linear-gradient(135deg, #830958 0%, #B81260 100%)' }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <h1 className="text-[20px] md:text-2xl font-bold tracking-tight">Polis Saya</h1>
          <img
            src="/images/logo.svg"
            alt="Logo Proteksi Online"
            className="w-14 h-14 md:w-16 md:h-16 object-contain"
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
                    ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15 text-[#D81B60]'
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
                            ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                            : 'text-gray-700 hover:bg-gray-50 font-medium'
                        }`}
                      >
                        <span>{st}</span>
                        {isSelected && <Check size={14} className="text-[#D81B60]" />}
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
                  ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15 text-[#D81B60]'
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
                          ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                          : 'text-gray-700 hover:bg-gray-50 font-medium'
                      }`}
                    >
                      <span>{category}</span>
                      {isSelected && <Check size={14} className="text-[#D81B60]" />}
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
                className="block bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 hover:border-gray-200 transition"
              >
                <div className="mb-3">
                  <span className="inline-block bg-[#FFF3DF] text-[#F5A623] text-[11px] font-semibold px-3 py-1 rounded-full">
                    {pol.category}
                  </span>
                </div>

                <div className="flex items-center gap-3.5 pb-3.5 border-b border-gray-100">
                  <div className="w-14 h-11 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                    {pol.providerLogo ? (
                      <img
                        src={pol.providerLogo}
                        alt={pol.productName}
                        className="max-h-7 max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-[11px] font-extrabold text-[#0284C7]">
                        {(pol.provider || 'AS').slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-gray-900 truncate">
                      {pol.productName}
                    </h3>
                    <p className="text-[12px] text-gray-600 mt-0.5">
                      Periode Perlindungan :{' '}
                      <span className="font-bold text-gray-900">{pol.period}</span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-between text-[12px]">
                  <div>
                    <p className="text-gray-500">Status Polis</p>
                    <p className={`font-bold mt-0.5 ${getStatusColor(pol.status)}`}>
                      {pol.status}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-gray-500">Berlaku sampai</p>
                    <p className="font-bold text-gray-900 mt-0.5">{pol.validUntil}</p>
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