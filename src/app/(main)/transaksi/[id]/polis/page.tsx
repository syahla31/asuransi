'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ChevronDown, ChevronUp } from 'lucide-react';
import { getParticipantToken } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL;

interface TransactionPolicyDetail {
  id: string;
  category: string;
  provider: string;
  providerLogo: string;
  productName: string;
  policyType?: string;
  policyPeriod: string;
  basePremium: number;
  insured?: {
    name?: string;
    nik?: string;
    birth_date?: string;
    phone?: string;
    email?: string;
    gender?: string;
    address?: string;
    address_detail?: string;
  };
  beneficiary?: {
    full_name?: string;
    relationship?: string;
  };
  vehicle?: Record<string, string>;
  trip?: Record<string, string>;
}

function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount || 0).toLocaleString('id-ID');
}

function DetailPolisTransaksiContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const trxId = params?.id || '';

  const [trx, setTrx] = useState<TransactionPolicyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    pemegang: true,
    ahliWaris: true,
  });

  useEffect(() => {
    let active = true;
    const token = getParticipantToken();
    if (!token || !API_BASE || !trxId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    fetch(`${API_BASE}/api/v1/transactions/${encodeURIComponent(trxId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        setTrx(payload?.data || null);
      })
      .catch(() => {
        if (!active) return;
        setTrx(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [trxId]);

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex items-center justify-center text-[13px] text-gray-500">
        Memuat detail polis...
      </div>
    );
  }

  if (!trx) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col items-center justify-center p-6 text-center">
        <p className="text-[14px] text-gray-600 mb-3">Data polis tidak ditemukan.</p>
        <button
          type="button"
          onClick={() => router.back()}
          className="px-4 py-2 rounded-xl bg-[#F5A623] text-white text-[13px] font-semibold cursor-pointer"
        >
          Kembali
        </button>
      </div>
    );
  }

  const shortCategory = trx.category.replace('Asuransi ', '');
  const insured = trx.insured || {};

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col pb-12">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="p-1 -ml-1 text-gray-800 hover:opacity-75 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-[16px] font-bold text-gray-900">Detail Polis</h1>
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3">
        <div
          className="rounded-2xl p-4 text-white flex items-center gap-3.5 shadow-xs"
          style={{ background: 'linear-gradient(135deg, #830958 0%, #B81260 100%)' }}
        >
          <div className="bg-white rounded-xl p-2 w-16 h-12 flex items-center justify-center shrink-0">
            {trx.providerLogo ? (
              <img
                src={trx.providerLogo}
                alt={trx.productName}
                className="max-h-9 object-contain"
              />
            ) : (
              <span className="text-[11px] font-extrabold text-[#0284C7]">
                {(trx.provider || 'AS').slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div>
            <h2 className="text-[15.5px] font-bold">{trx.productName}</h2>
            <p className="text-[13.5px] font-medium text-white/95 mt-0.5">
              {formatRupiah(trx.basePremium)}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
          <h3 className="text-[13.5px] font-bold text-gray-900 pb-3 border-b border-gray-100">
            Informasi Pembelian
          </h3>
          <div className="pt-3.5 space-y-2.5 text-[12.5px]">
            <Row label="Nama Produk" value={trx.productName} />
            <Row label="Kategori Asuransi" value={shortCategory} />
            {trx.policyType && <Row label="Jenis Pertanggungan" value={trx.policyType} />}
            <Row label="Periode Perlindungan" value={trx.policyPeriod} />
            <Row label="Premi" value={formatRupiah(trx.basePremium)} />
          </div>
        </div>

        <AccordionCard
          title="Data Pemegang Polis"
          isOpen={!!openSections.pemegang}
          onToggle={() => toggleSection('pemegang')}
        >
          <Row label="Nama Tertanggung" value={insured.name || '-'} />
          <Row label="NIK" value={insured.nik || '-'} />
          <Row label="Tanggal Lahir" value={insured.birth_date || '-'} />
          <Row label="Nomor Telepon" value={insured.phone || '-'} />
          <Row label="Email" value={insured.email || '-'} />
          <Row label="Jenis Kelamin" value={insured.gender || '-'} />
          <Row
            label="Alamat tempat tinggal"
            value={insured.address || insured.address_detail || '-'}
          />
        </AccordionCard>

        {trx.beneficiary && (
          <AccordionCard
            title="Data Ahli Waris"
            isOpen={!!openSections.ahliWaris}
            onToggle={() => toggleSection('ahliWaris')}
          >
            <Row label="Nama Ahli Waris" value={trx.beneficiary.full_name || '-'} />
            <Row
              label="Hubungan dengan Tertanggung"
              value={trx.beneficiary.relationship || '-'}
            />
          </AccordionCard>
        )}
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
        {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {isOpen && (
        <div className="px-4 pb-4 pt-3 border-t border-gray-100 space-y-2.5 text-[12.5px]">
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
      <span className="font-semibold text-gray-900 text-right">{value}</span>
    </div>
  );
}

export default function DetailPolisTransaksiPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <DetailPolisTransaksiContent />
    </Suspense>
  );
}