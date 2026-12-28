'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ChevronUp, ChevronDown } from 'lucide-react';
import { getParticipantToken, notifyParticipantUnauthorized } from '@/lib/api';

const API_BASE = process.env.NEXT_PUBLIC_API_URL;

type TransactionStatus = 'belum_bayar' | 'berhasil' | 'dibatalkan';

interface TransactionDetail {
  id: string;
  policyId: string;
  transactionNumber: string;
  category: string;
  provider: string;
  providerLogo: string;
  productName: string;
  policyType?: string;
  policyPeriod: string;
  basePremium: number;
  platformFee: number;
  totalPayment: number;
  paymentMethod: string;
  status: TransactionStatus;
  rawStatus?: string;
  isExpired?: boolean;
  expiredAt?: string;
  dueDate: string;
  vaNumber?: string;
  qrisPayload?: string;
  transactionTime: string;
  paymentTime?: string;
  cancelTime?: string;
}

function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount || 0).toLocaleString('id-ID');
}

function formatNumberOnly(amount: number): string {
  return Math.round(amount || 0).toLocaleString('id-ID');
}

function DetailTransaksiContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const trxId = params?.id || '';

  const [trx, setTrx] = useState<TransactionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<TransactionStatus>('belum_bayar');
  const [showQrisScreen, setShowQrisScreen] = useState(false);
  const [isTrxOpen, setIsTrxOpen] = useState(true);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showCancelSuccess, setShowCancelSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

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
      .then((res) => {
        if (res.status === 401) {
          notifyParticipantUnauthorized('session_expired', token);
          return Promise.reject();
        }
        return res.ok ? res.json() : Promise.reject();
      })
      .then((payload) => {
        if (!active) return;
        const data: TransactionDetail | null = payload?.data || null;
        setTrx(data);
        if (data?.status) setStatus(data.status);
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

  const handleConfirmCancel = async () => {
    const token = getParticipantToken();
    if (!token || !API_BASE || !trxId) return;

    setSubmitting(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/transactions/${encodeURIComponent(trxId)}/cancel`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data?.message || 'Gagal membatalkan transaksi');
        return;
      }
      setShowCancelConfirm(false);
      setShowCancelSuccess(true);
      setStatus('dibatalkan');
      setTrx((prev) =>
        prev ? { ...prev, status: 'dibatalkan', cancelTime: data?.cancelTime } : prev
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex items-center justify-center text-[13px] text-gray-500">
        Memuat detail transaksi...
      </div>
    );
  }

  if (!trx) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col items-center justify-center p-6 text-center">
        <p className="text-[14px] text-gray-600 mb-3">Transaksi tidak ditemukan.</p>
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

  if (showQrisScreen) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-md mx-auto px-4 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowQrisScreen(false)}
              aria-label="Kembali"
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">QRIS</h1>
          </div>
        </header>

        <div className="flex-1 max-w-md w-full mx-auto px-4 py-5 flex flex-col justify-between">
          <div className="bg-white rounded-2xl overflow-hidden shadow-xs border border-gray-100">
            <div
              className="text-white text-center py-3.5 px-4"
              style={{
                background: 'linear-gradient(180deg, #C81462 0%, #E11B6D 100%)',
              }}
            >
              <p className="text-[11.5px] text-white/95">Selesaikan Pembayaran Sebelum</p>
              <p className="text-[14px] font-bold mt-1">{trx.dueDate} WIB</p>
            </div>

            <div className="p-5 flex flex-col items-center text-center">
              <h2 className="text-[15.5px] font-bold text-gray-900 mb-4">SignalProtect.id</h2>
              <div className="w-56 h-56 border-2 border-gray-200 rounded-xl p-3 flex items-center justify-center mb-6 bg-gray-50 text-[11px] text-gray-700 break-all">
                {trx.qrisPayload || trx.transactionNumber}
              </div>
              <p className="text-[12px] text-gray-500">Total Pembayaran</p>
              <p className="text-[19px] font-bold text-gray-900 mt-1">
                {formatRupiah(trx.totalPayment)}
              </p>
            </div>
          </div>

          <div className="pt-6 pb-2">
            <button
              type="button"
              onClick={() => alert('QRIS berhasil diunduh!')}
              className="w-full h-[46px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] transition cursor-pointer"
            >
              Unduh QRIS
            </button>
          </div>
        </div>
      </div>
    );
  }

  const shortCategory = trx.category.replace('Asuransi ', '');
  const isExpiredView =
    Boolean(trx.isExpired) ||
    /^expired|kedaluwarsa$/i.test(trx.rawStatus || '');
  const effectiveStatus: TransactionStatus =
    status === 'belum_bayar' && isExpiredView ? 'dibatalkan' : status;

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col">
      <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="p-1 -ml-1 text-gray-800 hover:opacity-75 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-[16px] font-bold text-gray-900">Detail Pembelian Asuransi</h1>
        </div>
      </header>

      <div className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-4 space-y-3.5">
        <div className="bg-white rounded-2xl overflow-hidden shadow-2xs border border-gray-100">
          {effectiveStatus === 'belum_bayar' && (
            <div className="bg-[#F5A623] text-white px-4 py-3.5">
              <p className="text-[11.5px] text-white/95">Selesaikan Pembayaran Sebelum</p>
              <p className="text-[14px] font-bold mt-0.5">{trx.dueDate}</p>
            </div>
          )}
          {effectiveStatus === 'berhasil' && (
            <div className="bg-[#2E7D32] text-white px-4 py-3.5">
              <p className="text-[14px] font-bold">Transaksi Berhasil</p>
            </div>
          )}
          {effectiveStatus === 'dibatalkan' && (
            <div className="bg-[#C62828] text-white px-4 py-3.5">
              <p className="text-[14px] font-bold">
                {isExpiredView ? 'Transaksi Kedaluwarsa' : 'Transaksi Dibatalkan'}
              </p>
            </div>
          )}

          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[12.5px] font-bold text-gray-900">Bayar dengan</p>
              <p className="text-[12.5px] text-gray-700 mt-0.5">{trx.paymentMethod}</p>
            </div>

            {effectiveStatus === 'belum_bayar' && !isExpiredView && (
              <button
                type="button"
                onClick={() => setShowQrisScreen(true)}
                className="bg-[#FCEBF3] hover:bg-[#f9dce9] text-[#D81B60] text-[11.5px] font-semibold px-3 py-1.5 rounded-lg transition cursor-pointer"
              >
                Lihat QRIS
              </button>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-gray-100">
            <div className="flex items-center gap-3">
              <div className="w-13 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                {trx.providerLogo ? (
                  <img
                    src={trx.providerLogo}
                    alt={trx.productName}
                    className="max-h-7 max-w-full object-contain"
                  />
                ) : (
                  <span className="text-[10.5px] font-extrabold text-[#0284C7]">
                    {(trx.provider || 'AS').slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div>
                <h2 className="text-[14.5px] font-bold text-gray-900">{trx.productName}</h2>
                <p className="text-[12.5px] font-medium text-gray-800 mt-0.5">
                  {formatRupiah(trx.basePremium)}
                </p>
              </div>
            </div>

            <Link
              href={`/transaksi/${trx.id}/polis`}
              className="bg-[#FCEBF3] hover:bg-[#f9dce9] text-[#D81B60] text-[11.5px] font-semibold px-3 py-1.5 rounded-lg transition shrink-0"
            >
              Lihat Detail
            </Link>
          </div>

          <div className="py-4 border-b border-gray-100">
            <h3 className="text-[13px] font-bold text-gray-900 mb-3">Informasi Pembelian</h3>
            <div className="space-y-2.5 text-[12.5px]">
              <div className="flex justify-between gap-4">
                <span className="text-gray-600">Nama Produk</span>
                <span className="font-semibold text-gray-900 text-right">{trx.productName}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-gray-600">Kategori Asuransi</span>
                <span className="font-semibold text-gray-900 text-right">{shortCategory}</span>
              </div>
              {trx.policyType && (
                <div className="flex justify-between gap-4">
                  <span className="text-gray-600">Jenis Pertanggungan</span>
                  <span className="font-semibold text-gray-900 text-right">{trx.policyType}</span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-gray-600">Periode Perlindungan</span>
                <span className="font-semibold text-gray-900 text-right">{trx.policyPeriod}</span>
              </div>
            </div>
          </div>

          <div className="pt-4">
            <h3 className="text-[13px] font-bold text-gray-900 mb-3">Informasi Pembayaran</h3>
            <div className="space-y-2.5 text-[12.5px]">
              <div className="grid grid-cols-[1fr_auto_90px] items-center">
                <span className="text-gray-600">Total Premi</span>
                <span className="text-gray-400">Rp</span>
                <span className="font-semibold text-gray-900 text-right">
                  {formatNumberOnly(trx.basePremium)}
                </span>
              </div>
              <div className="grid grid-cols-[1fr_auto_90px] items-center pb-3 border-b border-gray-100">
                <span className="text-gray-600">Biaya Platform</span>
                <span className="text-gray-400">Rp</span>
                <span className="font-semibold text-gray-900 text-right">
                  {formatNumberOnly(trx.platformFee)}
                </span>
              </div>
              <div className="grid grid-cols-[1fr_auto_90px] items-center pt-1 text-[13.5px]">
                <span className="font-bold text-[#F5A623]">Total Pembayaran</span>
                <span className="text-gray-400 text-[12.5px]">Rp</span>
                <span className="font-bold text-[#F5A623] text-right">
                  {formatNumberOnly(trx.totalPayment)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-2xs border border-gray-100 overflow-hidden">
          <button
            type="button"
            onClick={() => setIsTrxOpen((prev) => !prev)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left cursor-pointer"
          >
            <h3 className="text-[13px] font-bold text-gray-900">Informasi Transaksi</h3>
            {isTrxOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          {isTrxOpen && (
            <div className="px-4 pb-4 space-y-2.5 text-[12.5px]">
              <div className="flex justify-between gap-4">
                <span className="text-gray-600">Nomor Transaksi</span>
                <span className="font-semibold text-gray-900">{trx.transactionNumber}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-gray-600">Waktu Transaksi</span>
                <span className="font-semibold text-gray-900">{trx.transactionTime}</span>
              </div>
              {effectiveStatus === 'berhasil' && (
                <div className="flex justify-between gap-4">
                  <span className="text-gray-600">Waktu Pembayaran</span>
                  <span className="font-semibold text-gray-900">{trx.paymentTime || '-'}</span>
                </div>
              )}
              {effectiveStatus === 'dibatalkan' && (
                <div className="flex justify-between gap-4">
                  <span className="text-gray-600">
                    {isExpiredView ? 'Waktu Kedaluwarsa' : 'Waktu Pembatalan'}
                  </span>
                  <span className="font-semibold text-gray-900">
                    {trx.cancelTime || trx.expiredAt || '-'}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {effectiveStatus === 'belum_bayar' && !isExpiredView && (
          <div className="pt-4 pb-6">
            <button
              type="button"
              onClick={() => setShowCancelConfirm(true)}
              className="w-full bg-white hover:bg-[#FFF5F5] border border-[#D32F2F] text-[#D32F2F] font-semibold text-[14px] h-[46px] rounded-xl transition cursor-pointer"
            >
              Batalkan Pesanan
            </button>
          </div>
        )}

        {effectiveStatus === 'berhasil' && trx.policyId && (
          <div className="pt-4 pb-6">
            <Link
              href={`/profil/polis/${trx.policyId}`}
              className="w-full bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] h-[46px] rounded-xl flex items-center justify-center transition"
            >
              Lihat Status Polis
            </Link>
          </div>
        )}
      </div>

      {showCancelConfirm && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[330px] bg-white rounded-2xl p-6 flex flex-col items-center text-center shadow-xl">
            <img
              src="/images/notif-question.svg"
              alt="Batalkan Transaksi"
              className="w-[74px] h-[74px] object-contain mb-4"
            />
            <h3 className="text-[15px] font-bold text-gray-900 mb-1.5">Batalkan Transaksi</h3>
            <p className="text-[12.5px] text-gray-500 leading-relaxed mb-6">
              Anda yakin ingin membatalkan transaksi asuransi ini?
            </p>
            <div className="w-full grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setShowCancelConfirm(false)}
                className="w-full h-[42px] bg-[#FFF3DF] text-[#F5A623] font-semibold text-[13px] rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmCancel}
                className="w-full h-[42px] bg-[#F5A623] text-white font-semibold text-[13px] rounded-lg cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Memproses...' : 'Ya, Batalkan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCancelSuccess && (
        <div className="fixed inset-0 bg-black/55 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[320px] bg-white rounded-2xl p-6 flex flex-col items-center text-center shadow-xl">
            <img
              src="/images/notif-success.svg"
              alt="Pembatalan Berhasil"
              className="w-[74px] h-[74px] object-contain mb-4"
            />
            <h3 className="text-[15px] font-bold text-gray-900 mb-1">Pembatalan Berhasil</h3>
            <p className="text-[12.5px] text-gray-500 mb-6">
              Transaksi asuransi berhasil dibatalkan
            </p>
            <button
              type="button"
              onClick={() => setShowCancelSuccess(false)}
              className="w-full h-[42px] bg-[#F5A623] text-white font-semibold text-[13px] rounded-lg cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DetailTransaksiPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <DetailTransaksiContent />
    </Suspense>
  );
}