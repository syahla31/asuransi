'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { ChevronDown, FileX2, Check } from 'lucide-react';
import { getParticipantToken, notifyParticipantUnauthorized } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL;

type TransactionStatus = 'belum_bayar' | 'berhasil' | 'dibatalkan';

interface TransactionItem {
  id: string;
  policyId: string;
  transactionNumber: string;
  category: string;
  provider: string;
  providerLogo: string;
  productName: string;
  basePremium: number;
  platformFee: number;
  totalPayment: number;
  paymentMethod: string;
  status: TransactionStatus;
  rawStatus?: string;
  isExpired?: boolean;
  expiredAt?: string;
  dueDate: string;
  transactionTime: string;
  paymentTime?: string;
  cancelTime?: string;
}

const TABS: { key: TransactionStatus; label: string; subtitle: string }[] = [
  { key: 'belum_bayar', label: 'Belum Bayar', subtitle: 'Transaksi Belum Bayar' },
  { key: 'berhasil', label: 'Berhasil', subtitle: 'Transaksi Berhasil' },
  { key: 'dibatalkan', label: 'Dibatalkan', subtitle: 'Transaksi Dibatalkan' },
];

const FALLBACK_CATEGORIES = [
  'Asuransi Kendaraan',
  'Asuransi Kecelakaan',
  'Asuransi Perjalanan',
];

function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount || 0).toLocaleString('id-ID');
}

function ProviderLogo({ logo, provider }: { logo: string; provider: string }) {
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
        className="max-h-9 max-w-full object-contain"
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
    <span className="inline-flex h-8 px-2 items-center justify-center rounded-lg bg-[#0284C7] text-[10.5px] font-extrabold text-white">
      {initials || 'AS'}
    </span>
  );
}

