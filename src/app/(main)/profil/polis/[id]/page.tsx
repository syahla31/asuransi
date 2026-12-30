'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Copy,
  Check,
  X,
} from 'lucide-react';
import { getParticipantToken } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL;

interface PolicyClaimEligibility {
  canClaim: boolean;
  hasCompletedFinal: boolean;
  hasCompletedMedical?: boolean;
  medicalBlocked?: boolean;
  completedClaimNumber?: string;
  completedClaimType?: string;
  blockedReason?: string;
  medicalBlockedReason?: string;
  medicalRule?: string;
}

interface PolicyDetail {
  id: string;
  policyNumber: string;
  tab: 'diajukan' | 'aktif' | 'kedaluwarsa';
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
  claimEligibility?: PolicyClaimEligibility;
  transaction?: {
    number?: string;
    totalPayment?: number;
    method?: string;
    status?: string;
    transactionTime?: string;
    paymentTime?: string;
    vaNumber?: string;
    qrisPayload?: string;
  };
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

function formatPaymentMethodLabel(raw: string | undefined | null): string {
  const cleaned = cleanDisplayText(raw);
  if (!cleaned) return '-';
  if (cleaned.toUpperCase() === 'PENDING_APPROVAL') {
    return 'Menunggu Persetujuan';
  }
  return cleaned;
}

function formatValidUntilDisplay(pol: PolicyDetail): string {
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

function DetailPolisStatusContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const policyId = params?.id || '';

  const [policy, setPolicy] = useState<PolicyDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    transaksi: true,
  });
  const [paymentMethod, setPaymentMethod] = useState('QRIS');
  const [showPaymentSheet, setShowPaymentSheet] = useState(false);
  const [showPaymentPage, setShowPaymentPage] = useState(false);
  const [copiedVa, setCopiedVa] = useState(false);
  const [showClaimConfirmModal, setShowClaimConfirmModal] = useState(false);
  const [creatingPayment, setCreatingPayment] = useState(false);
  const [paymentError, setPaymentError] = useState('');

  const resetDetailOverlays = () => {
    setShowPaymentSheet(false);
    setShowPaymentPage(false);
    setShowClaimConfirmModal(false);
    setCopiedVa(false);
    setPaymentError('');
    setCreatingPayment(false);
  };

  useEffect(() => {
    // Handles React <Activity> re-activation under cacheComponents: true
    resetDetailOverlays();
    setOpenSections({ transaksi: true });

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
        const data: PolicyDetail | null = payload?.data || null;
        setPolicy(data);
        if (data?.transaction?.method) {
          setPaymentMethod(data.transaction.method);
        }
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
      resetDetailOverlays();
    };
  }, [policyId]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex items-center justify-center text-[13px] text-gray-500">
        Memuat detail polis...
      </div>
    );
  }

  if (!policy) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col items-center justify-center p-6 text-center">
        <p className="text-[14px] text-gray-600 mb-3">Polis tidak ditemukan.</p>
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

  const trx = policy.transaction || {};
  const vaNumber = trx.vaNumber || '-';
  const totalPayment = trx.totalPayment ?? policy.price;

  const getStatusBadgeStyle = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'aktif') return 'text-[#2E7D32]';
    if (s.includes('menunggu') || s.includes('permohonan')) return 'text-[#F5A623]';
    return 'text-[#D32F2F]';
  };

  const handleStartPayment = async () => {
    if (!policy || creatingPayment) return;
    const token = getParticipantToken();
    if (!token || !API_BASE) return;

    setCreatingPayment(true);
    setPaymentError('');
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/policies/${encodeURIComponent(policy.id)}/payment`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ payment_method: paymentMethod || 'QRIS' }),
        }
      );
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(payload?.message || 'Gagal menyiapkan transaksi pembayaran');
      }
      const d = payload?.data || {};
      setPolicy((prev) =>
        prev
          ? {
              ...prev,
              transaction: {
                number: d.transaction_code || '',
                totalPayment: Number(d.total_payment ?? prev.price),
                method: d.payment_method || paymentMethod,
                status: d.payment_status || 'PENDING',
                transactionTime: d.transaction_time || prev.transaction?.transactionTime || '-',
                paymentTime: '-',
                vaNumber: d.va_number || '',
                qrisPayload: d.qris_payload || '',
              },
            }
          : prev
      );
      setShowPaymentPage(true);
    } catch (err) {
      setPaymentError(
        err instanceof Error
          ? err.message
          : 'Gagal menyiapkan transaksi pembayaran. Silakan coba lagi.'
      );
    } finally {
      setCreatingPayment(false);
    }
  };

  const handleCopyVa = () => {
    if (!vaNumber || vaNumber === '-') return;
    navigator.clipboard?.writeText(vaNumber);
    setCopiedVa(true);
    setTimeout(() => setCopiedVa(false), 2000);
  };

  if (showPaymentPage) {
    const isQris = paymentMethod === 'QRIS';
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-md mx-auto px-4 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowPaymentPage(false)}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              {isQris ? 'QRIS' : 'Transfer Bank'}
            </h1>
          </div>
        </header>

        <div className="flex-1 max-w-md w-full mx-auto px-4 py-5 flex flex-col justify-between">
          <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-gray-100">
            <div
              className="text-white text-center py-3.5 px-4"
              style={{ background: 'linear-gradient(180deg, #C81462 0%, #E11B6D 100%)' }}
            >
              <p className="text-[11.5px] text-white/95">Kode Transaksi</p>
              <p className="text-[14px] font-bold mt-1">{trx.number || '-'}</p>
            </div>

            {isQris ? (
              <div className="p-5 flex flex-col items-center text-center">
                <h2 className="text-[15.5px] font-bold text-gray-900 mb-4">
                  SignalProtect.id
                </h2>
                <div className="w-52 h-52 border-2 border-gray-200 rounded-xl p-3 flex items-center justify-center mb-5 bg-gray-50 text-[11px] text-gray-600 break-all">
                  {trx.qrisPayload || trx.number || 'QRIS'}
                </div>
                <p className="text-[12px] text-gray-500">Total Pembayaran</p>
                <p className="text-[19px] font-bold text-gray-900 mt-1">
                  {formatRupiah(totalPayment)}
                </p>
              </div>
            ) : (
              <div className="px-5 py-6">
                <div className="flex flex-col items-center text-center pb-5 border-b border-gray-100">
                  <p className="text-[12.5px] font-medium text-gray-800 mb-2">
                    Nomor Virtual Account
                  </p>
                  <p className="text-[18px] font-bold text-gray-900 tracking-wide mb-3">
                    {vaNumber}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyVa}
                    className="inline-flex items-center gap-1.5 bg-[#FCEBF3] text-[#D81B60] text-[12px] font-semibold px-3.5 py-1.5 rounded-lg cursor-pointer"
                  >
                    {copiedVa ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedVa ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>

                <div className="pt-4">
                  <p className="text-[12px] text-gray-600">Total Tagihan</p>
                  <p className="text-[17.5px] font-bold text-gray-900 mt-1">
                    {formatRupiah(totalPayment)}
                  </p>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3 pt-6 pb-2">
            <button
              type="button"
              onClick={() => router.push('/transaksi')}
              className="w-full h-[46px] rounded-xl bg-[#F5A623] text-white font-semibold text-[14px] cursor-pointer"
            >
              Lihat Transaksi Saya
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-8">
      <div>
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => router.back()}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">Detail</h1>
          </div>
        </header>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3">
          <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
            <div className="flex items-center gap-3.5 pb-3.5">
              <div className="w-14 h-11 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                {policy.providerLogo ? (
                  <img
                    src={policy.providerLogo}
                    alt={policy.provider}
                    className="max-h-8 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] font-extrabold text-[#0284C7]">
                    {(policy.provider || 'AS').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <h2 className="text-[15px] font-bold text-gray-900 leading-snug">
                  {cleanDisplayText(policy.productName)}
                </h2>
                <p className={`text-[12px] font-semibold mt-0.5 ${getStatusBadgeStyle(policy.status)}`}>
                  {policy.status}
                </p>
              </div>
            </div>

            <h3 className="text-[13px] font-bold text-gray-900 mb-2.5 pt-3 border-t border-gray-100">
              Informasi Polis
            </h3>
            <div className="space-y-2.5 text-[12.5px]">
              <Row label="Nomor Polis" value={cleanDisplayText(policy.policyNumber) || '-'} />
              <Row label="Nama Produk" value={cleanDisplayText(policy.productName) || '-'} />
              <Row label="Kategori Asuransi" value={cleanDisplayText(policy.category.replace(/^asuransi\s+/i, '')) || '-'} />
              <Row label="Jenis Pertanggungan" value={formatCoverageDisplay(policy.coverageType)} />
              <Row label="Premi" value={formatRupiah(policy.price)} />
              <Row label="Periode Perlindungan" value={formatPeriodDisplay(policy.period)} />
              <Row label="Berlaku Sampai" value={formatValidUntilDisplay(policy)} />
            </div>

            <div className="mt-4 pt-2 flex justify-center">
              <Link
                href={`/profil/polis/${policy.id}/dokumen`}
                onClick={resetDetailOverlays}
                className="px-5 h-[36px] rounded-lg bg-[#FCEBF3] hover:bg-[#f9dce9] text-[#D81B60] font-semibold text-[12px] inline-flex items-center gap-1 transition"
              >
                <span>Lihat Detail Polis</span>
                <ChevronRight size={14} />
              </Link>
            </div>
          </div>

          {Boolean(trx.number) && (
            <AccordionCard
              title="Informasi Transaksi"
              isOpen={!!openSections.transaksi}
              onToggle={() =>
                setOpenSections((prev) => ({ ...prev, transaksi: !prev.transaksi }))
              }
            >
              <Row label="Nomor Transaksi" value={cleanDisplayText(trx.number) || '-'} />
              <Row label="Total Pembayaran" value={formatRupiah(totalPayment)} />
              <Row label="Metode Pembayaran" value={formatPaymentMethodLabel(trx.method || paymentMethod)} />
              <Row label="Waktu Transaksi" value={cleanDisplayText(trx.transactionTime) || '-'} />
              <Row label="Waktu Pembayaran" value={cleanDisplayText(trx.paymentTime) || '-'} />
            </AccordionCard>
          )}
        </div>
      </div>

      <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-6 space-y-3">
        {(policy.claimEligibility?.hasCompletedFinal ||
          policy.claimEligibility?.canClaim === false) && (
          <div className="rounded-2xl bg-[#FFF5F5] border border-[#FECACA] px-4 py-3.5 text-[12.5px] text-[#991B1B] space-y-1">
            <p className="font-bold">Polis Sudah Tidak Dapat Diklaim</p>
            <p className="leading-relaxed">
              {policy.claimEligibility?.blockedReason ||
                'Klaim manfaat final pada polis ini telah selesai sehingga pengajuan klaim baru ditutup.'}
            </p>
          </div>
        )}

        {policy.status === 'Aktif' &&
          policy.claimEligibility?.canClaim !== false &&
          !policy.claimEligibility?.hasCompletedFinal && (
            <>
              {policy.claimEligibility?.medicalBlocked && (
                <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] px-4 py-3 text-[12px] text-[#92400E] leading-relaxed">
                  {policy.claimEligibility.medicalBlockedReason ||
                    'Manfaat Biaya perawatan atau pengobatan untuk polis ini sudah pernah selesai diklaim (aturan maksimal 1x klaim).'}
                </div>
              )}
              <button
                type="button"
                onClick={() => setShowClaimConfirmModal(true)}
                className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] flex items-center justify-center transition cursor-pointer"
              >
                Klaim
              </button>
            </>
          )}

        {(() => {
          const polStatusLower = (policy.status || '').toLowerCase();
          const rawPolStatusLower = (policy.rawStatus || '').toLowerCase();
          const trxStatusLower = (trx.status || '').toLowerCase();
          const isTrxClosed =
            trxStatusLower.includes('expired') ||
            trxStatusLower.includes('cancel') ||
            trxStatusLower.includes('batal') ||
            trxStatusLower.includes('fail') ||
            trxStatusLower.includes('gagal') ||
            trxStatusLower.includes('kedaluwarsa');
          const isPolClosed =
            rawPolStatusLower.includes('expired') ||
            rawPolStatusLower.includes('cancel');
          const canShowPay =
            polStatusLower === 'menunggu pembayaran' && !isTrxClosed && !isPolClosed;
          if (!canShowPay) return null;
          return (
            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-3.5">
              <button
                type="button"
                onClick={() => setShowPaymentSheet(true)}
                className="w-full bg-[#FCEBF3] rounded-xl px-4 py-3 flex items-center justify-between text-left cursor-pointer"
              >
                <div>
                  <p className="text-[12px] font-bold text-gray-900">Bayar dengan</p>
                  <p className="text-[12px] text-gray-700 mt-0.5">{paymentMethod}</p>
                </div>
                <span className="w-8 h-8 rounded-lg bg-[#D81B60] text-white flex items-center justify-center">
                  <ChevronRight size={18} />
                </span>
              </button>

              {paymentError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-700">
                  {paymentError}
                </div>
              )}

              <button
                type="button"
                disabled={creatingPayment}
                onClick={handleStartPayment}
                className="w-full h-[46px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] disabled:opacity-60 text-white font-semibold text-[14px] transition cursor-pointer"
              >
                {creatingPayment ? 'Menyiapkan Pembayaran...' : 'Bayar Sekarang'}
              </button>
            </div>
          );
        })()}
      </div>

      {showPaymentSheet && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-end md:items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-t-3xl md:rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[16px] font-bold text-gray-900">
                Pilih Metode Pembayaran
              </h3>
              <button
                type="button"
                onClick={() => setShowPaymentSheet(false)}
                className="p-1 text-gray-700 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-2.5">
              {['QRIS', 'BCA', 'BNI', 'BRI', 'MANDIRI'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(m);
                    setShowPaymentSheet(false);
                  }}
                  className={`w-full px-4 py-3 rounded-xl border text-left text-[13.5px] font-semibold flex items-center justify-between cursor-pointer ${
                    paymentMethod === m
                      ? 'border-[#D81B60] bg-[#FCEBF3] text-[#D81B60]'
                      : 'border-gray-200 text-gray-800 hover:bg-gray-50'
                  }`}
                >
                  <span>{m}</span>
                  {paymentMethod === m && <Check size={16} />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showClaimConfirmModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
            <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#D81B60] flex items-center justify-center">
              <span className="text-[28px] font-bold text-[#F5A623] leading-none">?</span>
            </div>
            <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">Klaim Asuransi</h3>
            <p className="text-[13px] text-gray-700 leading-relaxed mb-6">
              Anda yakin ingin mengajukan klaim untuk asuransi ini ?
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowClaimConfirmModal(false)}
                className="h-[42px] rounded-xl bg-[#FFF4E0] text-[#F5A623] font-semibold text-[13.5px] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => router.push(`/klaim?policyId=${policy.id}`)}
                className="h-[42px] rounded-xl bg-[#F5A623] text-white font-semibold text-[13.5px] cursor-pointer"
              >
                Ajukan Klaim
              </button>
            </div>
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
        {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {isOpen && (
        <div className="px-4 pb-4 pt-2 border-t border-gray-100 space-y-2.5 text-[12.5px]">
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

export default function DetailPolisStatusPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <DetailPolisStatusContent />
    </Suspense>
  );
}