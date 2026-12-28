'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ChevronDown, ChevronUp, ChevronRight, X } from 'lucide-react';
import { getParticipantToken, notifyParticipantUnauthorized } from '@/lib/api';

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/+$/, '');

interface BenefitItem {
  risk?: string;
  coverage?: string;
  compensation?: string;
}

interface ExclusionGroupItem {
  title?: string;
  items?: string[];
}

interface PolicyDetailDoc {
  id: string;
  policyNumber: string;
  tab: 'diajukan' | 'aktif' | 'kedaluwarsa';
  category: string;
  provider: string;
  providerLogo: string;
  providerContact?: {
    phone?: string;
    email?: string;
    website?: string;
    address?: string;
  };
  productName: string;
  period: string;
  coverageType: string;
  price: number;
  validUntil: string;
  orderDate?: string;
  status: string;
  paymentBypassed?: boolean;
  description?: string;
  insured?: {
    name?: string;
    nik?: string;
    phone?: string;
    email?: string;
    address?: string;
  };
  beneficiary?: {
    full_name?: string;
    relationship?: string;
  };
  benefits?: BenefitItem[];
  terms?: string[];
  exclusions?: Array<string | ExclusionGroupItem>;
}

function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount || 0).toLocaleString('id-ID');
}

function DokumenPolisContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const policyId = params?.id || '';

  const [policy, setPolicy] = useState<PolicyDetailDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'data' | 'manfaat' | 'klaim'>('data');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    perluasan: false,
    tertanggung: false,
    ahliWaris: false,
  });
  const [showExclusions, setShowExclusions] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  const handleDownloadPolicyPdf = async () => {
    if (!policy || downloadingPdf) return;
    const token = getParticipantToken();
    if (!token) {
      notifyParticipantUnauthorized('session_expired', token);
      return;
    }

    setDownloadingPdf(true);
    setDownloadError('');
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/policies/${encodeURIComponent(policy.id)}/document`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        }
      );

      if (res.status === 401) {
        notifyParticipantUnauthorized('session_expired', token);
        return;
      }

      if (res.status === 403) {
        throw new Error(
          'Anda tidak memiliki akses untuk mengunduh dokumen polis ini.'
        );
      }

      if (res.status === 404) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(
          errPayload?.message ||
            'Dokumen polis tidak ditemukan atau endpoint unduhan belum tersedia.'
        );
      }

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload?.message || 'Gagal mengunduh dokumen polis');
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const utf8Match = disposition.match(/filename\*\s*=\s*UTF-8''([^;\r\n]+)/i);
      let filename = '';
      if (utf8Match?.[1]) {
        try {
          filename = decodeURIComponent(utf8Match[1].trim());
        } catch {
          filename = utf8Match[1].trim();
        }
      }
      if (!filename) {
        const plainMatch = disposition.match(/filename\s*=\s*"?([^";\r\n]+)"?/i);
        filename = plainMatch?.[1]?.trim() || '';
      }
      if (!filename) {
        const sanitize = (raw: string) =>
          raw
            .replace(/[\x00-\x1f\x7f\\/:*?"<>|;]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/[. ]+$/, '');
        const pol = sanitize(policy.policyNumber || policy.id || 'Dokumen Polis');
        const name = sanitize(policy.insured?.name || '');
        const base = name ? `${pol} - ${name}` : pol;
        filename = base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
      }

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      setDownloadError(
        err instanceof Error
          ? err.message
          : 'Gagal mengunduh dokumen polis PDF'
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  useEffect(() => {
    let active = true;
    const token = getParticipantToken();
    if (!token || !API_BASE || !policyId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    fetch(`${API_BASE}/api/v1/policies/${encodeURIComponent(policyId)}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        setPolicy(payload?.data || null);
      })
      .catch(() => {
        if (!active) return;
        setPolicy(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [policyId]);

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex items-center justify-center text-[13px] text-gray-500">
        Memuat dokumen polis...
      </div>
    );
  }

  if (!policy) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col items-center justify-center p-6 text-center">
        <p className="text-[14px] text-gray-600 mb-3">Dokumen polis tidak ditemukan.</p>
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

  const getStatusDisplay = () => {
    if (policy.tab === 'diajukan') {
      return { text: policy.status || 'Permohonan Asuransi', color: 'text-[#F5A623]' };
    }
    if (policy.status === 'Aktif') {
      return { text: 'Aktif', color: 'text-[#2E7D32]' };
    }
    return { text: policy.status, color: 'text-[#D32F2F]' };
  };

  const statusInfo = getStatusDisplay();
  const shortCategory = policy.category.replace('Asuransi ', '');
  const benefits = Array.isArray(policy.benefits) ? policy.benefits : [];
  const rawExclusions = Array.isArray(policy.exclusions) ? policy.exclusions : [];

  const exclusionGroups: ExclusionGroupItem[] = rawExclusions.map((item, idx) => {
    if (typeof item === 'string') {
      return {
        title: `Ketentuan ${idx + 1}`,
        items: [item],
      };
    }
    return {
      title: item?.title || `Ketentuan ${idx + 1}`,
      items: Array.isArray(item?.items) ? item.items : [],
    };
  });

  if (showExclusions) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col pb-10">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowExclusions(false)}
              aria-label="Kembali dari Pengecualian"
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <X size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">Pengecualian</h1>
          </div>
        </header>

        <div className="bg-white border-b border-gray-100">
          <div className="max-w-3xl mx-auto px-4 md:px-6 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center p-1 shrink-0">
                {policy.providerLogo ? (
                  <img
                    src={policy.providerLogo}
                    alt={policy.productName}
                    className="max-h-7 object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-extrabold text-[#0284C7]">
                    {(policy.provider || 'AS').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <span className="text-[14px] font-bold text-gray-900 truncate">
                {policy.productName}
              </span>
            </div>

            <div className="text-right shrink-0">
              <p className="text-[11px] text-gray-500">Periode Perlindungan</p>
              <p className="text-[13.5px] font-bold text-gray-900">
                {policy.period}
              </p>
            </div>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4">
          <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-2xs">
            <h2 className="text-[14px] font-bold text-gray-900 pb-3 border-b border-gray-100">
              Pengecualian
            </h2>

            {exclusionGroups.length > 0 ? (
              <div className="pt-4 space-y-5">
                {exclusionGroups.map((group, idx) => (
                  <div key={idx} className="space-y-2.5">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-full bg-[#FCEBF3] text-[#D81B60] text-[12px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <h3 className="text-[13.5px] font-bold text-gray-900">
                        {group.title || `Ketentuan ${idx + 1}`}
                      </h3>
                    </div>

                    <div className="pl-8.5 space-y-2.5 text-[12.5px] text-gray-800 leading-relaxed">
                      {(group.items || []).map((line, lineIdx) => (
                        <p key={lineIdx}>{line}</p>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="pt-4 text-[12.5px] text-gray-500">
                Data pengecualian belum tersedia.
              </p>
            )}
          </div>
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
            className="p-1 -ml-1 text-gray-800 hover:opacity-75 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-[16px] font-bold text-gray-900">Detail Polis</h1>
        </div>
      </header>

      <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-4">
        <div
          className="rounded-2xl p-4 text-white flex items-center gap-3.5 shadow-xs"
          style={{ background: 'linear-gradient(135deg, #830958 0%, #B81260 100%)' }}
        >
          <div className="bg-white rounded-xl p-2 w-16 h-12 flex items-center justify-center shrink-0">
            {policy.providerLogo ? (
              <img
                src={policy.providerLogo}
                alt={policy.productName}
                className="max-h-9 object-contain"
              />
            ) : (
              <span className="text-[11px] font-extrabold text-[#0284C7]">
                {(policy.provider || 'AS').slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div>
            <h2 className="text-[15.5px] font-bold">{policy.productName}</h2>
            <p className="text-[12px] text-white/95 mt-0.5">
              Periode Perlindungan :{' '}
              <span className="font-bold">{policy.period}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            { key: 'data', label: 'Data Polis' },
            { key: 'manfaat', label: 'Manfaat' },
            { key: 'klaim', label: 'Cara Klaim' },
          ].map((t) => {
            const isActive = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key as 'data' | 'manfaat' | 'klaim')}
                className={`py-2.5 px-3 rounded-full text-[12.5px] font-semibold text-center transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#D81B60] text-white shadow-xs'
                    : 'bg-white text-gray-500 border border-gray-200 hover:bg-gray-50'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {activeTab === 'data' && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <h3 className="text-[13.5px] font-bold text-gray-900 pb-3 border-b border-gray-100">
                Informasi Polis
              </h3>
              <div className="pt-3.5 space-y-2.5 text-[12.5px]">
                <Row label="Nomor Polis" value={policy.policyNumber || '-'} />
                <Row label="Nama Produk" value={policy.productName} />
                <Row label="Provider" value={policy.provider || '-'} />
                <Row label="Kategori Asuransi" value={shortCategory} />
                <Row label="Jenis Pertanggungan" value={policy.coverageType || '-'} />
                <Row label="Periode Perlindungan" value={policy.period} />
                {policy.orderDate && (
                  <Row label="Tanggal Pemesanan" value={policy.orderDate} />
                )}
                <Row label="Premi" value={formatRupiah(policy.price)} />
                {policy.tab !== 'diajukan' && (
                  <Row label="Tanggal Berakhir Polis" value={policy.validUntil} />
                )}
                <div className="flex items-start justify-between gap-4">
                  <span className="text-gray-500">Status Polis</span>
                  <span className={`font-semibold ${statusInfo.color}`}>
                    {statusInfo.text}
                    {policy.paymentBypassed ? ' (Simulasi / Dev)' : ''}
                  </span>
                </div>
              </div>
            </div>

            {policy.insured && (
              <AccordionCard
                title="Data Tertanggung"
                isOpen={openSections.tertanggung}
                onToggle={() => toggleSection('tertanggung')}
              >
                <Row label="Nama Tertanggung" value={policy.insured.name || '-'} />
                <Row label="NIK" value={policy.insured.nik || '-'} />
                <Row label="Nomor Telepon" value={policy.insured.phone || '-'} />
                <Row label="Email" value={policy.insured.email || '-'} />
                <Row label="Alamat tempat tinggal" value={policy.insured.address || '-'} />
              </AccordionCard>
            )}

            {policy.beneficiary && (
              <AccordionCard
                title="Data Ahli Waris"
                isOpen={openSections.ahliWaris}
                onToggle={() => toggleSection('ahliWaris')}
              >
                <Row label="Nama Ahli Waris" value={policy.beneficiary.full_name || '-'} />
                <Row
                  label="Hubungan dengan Tertanggung"
                  value={policy.beneficiary.relationship || '-'}
                />
              </AccordionCard>
            )}
          </div>
        )}

        {activeTab === 'manfaat' && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl overflow-hidden shadow-2xs border border-gray-100">
              <div className="bg-[#D81B60] text-white px-4 py-2.5 text-[12.5px] font-semibold flex items-center justify-between">
                <span>Risiko yang dijamin</span>
                <span>Santunan</span>
              </div>
              <div className="divide-y divide-gray-100 px-4">
                {benefits.length > 0 ? (
                  benefits.map((b, idx) => (
                    <div
                      key={idx}
                      className="py-3 flex items-start justify-between gap-4 text-[12px]"
                    >
                      <span className="text-gray-700 leading-relaxed">
                        {b.risk || 'Perlindungan'}
                      </span>
                      <span className="font-bold text-gray-900 shrink-0">
                        {b.coverage || b.compensation || 'Terjamin'}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="py-4 text-[12.5px] text-gray-600">
                    {policy.description || 'Rincian manfaat mengikuti ketentuan polis.'}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowExclusions(true)}
              className="w-full bg-brand-accent hover:bg-[#E99A15] rounded-full px-5 py-4 flex items-center justify-between text-base font-medium text-white cursor-pointer transition-all duration-200"
            >
              <span>Pengecualian</span>
              <ChevronRight size={18} strokeWidth={2} />
            </button>
          </div>
        )}

        {activeTab === 'klaim' && (
          <div className="space-y-3">
            {Array.isArray(policy.terms) && policy.terms.length > 0 ? (
              <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-2.5 text-[12.5px] text-gray-800">
                <h3 className="text-[13.5px] font-bold text-gray-900 pb-2 border-b border-gray-100">
                  Ketentuan &amp; Informasi Klaim
                </h3>
                <ol className="list-decimal pl-5 space-y-2 leading-relaxed">
                  {policy.terms.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="bg-white rounded-2xl p-5 text-center shadow-2xs border border-gray-100 text-[13px] text-gray-500">
                Panduan cara klaim belum tersedia pada data produk ini. Anda
                tetap dapat mengajukan klaim melalui menu{' '}
                <strong className="text-gray-700">Klaim Polis</strong>.
              </div>
            )}

            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-2 text-[12.5px]">
              <h3 className="text-[13.5px] font-bold text-gray-900 pb-2 border-b border-gray-100">
                Kontak Provider ({policy.provider || 'Mitra Asuransi'})
              </h3>
              <Row
                label="Telepon / Hotline"
                value={policy.providerContact?.phone || 'Belum tersedia di database'}
              />
              <Row
                label="Email Resmi"
                value={policy.providerContact?.email || 'Belum tersedia di database'}
              />
              <Row
                label="Website"
                value={policy.providerContact?.website || 'Belum tersedia di database'}
              />
              <Row
                label="Alamat"
                value={policy.providerContact?.address || 'Belum tersedia di database'}
              />
            </div>
          </div>
        )}
      </div>

      {activeTab === 'data' && policy.tab !== 'diajukan' && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4 z-30">
          <div className="max-w-3xl mx-auto space-y-2">
            {downloadError && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-[12px] text-red-700">
                {downloadError}
              </div>
            )}
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={handleDownloadPolicyPdf}
              className="w-full h-11.5 rounded-xl bg-brand-accent hover:bg-[#e59819] disabled:opacity-60 text-white font-semibold text-[14px] transition cursor-pointer"
            >
              {downloadingPdf ? 'Mengunduh Dokumen...' : 'Unduh Dokumen Polis'}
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

export default function DokumenPolisPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <DokumenPolisContent />
    </Suspense>
  );
}