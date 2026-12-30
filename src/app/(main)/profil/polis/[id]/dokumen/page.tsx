'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ChevronDown, ChevronUp, ChevronRight, X } from 'lucide-react';
import {
  fetchLegalContentBySlug,
  getParticipantToken,
  notifyParticipantUnauthorized,
} from '@/lib/api';
import {
  extractGuideSteps,
  hasVisibleGuideText,
  sanitizeGuideHtml,
} from '@/lib/claimGuide';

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

interface VehicleSnapshot {
  vehicle_type?: string;
  brand?: string;
  model?: string;
  variant?: string;
  year?: string;
  plate_number?: string;
  chassis_number?: string;
  engine_number?: string;
  usage_type?: string;
  condition_label?: string;
}

interface ExtensionSnapshotItem {
  id?: string;
  extension_name?: string;
  selected_limit?: string;
  insured_count?: number;
  additional_premium?: number;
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
  rawStatus?: string;
  paymentBypassed?: boolean;
  description?: string;
  insured?: {
    name?: string;
    nik?: string;
    phone?: string;
    email?: string;
    birthDate?: string;
    gender?: string;
    address?: string;
  };
  vehicle?: VehicleSnapshot | null;
  extensions?: ExtensionSnapshotItem[] | null;
  beneficiary?: {
    full_name?: string;
    relationship?: string;
  };
  transaction?: {
    transactionTime?: string;
  };
  benefits?: BenefitItem[];
  terms?: string[];
  exclusions?: Array<string | ExclusionGroupItem>;
  claimTerms?: string[];
  claimTermsText?: string;
}

function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount || 0).toLocaleString('id-ID');
}

function cleanDisplayText(raw: string | undefined | null): string {
  return String(raw || '').replace(/\s+/g, ' ').trim();
}

function formatPeriodDisplay(raw: string | undefined | null): string {
  const cleaned = cleanDisplayText(raw);
  if (!cleaned) return '-';
  return cleaned.replace(/\b(\w)/g, (ch) => ch.toUpperCase());
}

function formatCoverageDisplay(raw: string | undefined | null): string {
  const cleaned = cleanDisplayText(raw);
  if (!cleaned) return '-';
  const lower = cleaned.toLowerCase();
  if (lower.includes('total lost') || lower === 'tlo') {
    return 'Total Lost Only (TLO)';
  }
  if (lower === 'comprehensive' || lower === 'all risk') {
    return 'Comprehensive';
  }
  return cleaned;
}

function formatAddressReadable(raw: string | undefined | null): string {
  const cleaned = cleanDisplayText(raw);
  if (!cleaned) return '-';
  return cleaned
    .split(',')
    .map((p) => cleanDisplayText(p))
    .filter(Boolean)
    .join(', ');
}

function formatValidUntilDisplay(pol: PolicyDetailDoc): string {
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
  return cleanDisplayText(pol.validUntil) || '-';
}

function DokumenPolisContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const policyId = params?.id || '';

  const [policy, setPolicy] = useState<PolicyDetailDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'data' | 'manfaat' | 'klaim'>('data');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    info: true,
    perluasan: true,
    tertanggung: true,
    kendaraan: true,
    ahliWaris: false,
  });
  const [showExclusions, setShowExclusions] = useState(false);

  const openExclusionsView = () => {
    setShowExclusions(true);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  const closeExclusionsView = () => {
    setShowExclusions(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [globalClaimGuideHtml, setGlobalClaimGuideHtml] = useState('');

  useEffect(() => {
    let active = true;
    fetchLegalContentBySlug('claim-guide')
      .then((res) => {
        if (!active) return;
        const cleaned = sanitizeGuideHtml(res?.content_body || '');
        setGlobalClaimGuideHtml(hasVisibleGuideText(cleaned) ? cleaned : '');
      })
      .catch(() => {
        if (active) setGlobalClaimGuideHtml('');
      });
    return () => {
      active = false;
    };
  }, []);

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

  const resetDocumentViewState = () => {
    setActiveTab('data');
    setOpenSections({
      info: true,
      perluasan: true,
      tertanggung: true,
      kendaraan: true,
      ahliWaris: false,
    });
    setShowExclusions(false);
    setDownloadError('');
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  useEffect(() => {
    // React <Activity> (cacheComponents: true) re-runs effect setup on revisit
    // and cleanup on hide, so resetting here handles in-app back, browser back, and <Link> re-entry.
    resetDocumentViewState();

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
      setShowExclusions(false);
      setActiveTab('data');
      setDownloadError('');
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
  const shortCategory = policy.category.replace(/^asuransi\s+/i, '');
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
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col pb-12">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-40">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={closeExclusionsView}
              aria-label="Kembali dari Pengecualian"
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <X size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">Pengecualian</h1>
          </div>
        </header>

        <div className="bg-white border-b border-gray-100 relative z-20">
          <div className="max-w-3xl mx-auto px-4 md:px-6 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-12 h-9 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-center p-1 shrink-0">
                {policy.providerLogo ? (
                  <img
                    src={policy.providerLogo}
                    alt={cleanDisplayText(policy.productName)}
                    className="max-h-7 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-extrabold text-[#0284C7]">
                    {(policy.provider || 'AS').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <span className="text-[14px] font-bold text-gray-900 leading-snug break-words">
                {cleanDisplayText(policy.productName)}
              </span>
            </div>

            <div className="text-right shrink-0">
              <p className="text-[11px] text-gray-500">Periode Perlindungan</p>
              <p className="text-[13.5px] font-bold text-gray-900 whitespace-nowrap">
                {formatPeriodDisplay(policy.period)}
              </p>
            </div>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4">
          <div className="bg-white rounded-2xl p-4 md:p-5 border border-gray-100 shadow-2xs">
            <h2 className="text-[14px] font-bold text-gray-900 pb-3 border-b border-gray-100">
              Pengecualian
            </h2>

            {exclusionGroups.length > 0 ? (
              <div className="pt-4 space-y-5">
                {exclusionGroups.map((group, idx) => (
                  <div key={idx} className="space-y-2">
                    <div className="flex items-start gap-2.5">
                      <span className="w-6 h-6 mt-0.5 rounded-full bg-[#FCEBF3] text-[#D81B60] text-[12px] font-bold flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <h3 className="text-[13.5px] font-bold text-gray-900 leading-snug min-w-0 flex-1 break-words">
                        {cleanDisplayText(group.title) || `Ketentuan ${idx + 1}`}
                      </h3>
                    </div>

                    <div className="pl-9 space-y-2 text-[12.5px] text-gray-800 leading-relaxed break-words">
                      {(group.items || []).map((line, lineIdx) => (
                        <p key={lineIdx}>{cleanDisplayText(line)}</p>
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
            onClick={() => {
              resetDocumentViewState();
              router.back();
            }}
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
                alt={cleanDisplayText(policy.productName)}
                className="max-h-8 max-w-full object-contain"
              />
            ) : (
              <span className="text-[11px] font-extrabold text-[#0284C7]">
                {(policy.provider || 'AS').slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15.5px] font-bold leading-snug break-words">
              {cleanDisplayText(policy.productName)}
            </h2>
            <p className="text-[12px] text-white/95 mt-0.5 whitespace-nowrap">
              Periode Perlindungan :{' '}
              <span className="font-bold">
                {formatPeriodDisplay(policy.period)}
              </span>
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
                onClick={() => {
                  setShowExclusions(false);
                  setActiveTab(t.key as 'data' | 'manfaat' | 'klaim');
                }}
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
            <AccordionCard
              title="Informasi Polis"
              isOpen={!!openSections.info}
              onToggle={() => toggleSection('info')}
            >
              <Row label="Nomor Polis" value={cleanDisplayText(policy.policyNumber) || '-'} />
              <Row label="Nama Produk" value={cleanDisplayText(policy.productName) || '-'} />
              <Row label="Provider" value={cleanDisplayText(policy.provider) || '-'} />
              <Row label="Kategori Asuransi" value={cleanDisplayText(shortCategory) || '-'} />
              <Row label="Jenis Pertanggungan" value={formatCoverageDisplay(policy.coverageType)} />
              <Row label="Periode Perlindungan" value={formatPeriodDisplay(policy.period)} />
              {(policy.orderDate || policy.transaction?.transactionTime) && (
                <Row
                  label="Tanggal Pemesanan"
                  value={cleanDisplayText(policy.orderDate || policy.transaction?.transactionTime)}
                />
              )}
              <Row label="Premi" value={formatRupiah(policy.price)} />
              <Row label="Berlaku Sampai" value={formatValidUntilDisplay(policy)} />
              <div className="flex items-start justify-between gap-4">
                <span className="text-gray-500 shrink-0">Status Polis</span>
                <span className={`font-semibold text-right ${statusInfo.color}`}>
                  {statusInfo.text}
                  {policy.paymentBypassed ? ' (Simulasi / Dev)' : ''}
                </span>
              </div>
            </AccordionCard>

            {Array.isArray(policy.extensions) && policy.extensions.length > 0 && (
              <AccordionCard
                title="Perluasan Jaminan Asuransi"
                isOpen={!!openSections.perluasan}
                onToggle={() => toggleSection('perluasan')}
              >
                <div className="space-y-2">
                  {policy.extensions.map((ext, idx) => (
                    <div
                      key={ext.id || idx}
                      className="flex items-start justify-between gap-3"
                    >
                      <span className="text-gray-800 font-medium leading-snug">
                        {cleanDisplayText(ext.extension_name) || '-'}
                      </span>
                      {ext.selected_limit && (
                        <span className="text-gray-600 text-[12px] shrink-0 text-right">
                          {cleanDisplayText(ext.selected_limit)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </AccordionCard>
            )}

            {policy.insured && (
              <AccordionCard
                title="Data Tertanggung"
                isOpen={!!openSections.tertanggung}
                onToggle={() => toggleSection('tertanggung')}
              >
                <Row label="Nama Tertanggung" value={cleanDisplayText(policy.insured.name) || '-'} />
                <Row label="NIK" value={cleanDisplayText(policy.insured.nik) || '-'} />
                <Row label="Nomor Telepon" value={cleanDisplayText(policy.insured.phone) || '-'} />
                <Row label="Email" value={cleanDisplayText(policy.insured.email) || '-'} />
                {policy.insured.birthDate && (
                  <Row label="Tanggal Lahir" value={cleanDisplayText(policy.insured.birthDate)} />
                )}
                {policy.insured.gender && (
                  <Row label="Jenis Kelamin" value={cleanDisplayText(policy.insured.gender)} />
                )}
                <Row
                  label="Alamat tempat tinggal"
                  value={formatAddressReadable(policy.insured.address)}
                />
              </AccordionCard>
            )}

            {policy.vehicle && (
              <AccordionCard
                title="Data Kendaraan"
                isOpen={!!openSections.kendaraan}
                onToggle={() => toggleSection('kendaraan')}
              >
                <Row label="Jenis Kendaraan" value={cleanDisplayText(policy.vehicle.vehicle_type) || '-'} />
                <Row label="Merk Kendaraan" value={cleanDisplayText(policy.vehicle.brand) || '-'} />
                <Row label="Model Kendaraan" value={cleanDisplayText(policy.vehicle.model) || '-'} />
                <Row label="Tipe Kendaraan" value={cleanDisplayText(policy.vehicle.variant) || '-'} />
                <Row label="Tahun Kendaraan" value={cleanDisplayText(policy.vehicle.year) || '-'} />
                <Row label="Plat Nomor" value={cleanDisplayText(policy.vehicle.plate_number) || '-'} />
                <Row label="Nomor Rangka" value={cleanDisplayText(policy.vehicle.chassis_number) || '-'} />
                <Row label="Nomor Mesin" value={cleanDisplayText(policy.vehicle.engine_number) || '-'} />
                <Row label="Jenis Penggunaan" value={cleanDisplayText(policy.vehicle.usage_type) || '-'} />
                <Row label="Kondisi Kendaraan" value={cleanDisplayText(policy.vehicle.condition_label) || '-'} />
              </AccordionCard>
            )}

            {policy.beneficiary && (
              <AccordionCard
                title="Data Ahli Waris"
                isOpen={!!openSections.ahliWaris}
                onToggle={() => toggleSection('ahliWaris')}
              >
                <Row label="Nama Ahli Waris" value={cleanDisplayText(policy.beneficiary.full_name) || '-'} />
                <Row
                  label="Hubungan dengan Tertanggung"
                  value={cleanDisplayText(policy.beneficiary.relationship) || '-'}
                />
              </AccordionCard>
            )}
          </div>
        )}

        {activeTab === 'manfaat' && (
          <div className="space-y-3.5">
            <div className="bg-white rounded-2xl overflow-hidden shadow-2xs border border-gray-100">
              <div className="bg-[#D81B60] text-white px-4 py-3 text-[12.5px] font-semibold flex items-center justify-between gap-4">
                <span>Risiko yang dijamin</span>
                <span className="shrink-0">Santunan</span>
              </div>
              <div className="divide-y divide-gray-100 px-4">
                {benefits.length > 0 ? (
                  benefits.map((b, idx) => (
                    <div
                      key={idx}
                      className="py-3 flex items-start justify-between gap-4 text-[12px]"
                    >
                      <span className="text-gray-700 leading-relaxed min-w-0 flex-1 break-words">
                        {cleanDisplayText(b.risk) || 'Perlindungan'}
                      </span>
                      <span className="font-bold text-gray-900 shrink-0 text-right tabular-nums">
                        {cleanDisplayText(b.coverage || b.compensation) || 'Terjamin'}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="py-4 text-[12.5px] text-gray-600 leading-relaxed">
                    {cleanDisplayText(policy.description) || 'Rincian manfaat mengikuti ketentuan polis.'}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={openExclusionsView}
              className="w-full bg-[#F5A623] hover:bg-[#e59819] rounded-full px-5 py-3.5 flex items-center justify-between text-[14.5px] font-semibold text-white cursor-pointer transition-all duration-200 shadow-2xs"
            >
              <span>Pengecualian</span>
              <ChevronRight size={18} strokeWidth={2.2} />
            </button>
          </div>
        )}

        {activeTab === 'klaim' && (
          <div className="space-y-4">
            {/* Card 1: Cara Klaim (Global SuperAdmin - slug: claim-guide) */}
            <div className="bg-white rounded-2xl p-4 md:p-5 shadow-2xs border border-gray-100">
              <h3 className="text-[14px] font-bold text-gray-900 pb-3 border-b border-gray-100">
                Cara Klaim
              </h3>
              <div className="pt-3.5 text-[13px] text-gray-800 leading-relaxed">
                {(() => {
                  if (!globalClaimGuideHtml) {
                    return (
                      <p className="text-[13px] text-gray-500 leading-relaxed">
                        Panduan cara klaim global belum diatur di SuperAdmin.
                        Anda tetap dapat mengajukan klaim melalui menu{' '}
                        <strong className="text-gray-700">Klaim Polis</strong>.
                      </p>
                    );
                  }
                  const steps = extractGuideSteps(globalClaimGuideHtml);
                  if (steps.length > 0) {
                    return (
                      <div className="space-y-3.5">
                        {steps.map((stepItem, idx) => (
                          <div key={idx} className="flex items-start gap-3">
                            <span className="w-6 h-6 rounded-full bg-[#FCEBF3] text-[#D81B60] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                              {stepItem.num}
                            </span>
                            <p className="text-[13px] text-gray-800 leading-relaxed break-words">
                              {stepItem.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    );
                  }
                  return (
                    <div
                      className="prose prose-sm max-w-none text-[13px] text-gray-800 leading-relaxed [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:space-y-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeGuideHtml(globalClaimGuideHtml),
                      }}
                    />
                  );
                })()}
              </div>
            </div>

            {/* Card 2: Ketentuan Klaim (Per Produk - insurance_products.claim_terms) */}
            <div className="bg-white rounded-2xl p-4 md:p-5 shadow-2xs border border-gray-100">
              <h3 className="text-[14px] font-bold text-gray-900 pb-3 border-b border-gray-100">
                Ketentuan Klaim
              </h3>
              <div className="pt-3.5 space-y-3 text-[13px] text-gray-800 leading-relaxed">
                {(() => {
                  const claimLines =
                    Array.isArray(policy.claimTerms) && policy.claimTerms.length > 0
                      ? policy.claimTerms
                      : (policy.claimTermsText || '')
                          .split(/\r?\n/)
                          .map((t) => t.trim())
                          .filter(Boolean);
                  if (claimLines.length > 0) {
                    return claimLines.map((line, idx) => (
                      <p key={idx} className="break-words">
                        {cleanDisplayText(line)}
                      </p>
                    ));
                  }
                  return (
                    <p className="text-[13px] text-gray-500 leading-relaxed">
                      Ketentuan klaim khusus produk ini belum diisi.
                    </p>
                  );
                })()}
              </div>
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
      <span className="font-semibold text-gray-900 text-right leading-relaxed min-w-0 flex-1 break-words">
        {value}
      </span>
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