export default function RiwayatTransaksiPage() {
  const [activeTab, setActiveTab] = useState<TransactionStatus>('belum_bayar');
  const [selectedCategory, setSelectedCategory] = useState('Semua Asuransi');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [categories, setCategories] = useState<string[]>(FALLBACK_CATEGORIES);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const currentTabInfo = TABS.find((t) => t.key === activeTab)!;

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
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
      setTransactions([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const params = new URLSearchParams({
      status: activeTab,
      category: selectedCategory,
    });

    fetch(`${API_BASE}/api/v1/transactions?${params.toString()}`, {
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
        setTransactions(Array.isArray(payload?.data) ? payload.data : []);
      })
      .catch(() => {
        if (!active) return;
        setTransactions([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, selectedCategory]);

  const categoryOptions = useMemo(() => {
    const merged = new Set<string>([
      'Semua Asuransi',
      ...categories,
      ...transactions.map((t) => t.category).filter(Boolean),
    ]);
    return Array.from(merged);
  }, [categories, transactions]);

  return (
    <div className="min-h-screen bg-[#F7F7F7] pb-24">
      <section
        className="w-full pt-7 pb-6 px-4 md:px-6 text-white"
        style={{
          background: 'linear-gradient(180deg, #830958 0%, #A80E5D 75%, #B81260 100%)',
        }}
      >
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <h1 className="text-[19px] md:text-2xl font-bold tracking-tight">
            Riwayat Transaksi
          </h1>
          <img
            src="/images/logo.svg"
            alt="Logo Proteksi Online"
            className="w-11 h-11 md:w-12 md:h-12 object-contain"
          />
        </div>
      </section>

      <div className="bg-white border-b border-gray-200 sticky top-0 md:top-16 z-20">
        <div className="max-w-4xl mx-auto grid grid-cols-3">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`py-3.5 text-[12.5px] md:text-sm font-semibold text-center relative transition-colors cursor-pointer ${
                  isActive ? 'text-[#D81B60]' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-[#D81B60]" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 md:px-6 pt-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-[13.5px] md:text-sm font-bold text-gray-900">
            {currentTabInfo.subtitle}
          </h2>

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setIsDropdownOpen((prev) => !prev)}
              className={`bg-white border rounded-xl px-3.5 py-2 text-[12px] font-medium flex items-center justify-between gap-2.5 min-w-[165px] shadow-2xs transition-all cursor-pointer ${
                isDropdownOpen
                  ? 'border-[#D81B60] ring-2 ring-[#D81B60]/15 text-[#D81B60]'
                  : 'border-gray-200 text-gray-700 hover:border-gray-300'
              }`}
            >
              <span className="truncate">{selectedCategory}</span>
              <ChevronDown
                size={15}
                className={`shrink-0 transition-transform duration-200 ${
                  isDropdownOpen ? 'rotate-180 text-[#D81B60]' : 'text-gray-400'
                }`}
              />
            </button>

            {isDropdownOpen && (
              <div className="absolute right-0 mt-1.5 w-48 bg-white rounded-xl shadow-[0_10px_25px_rgba(0,0,0,0.08)] border border-gray-100 py-1.5 z-30">
                {categoryOptions.map((category) => {
                  const isSelected = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(category);
                        setIsDropdownOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left text-[12px] flex items-center justify-between transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#FCEBF3] text-[#D81B60] font-semibold'
                          : 'text-gray-700 hover:bg-gray-50 font-medium'
                      }`}
                    >
                      <span>{category}</span>
                      {isSelected && (
                        <Check size={14} className="text-[#D81B60] shrink-0" strokeWidth={2.5} />
                      )}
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
                className="h-32 rounded-2xl bg-white border border-gray-100 animate-pulse"
              />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="py-24 flex flex-col items-center justify-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-gray-200/70 text-gray-400 flex items-center justify-center mb-3">
              <FileX2 size={32} />
            </div>
            <p className="text-[13px] font-medium text-gray-400">Tidak ada transaksi</p>
          </div>
        ) : (
          <div className="space-y-3.5">
            {transactions.map((trx) => (
              <div
                key={trx.id}
                className="bg-white rounded-2xl p-4 shadow-xs border border-gray-100"
              >
                <Link
                  href={`/transaksi/${trx.id}`}
                  className="flex items-center gap-3.5 pb-3.5 border-b border-gray-100"
                >
                  <div className="w-14 h-10 flex items-center justify-center shrink-0">
                    <ProviderLogo logo={trx.providerLogo} provider={trx.provider} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[14px] font-bold text-gray-900 truncate">
                      {trx.productName}
                    </h3>
                    <div className="flex items-center justify-between gap-2 mt-1">
                      <span className="text-[11.5px] text-gray-400">Total Pembayaran</span>
                      <span className="text-[13.5px] font-bold text-gray-900">
                        {formatRupiah(trx.totalPayment)}
                      </span>
                    </div>
                  </div>
                </Link>

                {trx.status === 'belum_bayar' && !trx.isExpired && (
                  <div className="pt-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-gray-400">Bayar Sebelum:</p>
                      <p className="text-[11.5px] font-semibold text-[#F5A623] mt-0.5">
                        {trx.dueDate}
                      </p>
                    </div>
                    <Link
                      href={`/transaksi/${trx.id}`}
                      className="bg-[#F5A623] hover:bg-[#e59819] text-white text-[12px] font-semibold px-4 py-2 rounded-lg transition shrink-0"
                    >
                      Bayar Sekarang
                    </Link>
                  </div>
                )}

                {trx.status === 'berhasil' && (
                  <div className="pt-3 flex justify-end">
                    <Link
                      href={`/transaksi/${trx.id}`}
                      className="text-[12px] font-semibold text-[#2E7D32]"
                    >
                      Transaksi Berhasil
                    </Link>
                  </div>
                )}

                {(trx.status === 'dibatalkan' || trx.isExpired) && (
                  <div className="pt-3 flex justify-end">
                    <Link
                      href={`/transaksi/${trx.id}`}
                      className="text-[12px] font-semibold text-[#D32F2F]"
                    >
                      Transaksi Dibatalkan
                    </Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}