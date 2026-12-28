'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Banknote,
  Camera,
  Check,
  ChevronRight,
  Download,
  ImagePlus,
  X,
} from 'lucide-react';
import {
  buildClaimStorageFolder,
  getParticipantToken,
  notifyParticipantUnauthorized,
  uploadParticipantClaimDocument,
  dataUrlToFile,
} from '@/lib/api';
import CustomDatePickerField from '@/components/CustomDatePickerField';
import FilterDropdown from '@/components/FilterDropdown';

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/+$/, '');

type ClaimTab = 'diproses' | 'selesai' | 'batal';

interface ClaimRecord {
  id: string;
  policyId?: string;
  policyNumber?: string;
  tab: ClaimTab;
  claimNumber: string;
  productName: string;
  provider: string;
  providerLogo: string;
  categoryLabel: string;
  period: string;
  coverageType?: string;
  price: number;
  claimStatus:
    | 'Pengajuan Klaim'
    | 'Menunggu Persetujuan'
    | 'Revisi Dokumen'
    | 'REVISION_REQUIRED'
    | 'SPK Terbit'
    | 'SKHP Terbit'
    | 'Sedang Diperbaiki'
    | 'Dokumen Dikirim'
    | 'Proses Pembayaran'
    | 'Santunan Dibayar'
    | 'Perbaikan Selesai'
    | 'Klaim Selesai'
    | 'Klaim Dibatalkan'
    | 'Klaim Ditolak'
    | 'Dibatalkan'
    | 'Selesai';
  revisionReason?: string;
  revisionDocTitle?: string;
  revisionDocId?: string;
  revisedDocument?: string;
  rejectionReason?: string;
  submittedDate: string;
  submittedTimestamp: string;
  revisionTimestamp?: string;
  verificationTimestamp?: string;
  spkTimestamp?: string;
  skhpTimestamp?: string;
  approvalTimestamp?: string;
  paymentTimestamp?: string;
  repairTimestamp?: string;
  completedTimestamp?: string;
  closedTimestamp?: string;
  lossCause?: string;
  otherImpacts?: string;
  claimType: string;
  replacementMethod?: string;
  compensationAmount?: string;
  disbursedAmount?: string;
  repairStartDate?: string;
  workshopPhotos?: string[];
  deliveryDate?: string;
  trackingNumber?: string;
  deliveryProofPhotos?: string[];
  recipient?: {
    name: string;
    bankAccount: string;
  };
  insuredName: string;
  insuredNik: string;
  insuredPhone: string;
  insuredEmail: string;
  insuredAddress: string;
}

const REPAIR_TERMS_STEPS = [
  'Unduh SPK.',
  'Bawa kendaraan Anda ke bengkel yang ditunjuk oleh pihak asuransi yang tertera pada Surat Perintah Kerja (SPK).',
  'Tunjukkan Surat Perintah Kerja (SPK) kepada pihak bengkel untuk mendapatkan layanan perbaikan kendaraan.',
  'Konfirmasi melalui aplikasi Proteksi Online apabila kendaraan Anda sudah dibawa dan mulai diperbaiki oleh pihak bengkel.',
  'Konfirmasi melalui aplikasi Proteksi Online apabila perbaikan kendaraan sudah selesai.',
];

function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount || 0).toLocaleString('id-ID');
}

function normalizeCategoryLabel(raw: string): string {
  const s = (raw || '').trim();
  if (!s) return '';
  return /^asuransi\s+/i.test(s) ? s : `Asuransi ${s}`;
}

function normalizeClaimStatus(
  raw?: string
): ClaimRecord['claimStatus'] {
  const s = (raw || '').trim();
  if (s === 'REVISION_REQUIRED') return 'Revisi Dokumen';
  return (s || 'Pengajuan Klaim') as ClaimRecord['claimStatus'];
}

function generateReceiptPreviewSvg(label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="320" viewBox="0 0 440 320">
    <rect width="440" height="320" rx="12" fill="#F3F4F6"/>
    <rect x="78" y="18" width="284" height="284" rx="8" fill="#FFFFFF" stroke="#CBD5E1"/>
    <line x1="104" y1="54" x2="336" y2="54" stroke="#94A3B8" stroke-width="3"/>
    <line x1="104" y1="76" x2="290" y2="76" stroke="#CBD5E1" stroke-width="2"/>
    <line x1="104" y1="96" x2="320" y2="96" stroke="#CBD5E1" stroke-width="2"/>
    <line x1="104" y1="128" x2="336" y2="128" stroke="#E2E8F0" stroke-width="2"/>
    <line x1="104" y1="150" x2="336" y2="150" stroke="#E2E8F0" stroke-width="2"/>
    <line x1="104" y1="172" x2="336" y2="172" stroke="#E2E8F0" stroke-width="2"/>
    <text x="220" y="226" font-family="Arial, sans-serif" font-size="13" font-weight="bold" fill="#334155" text-anchor="middle">${label.slice(0, 34)}</text>
    <text x="220" y="248" font-family="Arial, sans-serif" font-size="11" fill="#64748B" text-anchor="middle">Dokumen Revisi Terunggah</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function generateDeliveryProofSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="440" height="300" viewBox="0 0 440 300">
    <rect width="440" height="300" rx="12" fill="#D6C2A5"/>
    <rect x="46" y="42" width="348" height="216" rx="8" fill="#C4A47C"/>
    <rect x="86" y="88" width="268" height="122" rx="4" fill="#FFFFFF"/>
    <line x1="104" y1="110" x2="336" y2="110" stroke="#1E3A8A" stroke-width="4"/>
    <line x1="104" y1="132" x2="250" y2="132" stroke="#64748B" stroke-width="2.5"/>
    <line x1="104" y1="152" x2="310" y2="152" stroke="#94A3B8" stroke-width="2"/>
    <text x="220" y="184" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#1E293B" text-anchor="middle">RESI &amp; BUKTI PENGIRIMAN DOKUMEN</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function isClosedStatus(status: ClaimRecord['claimStatus']): boolean {
  return (
    status === 'Klaim Dibatalkan' ||
    status === 'Klaim Ditolak' ||
    status === 'Dibatalkan'
  );
}

function dataUrlToUploadFile(dataUrl: string, baseName: string): File {
  const safeBase = (baseName || 'dokumen-revisi')
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'dokumen-revisi';

  if (dataUrl.startsWith('data:image/svg+xml;utf8,')) {
    const svgText = decodeURIComponent(
      dataUrl.slice('data:image/svg+xml;utf8,'.length)
    );
    return new File([svgText], `${safeBase}.svg`, { type: 'image/svg+xml' });
  }

  return dataUrlToFile(dataUrl, `${safeBase}.jpg`);
}

function TrackingStatusKlaimContent() {
  const router = useRouter();

  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [dbCategories, setDbCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<ClaimTab>('diproses');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [typeFilter, setTypeFilter] = useState<string>('Semua');

  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);
  const [subDetailView, setSubDetailView] = useState<
    | 'main'
    | 'timeline'
    | 'revise_docs'
    | 'repair_terms'
    | 'repair_form'
    | 'payout_terms'
    | 'delivery_form'
  >('main');
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const [cancelModalState, setCancelModalState] = useState<
    'none' | 'confirm' | 'success'
  >('none');

  const [revisedPreview, setRevisedPreview] = useState<string | null>(null);
  const [revisedFile, setRevisedFile] = useState<File | null>(null);
  const [revisionAgreed, setRevisionAgreed] = useState(false);
  const [reviseModalState, setReviseModalState] = useState<
    'none' | 'confirm' | 'success'
  >('none');

  const [repairStartDate, setRepairStartDate] = useState<string>('');
  const [workshopPhotos, setWorkshopPhotos] = useState<string[]>([]);
  const [repairConfirmModal, setRepairConfirmModal] = useState(false);
  const [repairSavedToast, setRepairSavedToast] = useState(false);
  const [finishRepairModal, setFinishRepairModal] = useState<
    'none' | 'confirm' | 'success'
  >('none');

  const [deliveryDate, setDeliveryDate] = useState<string>('');
  const [trackingNumber, setTrackingNumber] = useState<string>('');
  const [deliveryProofPhotos, setDeliveryProofPhotos] = useState<string[]>([]);
  const [deliveryConfirmModal, setDeliveryConfirmModal] = useState(false);
  const [deliverySavedModal, setDeliverySavedModal] = useState(false);

  const [cameraContext, setCameraContext] = useState<
    null | 'revision' | 'workshop' | 'delivery_proof'
  >(null);
  const [cameraTempPreview, setCameraTempPreview] = useState<string | null>(null);
  const [cameraTempFile, setCameraTempFile] = useState<File | null>(null);

  const galleryInputRef = useRef<HTMLInputElement>(null);

  const loadClaims = useCallback(async (signal?: AbortSignal) => {
    const token = getParticipantToken();
    if (!token || !API_BASE) {
      setClaims([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/claims`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
        signal,
      });
      if (res.status === 401) {
        notifyParticipantUnauthorized('session_expired', token);
        setClaims([]);
        return;
      }
      const payload = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(payload?.message || 'Gagal memuat klaim');
      }
      const rawList: ClaimRecord[] = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
        ? payload.data
        : [];
      const normalized = rawList.map((row) => {
        const mappedStatus = normalizeClaimStatus(row.claimStatus);
        const isRev = mappedStatus === 'Revisi Dokumen';
        const isDone =
          mappedStatus === 'Klaim Selesai' ||
          mappedStatus === 'Perbaikan Selesai' ||
          mappedStatus === 'Santunan Dibayar' ||
          mappedStatus === 'Selesai';
        return {
          ...row,
          tab: isDone
            ? ('selesai' as const)
            : isRev
            ? ('diproses' as const)
            : row.tab || ('diproses' as const),
          claimStatus:
            isDone && mappedStatus === 'Selesai' ? 'Klaim Selesai' : mappedStatus,
          categoryLabel: normalizeCategoryLabel(row.categoryLabel || ''),
        };
      });
      if (!signal?.aborted) {
        setClaims(normalized);
      }
    } catch {
      if (!signal?.aborted) {
        setClaims([]);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const token = getParticipantToken();
    if (!token || !API_BASE) {
      setClaims([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    void loadClaims(controller.signal).finally(() => {
      clearTimeout(timer);
    });

    fetch(`${API_BASE}/api/v1/categories`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          notifyParticipantUnauthorized('session_expired', token);
          return null;
        }
        const payload = await res.json().catch(() => null);
        if (!res.ok) return null;
        return payload;
      })
      .then((payload) => {
        if (!active || !payload) return;
        const rows = Array.isArray(payload?.data) ? payload.data : [];
        const names = rows
          .map((r: { category_name?: string; name?: string }) =>
            normalizeCategoryLabel(r.category_name || r.name || '')
          )
          .filter(Boolean);
        if (names.length > 0) {
          setDbCategories(Array.from(new Set(names)));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [loadClaims]);

  const selectedClaim = claims.find((c) => c.id === selectedClaimId) || null;

  const typeOptions = useMemo(() => {
    const merged = new Set<string>([
      ...dbCategories,
      ...claims.map((c) => c.categoryLabel).filter(Boolean),
    ]);
    return [
      { value: 'Semua', label: 'Semua Tipe' },
      ...Array.from(merged).map((cat) => ({ value: cat, label: cat })),
    ];
  }, [dbCategories, claims]);

  const statusOptions = useMemo(() => {
    const baseByTab: Record<ClaimTab, string[]> = {
      diproses: [
        'Pengajuan Klaim',
        'Menunggu Persetujuan',
        'Revisi Dokumen',
        'SPK Terbit',
        'SKHP Terbit',
        'Sedang Diperbaiki',
        'Dokumen Dikirim',
        'Proses Pembayaran',
      ],
      selesai: [
        'Santunan Dibayar',
        'Perbaikan Selesai',
        'Klaim Selesai',
        'Selesai',
      ],
      batal: ['Klaim Dibatalkan', 'Klaim Ditolak', 'Dibatalkan'],
    };

    const dynamicStatuses = claims
      .filter((c) => c.tab === activeTab)
      .map((c) => c.claimStatus)
      .filter(Boolean);

    const merged = new Set<string>([...baseByTab[activeTab], ...dynamicStatuses]);
    return [
      { value: 'Semua', label: 'Status' },
      ...Array.from(merged).map((st) => ({ value: st, label: st })),
    ];
  }, [claims, activeTab]);

  const filteredClaims = claims.filter((item) => {
    const matchTab = item.tab === activeTab;
    const matchStatus =
      statusFilter === 'Semua' || item.claimStatus === statusFilter;
    const matchType =
      typeFilter === 'Semua' || item.categoryLabel === typeFilter;
    return matchTab && matchStatus && matchType;
  });

  const postClaimAction = async (
    path: string,
    body?: Record<string, unknown>
  ) => {
    const token = getParticipantToken();
    if (!token || !API_BASE || !selectedClaim) return null;

    setSubmitting(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/claims/${encodeURIComponent(selectedClaim.id)}${path}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: body ? JSON.stringify(body) : undefined,
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data?.message || 'Gagal memproses aksi klaim');
        return null;
      }
      return data;
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancelClaim = async () => {
    if (!selectedClaim) return;
    const data = await postClaimAction('/cancel');
    if (!data) return;

    setClaims((prev) =>
      prev.map((c) =>
        c.id === selectedClaim.id
          ? {
              ...c,
              tab: 'batal',
              claimStatus: 'Klaim Dibatalkan',
              closedTimestamp: data?.closedTimestamp || c.closedTimestamp,
            }
          : c
      )
    );
    setCancelModalState('success');
  };

  const handleConfirmSubmitRevision = async () => {
    if (!selectedClaim || (!revisedFile && !revisedPreview)) return;

    const docLabel =
      selectedClaim.revisionDocTitle ||
      selectedClaim.revisionDocId ||
      'dokumen-revisi';

    setSubmitting(true);
    try {
      const fileToUpload =
        revisedFile ||
        dataUrlToUploadFile(revisedPreview || '', docLabel);

      const revisionFolder = buildClaimStorageFolder({
        policyNumber: selectedClaim.policyNumber,
        holderName: selectedClaim.insuredName,
        claimCode: selectedClaim.claimNumber,
        bucket: 'revisions',
      });

      const uploaded = await uploadParticipantClaimDocument({
        file: fileToUpload,
        fileName: fileToUpload.name || `${docLabel}.jpg`,
        label: docLabel,
        folder: revisionFolder,
      });

      if (!uploaded?.object_key) {
        throw new Error('Gagal mendapatkan lokasi dokumen hasil unggah');
      }

      const token = getParticipantToken();
      if (!token || !API_BASE) {
        throw new Error('Sesi peserta tidak valid');
      }

      const res = await fetch(
        `${API_BASE}/api/v1/claims/${encodeURIComponent(selectedClaim.id)}/revise`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            document_key: uploaded.object_key,
            document_preview: uploaded.object_key,
            revision_doc_id: selectedClaim.revisionDocId || '',
            revision_doc_title: selectedClaim.revisionDocTitle || '',
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.message || 'Gagal mengirim dokumen revisi');
      }

      setClaims((prev) =>
        prev.map((c) =>
          c.id === selectedClaim.id
            ? {
                ...c,
                claimStatus: 'Pengajuan Klaim',
                revisionReason: undefined,
                revisionDocTitle: undefined,
                revisionDocId: undefined,
                revisedDocument: uploaded.object_key,
              }
            : c
        )
      );
      await loadClaims();
      setReviseModalState('success');
    } catch (err) {
      alert(
        err instanceof Error ? err.message : 'Gagal mengirim dokumen revisi'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmStartRepair = async () => {
    if (!selectedClaim) return;
    const data = await postClaimAction('/repair-start', {
      start_date: repairStartDate,
      photos: workshopPhotos,
    });
    if (!data) return;

    setClaims((prev) =>
      prev.map((c) =>
        c.id === selectedClaim.id
          ? {
              ...c,
              claimStatus: 'Sedang Diperbaiki',
              repairStartDate,
              workshopPhotos,
              repairTimestamp: data?.repairTimestamp || c.repairTimestamp,
            }
          : c
      )
    );
    setRepairConfirmModal(false);
    setRepairSavedToast(true);
  };

  const handleConfirmFinishRepair = async () => {
    if (!selectedClaim) return;
    const data = await postClaimAction('/repair-finish');
    if (!data) return;

    setClaims((prev) =>
      prev.map((c) =>
        c.id === selectedClaim.id
          ? {
              ...c,
              tab: 'selesai',
              claimStatus: 'Perbaikan Selesai',
              completedTimestamp:
                data?.completedTimestamp || c.completedTimestamp,
            }
          : c
      )
    );
    setFinishRepairModal('success');
  };

  const handleConfirmDeliverySubmit = async () => {
    if (!selectedClaim) return;
    const data = await postClaimAction('/delivery-confirm', {
      delivery_date: deliveryDate,
      tracking_number: trackingNumber,
      photos: deliveryProofPhotos,
    });
    if (!data) return;

    setClaims((prev) =>
      prev.map((c) =>
        c.id === selectedClaim.id
          ? {
              ...c,
              claimStatus: 'Dokumen Dikirim',
              deliveryDate,
              trackingNumber,
              deliveryProofPhotos,
            }
          : c
      )
    );
    setDeliveryConfirmModal(false);
    setDeliverySavedModal(true);
  };

  const handleDownloadDocument = (
    docType: 'SPK' | 'SKHP' | 'BUKTI-PEMBAYARAN' | 'SURAT-PENOLAKAN',
    claim: ClaimRecord
  ) => {
    const label =
      docType === 'SKHP'
        ? 'SURAT KESEPAKATAN HARGA PENGGANTIAN (SKHP) — ACA ASURANSI'
        : docType === 'BUKTI-PEMBAYARAN'
        ? 'BUKTI PEMBAYARAN SANTUNAN KLAIM — ACA ASURANSI'
        : docType === 'SURAT-PENOLAKAN'
        ? `SURAT PENOLAKAN KLAIM — ACA ASURANSI\nAlasan Penolakan: ${
            claim.rejectionReason || 'Kejadian termasuk dalam pengecualian polis'
          }`
        : 'SURAT PERINTAH KERJA (SPK) — ACA ASURANSI';
    const content = `${label}\nNomor Klaim: ${claim.claimNumber}\nProduk: ${claim.productName}\nJenis Klaim: ${claim.claimType}`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${docType}-${claim.claimNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (cameraContext && selectedClaim) {
    const isWorkshop = cameraContext === 'workshop';
    const isDeliveryProof = cameraContext === 'delivery_proof';

    const headerTitle = isDeliveryProof
      ? 'Foto Bukti Pengiriman'
      : isWorkshop
      ? 'Foto Kendaraan dibengkel'
      : 'Foto Dokumen Revisi';

    const helperText = isDeliveryProof
      ? 'Pastikan resi dan bukti pengiriman berada pada area terang dan terlihat jelas'
      : isWorkshop
      ? 'Pastikan kendaraan berada pada area terang dan terlihat jelas'
      : 'Pastikan dokumen berada pada area terang dan tulisan terbaca jelas';

    const samplePreview = isDeliveryProof
      ? generateDeliveryProofSvg()
      : isWorkshop
      ? '/images/kendaraan.png'
      : generateReceiptPreviewSvg(
          selectedClaim.revisionDocTitle ||
            'Kwitansi Tagihan Dokter/Rumah Sakit'
        );

    return (
      <div className="fixed inset-0 bg-[#6E6E6E] z-50 flex flex-col justify-between text-white">
        <header className="bg-[#0D0D0D] px-4 h-15 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setCameraContext(null);
              setCameraTempPreview(null);
              setCameraTempFile(null);
            }}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-[16px] font-semibold">{headerTitle}</h1>
        </header>

        <div className="flex-1 flex items-center justify-center px-5">
          {cameraTempPreview ? (
            <div className="w-full max-w-md rounded-2xl overflow-hidden bg-white shadow-xl">
              <img
                src={cameraTempPreview}
                alt={headerTitle}
                className="w-full h-56 object-cover"
              />
            </div>
          ) : (
            <div className="w-full max-w-md h-56 rounded-2xl border-2 border-white/90 bg-white/10 backdrop-blur-[1px] flex flex-col items-center justify-center p-4 text-center">
              <Camera size={36} className="text-white/80 mb-2" />
              <p className="text-[12.5px] text-white/90 font-medium px-4">
                {headerTitle}
              </p>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-1.5 bg-black/45 hover:bg-black/65 text-white text-[11px] px-3 py-1.5 rounded-full cursor-pointer transition"
              >
                <ImagePlus size={13} />
                <span>Pilih dari Galeri</span>
              </button>
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  setCameraTempFile(file);
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      setCameraTempPreview(reader.result);
                    }
                  };
                  reader.readAsDataURL(file);
                }}
                className="hidden"
              />
            </div>
          )}
        </div>

        <div className="bg-[#0D0D0D] px-6 pt-5 pb-9">
          {cameraTempPreview ? (
            <div className="max-w-md mx-auto flex items-center justify-between px-4">
              <button
                type="button"
                onClick={() => {
                  setCameraTempPreview(null);
                  setCameraTempFile(null);
                }}
                className="text-[15px] font-medium text-white hover:opacity-80 cursor-pointer"
              >
                Ambil Ulang
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isDeliveryProof) {
                    setDeliveryProofPhotos((prev) => [...prev, cameraTempPreview]);
                  } else if (isWorkshop) {
                    setWorkshopPhotos((prev) => [...prev, cameraTempPreview]);
                  } else {
                    setRevisedPreview(cameraTempPreview);
                    setRevisedFile(cameraTempFile);
                  }
                  setCameraContext(null);
                  setCameraTempPreview(null);
                  setCameraTempFile(null);
                }}
                className="text-[15px] font-semibold text-white hover:opacity-80 cursor-pointer"
              >
                Simpan
              </button>
            </div>
          ) : (
            <div className="max-w-md mx-auto flex flex-col items-center text-center">
              <p className="text-[12.5px] text-white/90 max-w-[260px] leading-relaxed mb-6">
                {helperText}
              </p>
              <button
                type="button"
                onClick={() => {
                  setCameraTempFile(null);
                  setCameraTempPreview(samplePreview);
                }}
                aria-label="Ambil Foto"
                className="w-16 h-16 rounded-full border-2 border-white p-1 flex items-center justify-center hover:scale-105 active:scale-95 transition cursor-pointer"
              >
                <span className="w-full h-full rounded-full bg-white block" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (selectedClaim && subDetailView === 'payout_terms') {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-6">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSubDetailView('main')}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Ketentuan Pencairan Dana
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4">
            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <h2 className="text-[13.5px] font-bold text-gray-900 pb-3 mb-3.5 border-b border-gray-100">
                Ikuti langkah-langkah berikut ;
              </h2>

              <div className="space-y-4 text-[12.5px] text-gray-800 leading-relaxed">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FCEBF3] text-[#D81B60] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <p className="pt-0.5">Unduh SKHP</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadDocument('SKHP', selectedClaim)}
                    className="px-3.5 h-8 rounded-lg bg-[#FCEBF3] hover:bg-[#f9dce9] text-[#D81B60] font-semibold text-[11.5px] inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer"
                  >
                    <span>Unduh Disini</span>
                    <Download size={13} />
                  </button>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#FCEBF3] text-[#D81B60] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <p>Isi dan lengkapi form SKHP</p>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#FCEBF3] text-[#D81B60] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <div>
                    <p>
                      Kirim semua dokumen fisik yang tertera pada SKHP ke alamat
                      berikut ;
                    </p>
                    <p className="font-bold text-gray-900 mt-1.5">
                      Kantor ACA Asuransi
                    </p>
                    <p className="text-gray-800">
                      Jl. Wisma Asia Lt 10,12–15 Jl. Let. Jend. S.Parman Kav
                      79 Slipi, Jakarta.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#FCEBF3] text-[#D81B60] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                    4
                  </span>
                  <div>
                    <p>
                      Konfirmasi pengiriman dokumen dengan ketentuan berikut :
                    </p>
                    <ul className="list-disc pl-5 mt-1.5 space-y-1 text-gray-800">
                      <li>Lampirkantanggal pengiriman.</li>
                      <li>
                        Lampirkannomor resi apabila dikirim melalui jasa
                        ekspedisi.
                      </li>
                      <li>Lampirkansurat/foto bukti pengiriman.</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-6">
          <button
            type="button"
            onClick={() => {
              setDeliveryDate(selectedClaim.deliveryDate || '');
              setTrackingNumber(selectedClaim.trackingNumber || '');
              setDeliveryProofPhotos(selectedClaim.deliveryProofPhotos || []);
              setSubDetailView('delivery_form');
            }}
            className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
          >
            Konfirmasi Pengiriman Dokumen
          </button>
        </div>
      </div>
    );
  }

  if (selectedClaim && subDetailView === 'delivery_form') {
    const canSaveDelivery = Boolean(
      deliveryDate && deliveryProofPhotos.length > 0
    );
    const showLockedSlot = deliveryProofPhotos.length > 0;

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-6">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSubDetailView('payout_terms')}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Konfirmasi Pengiriman
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3.5">
            <CustomDatePickerField
              label="Tanggal Pengiriman"
              value={deliveryDate}
              onChange={setDeliveryDate}
              required
            />

            <div className="bg-white rounded-xl px-4 h-[54px] border border-gray-200 focus-within:border-[#D81B60] flex flex-col justify-center transition-colors">
              <label className="block text-[10.5px] text-gray-400 leading-none mb-1">
                Nomor resi (Opsional)
              </label>
              <input
                type="text"
                value={trackingNumber}
                onChange={(e) => setTrackingNumber(e.target.value)}
                placeholder="Nomor resi (Opsional)"
                className="w-full text-[13.5px] font-medium text-gray-900 placeholder:text-gray-500 placeholder:font-normal focus:outline-none bg-transparent"
              />
            </div>

            <div className="pt-1">
              <p className="text-[13px] font-semibold text-gray-900 mb-2.5">
                Bukti Pengiriman
                <span className="text-[#D32F2F]">*</span>
              </p>

              <div className="grid grid-cols-3 gap-3">
                {deliveryProofPhotos.map((photoSrc, idx) => (
                  <div
                    key={idx}
                    className="relative h-24 rounded-xl overflow-hidden bg-[#D6C2A5] border border-gray-200"
                  >
                    <img
                      src={photoSrc}
                      alt={`Bukti Pengiriman ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDeliveryProofPhotos((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      aria-label="Hapus Bukti Pengiriman"
                      className="w-5 h-5 rounded-full bg-[#D32F2F] text-white flex items-center justify-center cursor-pointer"
                      style={{ position: 'absolute', top: '6px', right: '6px' }}
                    >
                      <X size={11} strokeWidth={3} />
                    </button>
                  </div>
                ))}

                {deliveryProofPhotos.length < 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCameraTempPreview(null);
                      setCameraContext('delivery_proof');
                    }}
                    className="h-24 rounded-xl bg-[#FFF6E5] hover:bg-[#ffefd1] border border-dashed border-[#F5A623] flex flex-col items-center justify-center gap-1.5 text-[#F5A623] transition cursor-pointer"
                  >
                    <Camera size={22} />
                    <span className="text-[11.5px] font-medium">
                      Ambil Foto
                    </span>
                  </button>
                )}

                {showLockedSlot && deliveryProofPhotos.length < 2 && (
                  <div className="h-24 rounded-xl bg-[#EAEAEA] border border-dashed border-gray-300 flex flex-col items-center justify-center gap-1.5 text-gray-400">
                    <Camera size={22} />
                    <span className="text-[11.5px] font-medium">
                      Ambil Foto
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-6">
          <button
            type="button"
            disabled={!canSaveDelivery || submitting}
            onClick={() => setDeliveryConfirmModal(true)}
            className={`w-full h-[48px] rounded-xl font-semibold text-[14.5px] text-white transition cursor-pointer ${
              canSaveDelivery
                ? 'bg-[#F5A623] hover:bg-[#e59819]'
                : 'bg-[#D6D6D6] cursor-not-allowed'
            }`}
          >
            Simpan
          </button>
        </div>

        {deliveryConfirmModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#D81B60] flex items-center justify-center">
                <span className="text-[28px] font-bold text-[#F5A623] leading-none">
                  ?
                </span>
              </div>
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Konfirmasi
              </h3>
              <p className="text-[12.5px] text-gray-700 leading-relaxed mb-6">
                Kirim Bukti Pengiriman Dokumen?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setDeliveryConfirmModal(false)}
                  className="h-[42px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[13.5px] transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmDeliverySubmit}
                  className="h-[42px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] transition cursor-pointer"
                >
                  {submitting ? 'Memproses...' : 'Ya, Kirim'}
                </button>
              </div>
            </div>
          </div>
        )}

        {deliverySavedModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#D81B60] flex items-center justify-center">
                <Check size={30} className="text-[#F5A623]" strokeWidth={2.8} />
              </div>
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Bukti Pengiriman Terkirim
              </h3>
              <p className="text-[12.5px] text-gray-700 leading-relaxed mb-6">
                Bukti pengiriman dokumen fisik SKHP telah berhasil disimpan dan
                sedang diverifikasi.
              </p>
              <button
                type="button"
                onClick={() => {
                  setDeliverySavedModal(false);
                  setSubDetailView('main');
                }}
                className="px-7 h-[42px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[13.5px] transition cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (selectedClaim && subDetailView === 'repair_terms') {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-6">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSubDetailView('main')}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Ketentuan Perbaikan Kendaraan
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4">
            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <h2 className="text-[13.5px] font-bold text-gray-900 pb-3 mb-3.5 border-b border-gray-100">
                Ikuti langkah-langkah berikut ;
              </h2>

              <div className="space-y-4">
                {REPAIR_TERMS_STEPS.map((text, idx) => (
                  <div key={text} className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FCEBF3] text-[#D81B60] text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <p className="text-[12.5px] text-gray-800 leading-relaxed">
                      {text}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-6">
          <button
            type="button"
            onClick={() => {
              setRepairStartDate(selectedClaim.repairStartDate || '');
              setWorkshopPhotos(selectedClaim.workshopPhotos || []);
              setSubDetailView('repair_form');
            }}
            className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
          >
            Kendaraan Sedang Diperbaiki
          </button>
        </div>
      </div>
    );
  }

  if (selectedClaim && subDetailView === 'repair_form') {
    const canSaveRepair = Boolean(repairStartDate && workshopPhotos.length > 0);
    const showLockedSlot = workshopPhotos.length > 0;

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-6">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSubDetailView('repair_terms')}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Konfirmasi Perbaikan
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-4">
            <CustomDatePickerField
              label="Tanggal Mulai Perbaikan"
              value={repairStartDate}
              onChange={setRepairStartDate}
              required
            />

            <div>
              <p className="text-[13px] font-semibold text-gray-900 mb-2.5">
                Foto kendaraan dibengkel
                <span className="text-[#D32F2F]">*</span>
              </p>

              <div className="grid grid-cols-3 gap-3">
                {workshopPhotos.map((photoSrc, idx) => (
                  <div
                    key={idx}
                    className="relative h-24 rounded-xl overflow-hidden bg-gray-800 border border-gray-200"
                  >
                    <img
                      src={photoSrc}
                      alt={`Foto Bengkel ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setWorkshopPhotos((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      aria-label="Hapus Foto"
                      className="w-5 h-5 rounded-full bg-[#D32F2F] text-white flex items-center justify-center cursor-pointer"
                      style={{ position: 'absolute', top: '6px', right: '6px' }}
                    >
                      <X size={11} strokeWidth={3} />
                    </button>
                  </div>
                ))}

                {workshopPhotos.length < 3 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCameraTempPreview(null);
                      setCameraContext('workshop');
                    }}
                    className="h-24 rounded-xl bg-[#FFF6E5] hover:bg-[#ffefd1] border border-dashed border-[#F5A623] flex flex-col items-center justify-center gap-1.5 text-[#F5A623] transition cursor-pointer"
                  >
                    <Camera size={22} />
                    <span className="text-[11.5px] font-medium">
                      Ambil Foto
                    </span>
                  </button>
                )}

                {showLockedSlot && workshopPhotos.length < 2 && (
                  <div className="h-24 rounded-xl bg-[#EAEAEA] border border-dashed border-gray-300 flex flex-col items-center justify-center gap-1.5 text-gray-400">
                    <Camera size={22} />
                    <span className="text-[11.5px] font-medium">
                      Ambil Foto
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-6">
          <button
            type="button"
            disabled={!canSaveRepair || submitting}
            onClick={() => setRepairConfirmModal(true)}
            className={`w-full h-[48px] rounded-xl font-semibold text-[14.5px] text-white transition cursor-pointer ${
              canSaveRepair
                ? 'bg-[#F5A623] hover:bg-[#e59819]'
                : 'bg-[#D6D6D6] cursor-not-allowed'
            }`}
          >
            Simpan
          </button>
        </div>

        {repairConfirmModal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#D81B60] flex items-center justify-center">
                <span className="text-[28px] font-bold text-[#F5A623] leading-none">
                  ?
                </span>
              </div>
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Konfirmasi
              </h3>
              <p className="text-[12.5px] text-gray-700 leading-relaxed mb-6">
                Kirim Bukti Perbaikan Kendaraan?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRepairConfirmModal(false)}
                  className="h-[42px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[13.5px] transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmStartRepair}
                  className="h-[42px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] transition cursor-pointer"
                >
                  {submitting ? 'Memproses...' : 'Ya, Kirim'}
                </button>
              </div>
            </div>
          </div>
        )}

        {repairSavedToast && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#D81B60] flex items-center justify-center">
                <Check size={30} className="text-[#F5A623]" strokeWidth={2.8} />
              </div>
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Konfirmasi Tersimpan
              </h3>
              <p className="text-[12.5px] text-gray-700 leading-relaxed mb-6">
                Informasi tanggal mulai perbaikan dan foto kendaraan di bengkel
                telah berhasil disimpan.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRepairSavedToast(false);
                  setSubDetailView('main');
                }}
                className="px-7 h-[42px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[13.5px] transition cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (selectedClaim && subDetailView === 'revise_docs') {
    const docTitle =
      selectedClaim.revisionDocTitle || 'Kwitansi Tagihan Dokter/Rumah Sakit';
    const canSubmitRevision = Boolean(revisedPreview && revisionAgreed);

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-6">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSubDetailView('main')}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Revisi Dokumen
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-3.5 space-y-3">
            <div className="bg-white rounded-2xl p-3.5 shadow-2xs border border-gray-100 flex items-center gap-3">
              <div className="w-12 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                <img
                  src={selectedClaim.providerLogo}
                  alt={selectedClaim.provider}
                  className="max-h-7 max-w-full object-contain"
                />
              </div>
              <div>
                <p className="text-[11px] text-gray-400">Jenis Klaim</p>
                <p className="text-[12.5px] font-semibold text-gray-900 leading-snug mt-0.5">
                  {selectedClaim.claimType}
                </p>
              </div>
            </div>

            <p className="text-[12.5px] text-gray-800">
              Silahkan unggah ulang dokumen berikut
            </p>

            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <h3 className="text-[13.5px] font-semibold text-gray-900 mb-1 leading-snug">
                {docTitle}
              </h3>
              {selectedClaim.revisionReason && (
                <p className="text-[12px] text-[#C62828] bg-[#FFF5F5] border border-[#FBCFE8] rounded-lg px-3 py-2 mb-3">
                  Catatan Revisi: {selectedClaim.revisionReason}
                </p>
              )}

              {revisedPreview ? (
                <div className="relative inline-block">
                  <img
                    src={revisedPreview}
                    alt={docTitle}
                    className="w-28 h-20 object-cover rounded-xl border border-gray-200"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setRevisedPreview(null);
                      setRevisedFile(null);
                    }}
                    className="w-5 h-5 rounded-full bg-[#FCEBF3] text-[#D81B60] flex items-center justify-center shadow-2xs cursor-pointer"
                    style={{ position: 'absolute', top: '-6px', right: '-6px' }}
                  >
                    <X size={11} strokeWidth={2.5} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCameraTempPreview(null);
                    setCameraTempFile(null);
                    setCameraContext('revision');
                  }}
                  className="w-full h-[50px] rounded-xl bg-[#FFF6E5] hover:bg-[#ffefd1] border border-[#F5A623]/40 px-4 flex items-center justify-between transition cursor-pointer"
                >
                  <span className="text-[12.5px] font-medium text-[#F5A623]">
                    Ambil Gambar
                  </span>
                  <span className="w-8 h-8 rounded-full bg-[#FCE9C5] text-[#F5A623] flex items-center justify-center">
                    <Camera size={16} />
                  </span>
                </button>
              )}
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <label
                onClick={() => setRevisionAgreed((prev) => !prev)}
                className="flex items-start gap-3 cursor-pointer select-none"
              >
                <span
                  className={`w-5 h-5 mt-0.5 rounded flex items-center justify-center border transition shrink-0 ${
                    revisionAgreed
                      ? 'bg-[#F5A623] border-[#F5A623] text-white'
                      : 'bg-white border-gray-300'
                  }`}
                >
                  {revisionAgreed && <Check size={13} strokeWidth={3} />}
                </span>
                <span className="text-[12px] text-gray-800 leading-relaxed">
                  Saya menyatakan bahwa seluruh data dan dokumen yang saya unggah
                  adalah benar, lengkap, dan sesuai dengan kondisi sebenarnya.
                  Saya bertanggung jawab penuh atas keabsahan informasi tersebut.
                </span>
              </label>
            </div>
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-6">
          <button
            type="button"
            disabled={!canSubmitRevision || submitting}
            onClick={() => setReviseModalState('confirm')}
            className={`w-full h-[46px] rounded-xl font-semibold text-[14px] text-white transition cursor-pointer ${
              canSubmitRevision
                ? 'bg-[#F5A623] hover:bg-[#e59819]'
                : 'bg-[#D6D6D6] cursor-not-allowed'
            }`}
          >
            Kirim Dokumen
          </button>
        </div>

        {reviseModalState === 'confirm' && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#D81B60] flex items-center justify-center">
                <span className="text-[28px] font-bold text-[#F5A623] leading-none">
                  ?
                </span>
              </div>
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Kirim Dokumen
              </h3>
              <p className="text-[12.5px] text-gray-700 leading-relaxed">
                Pastikan data yang diunggah sudah benar.
              </p>
              <p className="text-[12.5px] text-gray-700 mt-3 mb-6">
                Anda yakin ingin melanjutkan
                <br />
                pengiriman dokumen?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setReviseModalState('none')}
                  className="h-[42px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[13.5px] transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmSubmitRevision}
                  className="h-[42px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] transition cursor-pointer"
                >
                  {submitting ? 'Memproses...' : 'Ya, Lanjutkan'}
                </button>
              </div>
            </div>
          </div>
        )}

        {reviseModalState === 'success' && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#D81B60] flex items-center justify-center">
                <Check size={30} className="text-[#F5A623]" strokeWidth={2.8} />
              </div>
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Dokumen Terkirim
              </h3>
              <p className="text-[12.5px] text-gray-700 leading-relaxed mb-6">
                Pihak Asuransi akan segera memeriksa
                <br />
                pengajuan klaim Anda.
              </p>
              <button
                type="button"
                onClick={() => {
                  setReviseModalState('none');
                  setRevisedPreview(null);
                  setRevisedFile(null);
                  setRevisionAgreed(false);
                  setSubDetailView('main');
                }}
                className="px-6 h-[42px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[13.5px] transition cursor-pointer"
              >
                Lihat Klaim Saya
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (selectedClaim && subDetailView === 'timeline') {
    const isRejected = selectedClaim.claimStatus === 'Klaim Ditolak';
    const isCancelled =
      selectedClaim.claimStatus === 'Klaim Dibatalkan' ||
      selectedClaim.claimStatus === 'Dibatalkan';
    const isClosed = isRejected || isCancelled;
    const isRevision = selectedClaim.claimStatus === 'Revisi Dokumen';
    const isCompleted =
      selectedClaim.claimStatus === 'Perbaikan Selesai' ||
      selectedClaim.claimStatus === 'Santunan Dibayar' ||
      selectedClaim.claimStatus === 'Klaim Selesai' ||
      selectedClaim.claimStatus === 'Selesai';
    const isRepairFlow =
      !isClosed &&
      (selectedClaim.replacementMethod === 'Perbaikan Kendaraan' ||
        selectedClaim.claimStatus === 'Sedang Diperbaiki' ||
        selectedClaim.claimStatus === 'SPK Terbit' ||
        selectedClaim.claimStatus === 'Perbaikan Selesai');
    const isPaymentFlow = !isClosed && !isRepairFlow && isCompleted;
    const isVehicleClaim = selectedClaim.categoryLabel === 'Asuransi Kendaraan';

    const bannerText = isRejected
      ? 'Klaim Anda tidak memenuhi ketentuan polis.'
      : isCancelled
      ? 'Pengajuan Klaim Anda dibatalkan'
      : isRevision
      ? 'Terdapat dokumen yang perlu direvisi'
      : isCompleted
      ? isRepairFlow
        ? 'Perbaikan Kendaraan Anda sudah Selesai'
        : 'Pembayaran Santunan Asuransi Anda sudah selesai'
      : selectedClaim.claimStatus === 'Proses Pembayaran'
      ? 'Pembayaran santunan sedang diproses.'
      : selectedClaim.claimStatus === 'SKHP Terbit' ||
        selectedClaim.claimStatus === 'Dokumen Dikirim'
      ? 'Klaim Anda diterima dan SKHP berhasil terbit. Harap segera mengirimkan dokumen fisik yang tertera pada SKHP.'
      : selectedClaim.claimStatus === 'Sedang Diperbaiki'
      ? 'Kendaraan Anda sedang diperbaiki oleh pihak bengkel.'
      : selectedClaim.claimStatus === 'SPK Terbit'
      ? 'Klaim Anda diterima dan SPK berhasil terbit'
      : 'Pengajuan Klaim Anda sedang dalam proses';

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col pb-6">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubDetailView('main')}
              className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Detail Klaim
            </h1>
          </div>
        </header>

        <div
          className={`w-full px-4 py-3 text-white text-[12px] font-medium flex items-center gap-2.5 ${
            isClosed
              ? 'bg-[#B71C1C]'
              : isCompleted
              ? 'bg-[#1B7A2B]'
              : 'bg-[#F5A623]'
          }`}
        >
          <span className="w-5 h-5 rounded-full border border-white flex items-center justify-center text-[11px] font-bold leading-none shrink-0">
            i
          </span>
          <span className="leading-snug">{bannerText}</span>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3">
          <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
            <p className="text-[11.5px] text-gray-400">Jenis Klaim</p>
            <p className="text-[13.5px] font-semibold text-gray-900 mt-1">
              {selectedClaim.claimType}
            </p>
          </div>

          <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-3.5">
            <div>
              <p className="text-[11.5px] text-gray-400">Nomor Klaim</p>
              <p className="text-[14px] font-bold text-gray-900 mt-1">
                {selectedClaim.claimNumber}
              </p>
            </div>

            <div className="pt-2 border-t border-gray-100 space-y-3">
              <TimelineStep
                label="Pengajuan Klaim"
                timestamp={selectedClaim.submittedTimestamp}
                state="ok"
              />
              {selectedClaim.verificationTimestamp && (
                <TimelineStep
                  label="Verifikasi Dokumen"
                  timestamp={selectedClaim.verificationTimestamp}
                  state="ok"
                />
              )}
              {selectedClaim.revisionTimestamp && (
                <TimelineStep
                  label="Revisi Dokumen"
                  timestamp={selectedClaim.revisionTimestamp}
                  state="ok"
                />
              )}
              {(selectedClaim.approvalTimestamp ||
                (isCompleted &&
                  (selectedClaim.verificationTimestamp ||
                    selectedClaim.paymentTimestamp ||
                    selectedClaim.completedTimestamp))) &&
                !isClosed && (
                  <TimelineStep
                    label="Klaim Diterima"
                    timestamp={
                      selectedClaim.approvalTimestamp ||
                      selectedClaim.verificationTimestamp ||
                      selectedClaim.paymentTimestamp ||
                      selectedClaim.completedTimestamp ||
                      '-'
                    }
                    state="ok"
                  />
                )}
              {isVehicleClaim && selectedClaim.skhpTimestamp && (
                <TimelineStep
                  label="SKHP Terbit"
                  timestamp={selectedClaim.skhpTimestamp}
                  state="ok"
                />
              )}
              {selectedClaim.spkTimestamp && (
                <TimelineStep
                  label="SPK Terbit"
                  timestamp={selectedClaim.spkTimestamp}
                  state="ok"
                />
              )}
              {selectedClaim.repairTimestamp && (
                <TimelineStep
                  label="Kendaraan Diperbaiki"
                  timestamp={selectedClaim.repairTimestamp}
                  state="ok"
                />
              )}
              {(isPaymentFlow || selectedClaim.paymentTimestamp) && (
                <TimelineStep
                  label="Proses Pembayaran"
                  timestamp={
                    selectedClaim.paymentTimestamp ||
                    selectedClaim.completedTimestamp ||
                    '-'
                  }
                  state="ok"
                />
              )}
              {isCompleted && (
                <TimelineStep
                  label="Klaim Selesai"
                  timestamp={
                    selectedClaim.completedTimestamp ||
                    selectedClaim.paymentTimestamp ||
                    '-'
                  }
                  state="ok"
                />
              )}
              {isClosed && (
                <TimelineStep
                  label={isRejected ? 'Klaim Ditolak' : 'Klaim Dibatalkan'}
                  timestamp={selectedClaim.closedTimestamp || '-'}
                  state="fail"
                />
              )}
            </div>
          </div>

          {isRejected && selectedClaim.rejectionReason && (
            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <p className="text-[11.5px] text-gray-400">Alasan Penolakan</p>
              <p className="text-[13px] font-semibold text-gray-900 mt-1">
                {selectedClaim.rejectionReason}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (selectedClaim) {
    const isRejected = selectedClaim.claimStatus === 'Klaim Ditolak';
    const isCancelled =
      selectedClaim.claimStatus === 'Klaim Dibatalkan' ||
      selectedClaim.claimStatus === 'Dibatalkan';
    const isClosed = isRejected || isCancelled;
    const isRevision = selectedClaim.claimStatus === 'Revisi Dokumen';
    const isRepairing = selectedClaim.claimStatus === 'Sedang Diperbaiki';
    const isSpkIssued = selectedClaim.claimStatus === 'SPK Terbit';
    const isSkhpIssued =
      selectedClaim.claimStatus === 'SKHP Terbit' ||
      selectedClaim.claimStatus === 'Dokumen Dikirim';
    const isFinished =
      !isClosed &&
      (selectedClaim.tab === 'selesai' ||
        selectedClaim.claimStatus === 'Klaim Selesai' ||
        selectedClaim.claimStatus === 'Perbaikan Selesai' ||
        selectedClaim.claimStatus === 'Santunan Dibayar' ||
        selectedClaim.claimStatus === 'Selesai');
    const isPaidFinished =
      isFinished &&
      selectedClaim.claimStatus !== 'Perbaikan Selesai' &&
      selectedClaim.replacementMethod !== 'Perbaikan Kendaraan';
    const canCancel =
      selectedClaim.tab === 'diproses' &&
      !isClosed &&
      !isFinished &&
      !isSpkIssued &&
      !isSkhpIssued &&
      !isRepairing;

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-6">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedClaimId(null);
                  setSubDetailView('main');
                }}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">Detail</h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3.5">
            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <div className="flex items-center gap-3.5 pb-3.5">
                <div className="w-14 h-11 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                  <img
                    src={selectedClaim.providerLogo}
                    alt={selectedClaim.provider}
                    className="max-h-8 max-w-full object-contain"
                  />
                </div>
                <div>
                  <h2 className="text-[15px] font-bold text-gray-900">
                    {selectedClaim.productName}
                  </h2>
                  <p className="text-[12px] text-gray-700 mt-0.5">
                    Periode Perlindungan :{' '}
                    <span className="font-bold">{selectedClaim.period}</span>
                  </p>
                </div>
              </div>

              <h3 className="text-[13px] font-bold text-gray-900 mb-2.5">
                Informasi Polis
              </h3>
              <div className="space-y-2.5 text-[12.5px]">
                <Row label="Nama Produk" value={selectedClaim.productName} />
                <Row
                  label="Kategori Asuransi"
                  value={selectedClaim.categoryLabel.replace('Asuransi ', '')}
                />
                {selectedClaim.coverageType && (
                  <Row
                    label="Jenis Pertanggungan"
                    value={selectedClaim.coverageType}
                  />
                )}
                <Row label="Premi" value={formatRupiah(selectedClaim.price)} />
              </div>

              <div className="mt-4 pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowPolicyModal(true)}
                  className="px-5 h-[36px] rounded-lg bg-[#FCEBF3] hover:bg-[#f9dce9] text-[#D81B60] font-semibold text-[12px] inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <span>Lihat Detail Polis</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-[13px] font-bold text-gray-900 mb-2">
                Informasi Klaim
              </h3>
              <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
                <div className="space-y-2.5 text-[12.5px]">
                  <Row label="Nomor Klaim" value={selectedClaim.claimNumber} />
                  <Row
                    label="Tanggal Pengajuan"
                    value={selectedClaim.submittedDate}
                  />
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-gray-600">Status</span>
                    <span
                      className={`font-semibold ${
                        isClosed
                          ? 'text-[#D32F2F]'
                          : isFinished
                          ? 'text-[#2E7D32]'
                          : 'text-[#F5A623]'
                      }`}
                    >
                      {isFinished ? 'Klaim Selesai' : selectedClaim.claimStatus}
                    </span>
                  </div>
                  {selectedClaim.revisionReason && (
                    <Row label="Alasan" value={selectedClaim.revisionReason} />
                  )}
                </div>

                <div className="mt-4 pt-1 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setSubDetailView('timeline')}
                    className="px-5 h-[36px] rounded-lg bg-[#FCEBF3] hover:bg-[#f9dce9] text-[#D81B60] font-semibold text-[12px] inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <span>Lihat Detail</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </div>

            {!isClosed && selectedClaim.recipient && (
              <div>
                <h3 className="text-[13px] font-bold text-gray-900 mb-2">
                  Penerima Dana Santunan
                </h3>
                <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13.5px] font-bold text-gray-900">
                      {selectedClaim.recipient.name}
                    </p>
                    <p className="text-[12px] text-gray-600 mt-0.5">
                      {selectedClaim.recipient.bankAccount}
                    </p>
                  </div>
                  <span className="w-10 h-10 rounded-full bg-[#FFF4E0] text-[#F5A623] flex items-center justify-center shrink-0">
                    <Banknote size={19} />
                  </span>
                </div>
              </div>
            )}

            {isRejected && (
              <button
                type="button"
                onClick={() =>
                  handleDownloadDocument('SURAT-PENOLAKAN', selectedClaim)
                }
                className="w-full h-[46px] rounded-xl bg-white hover:bg-[#FFF9F0] border border-[#F5A623] text-[#F5A623] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>Unduh Dokumen/Surat Penolakan</span>
                <Download size={16} />
              </button>
            )}

            {isPaidFinished && (
              <button
                type="button"
                onClick={() =>
                  handleDownloadDocument('BUKTI-PEMBAYARAN', selectedClaim)
                }
                className="w-full h-[46px] rounded-xl bg-white hover:bg-[#FFF9F0] border border-[#F5A623] text-[#F5A623] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <span>Unduh Bukti Pembayaran</span>
                <Download size={16} />
              </button>
            )}

            {!isClosed && !isFinished && isSkhpIssued && (
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleDownloadDocument('SKHP', selectedClaim)}
                  className="w-full h-[46px] rounded-xl bg-white hover:bg-[#FFF9F0] border border-[#F5A623] text-[#F5A623] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <span>Unduh SKHP Disini</span>
                  <Download size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setSubDetailView('payout_terms')}
                  className="w-full h-[46px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] transition cursor-pointer"
                >
                  Lihat Ketentuan Pencairan Dana
                </button>
              </div>
            )}

            {!isClosed && !isFinished && isSpkIssued && (
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleDownloadDocument('SPK', selectedClaim)}
                  className="w-full h-[46px] rounded-xl bg-white hover:bg-[#FFF9F0] border border-[#F5A623] text-[#F5A623] font-semibold text-[13.5px] flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <span>Unduh SPK Disini</span>
                  <Download size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setSubDetailView('repair_terms')}
                  className="w-full h-[46px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] transition cursor-pointer"
                >
                  Lihat Ketentuan Perbaikan
                </button>
              </div>
            )}

            {!isClosed && !isFinished && isRepairing && (
              <button
                type="button"
                onClick={() => setFinishRepairModal('confirm')}
                className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] transition cursor-pointer"
              >
                Konfirmasi Perbaikan Selesai
              </button>
            )}
          </div>
        </div>

        {canCancel && (
          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-6 space-y-2.5">
            {isRevision ? (
              <button
                type="button"
                onClick={() => setSubDetailView('revise_docs')}
                className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
              >
                Revisi Dokumen
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setCancelModalState('confirm')}
                className="w-full h-[48px] rounded-xl bg-[#F5D0D8] hover:bg-[#efc0cb] text-[#C62828] font-bold text-[14px] transition cursor-pointer"
              >
                Batalkan Klaim
              </button>
            )}
          </div>
        )}

        {finishRepairModal === 'confirm' && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Konfirmasi
              </h3>
              <p className="text-[12.5px] text-gray-700 leading-relaxed mb-6">
                Apakah perbaikan sudah selesai ?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFinishRepairModal('none')}
                  className="h-[42px] rounded-xl bg-[#FFF4E0] text-[#F5A623] font-semibold text-[13.5px] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmFinishRepair}
                  className="h-[42px] rounded-xl bg-[#F5A623] text-white font-semibold text-[13.5px] cursor-pointer"
                >
                  {submitting ? 'Memproses...' : 'Ya, Selesai'}
                </button>
              </div>
            </div>
          </div>
        )}

        {finishRepairModal === 'success' && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Perbaikan Selesai
              </h3>
              <button
                type="button"
                onClick={() => {
                  setFinishRepairModal('none');
                  setActiveTab('selesai');
                  setStatusFilter('Semua');
                }}
                className="mt-4 px-7 h-[42px] rounded-xl bg-[#FFF4E0] text-[#F5A623] font-semibold text-[13.5px] cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        )}

        {showPolicyModal && (
          <div className="fixed inset-0 bg-black/55 z-50 flex items-end md:items-center justify-center">
            <div className="w-full max-w-xl bg-white rounded-t-3xl md:rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                <h3 className="text-[15px] font-bold text-gray-900">
                  Detail Polis — {selectedClaim.productName}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowPolicyModal(false)}
                  className="p-1 text-gray-700 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="space-y-2 text-[12.5px]">
                <Row
                  label="Nama Tertanggung"
                  value={selectedClaim.insuredName || '-'}
                />
                <Row
                  label="NIK e-KTP"
                  value={selectedClaim.insuredNik || '-'}
                />
                <Row
                  label="Nomor Telepon"
                  value={selectedClaim.insuredPhone || '-'}
                />
                <Row label="Email" value={selectedClaim.insuredEmail || '-'} />
                <Row
                  label="Alamat"
                  value={selectedClaim.insuredAddress || '-'}
                />
              </div>
            </div>
          </div>
        )}

        {cancelModalState === 'confirm' && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Batalkan Pengajuan Klaim
              </h3>
              <p className="text-[12.5px] text-gray-700 leading-relaxed mb-6">
                Anda yakin ingin membatalkan pengajuan klaim?
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setCancelModalState('none')}
                  className="h-[42px] rounded-xl bg-[#FFF4E0] text-[#F5A623] font-semibold text-[13.5px] cursor-pointer"
                >
                  Kembali
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmCancelClaim}
                  className="h-[42px] rounded-xl bg-[#F5A623] text-white font-semibold text-[13.5px] cursor-pointer"
                >
                  {submitting ? 'Memproses...' : 'Ya, Batalkan'}
                </button>
              </div>
            </div>
          </div>
        )}

        {cancelModalState === 'success' && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Klaim Dibatalkan
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCancelModalState('none');
                  setSelectedClaimId(null);
                  setActiveTab('batal');
                  setStatusFilter('Semua');
                }}
                className="mt-4 px-7 h-[42px] rounded-xl bg-[#FFF4E0] text-[#F5A623] font-semibold text-[13.5px] cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100dvh-64px)] bg-[#F7F7F7] flex flex-col pb-8">
      <div
        className="relative overflow-hidden text-white px-4 md:px-6 h-24 flex items-center"
        style={{
          background:
            'linear-gradient(90deg, #8B0D5B 0%, #B81462 55%, #D31B6C 100%)',
        }}
      >
        <div className="max-w-3xl w-full mx-auto flex items-center justify-between">
          <h1 className="text-[20px] font-bold tracking-tight">Klaim Polis</h1>
          <img
            src="/images/logo.svg"
            alt="Logo Proteksi Online"
            className="w-12 h-12 object-contain"
          />
        </div>
      </div>

      <div className="bg-white border-b border-gray-200">
        <div className="max-w-3xl mx-auto grid grid-cols-3 text-[13px] font-semibold">
          {(
            [
              { key: 'diproses', label: 'Diproses' },
              { key: 'selesai', label: 'Selesai' },
              { key: 'batal', label: 'Batal' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setActiveTab(tab.key);
                setStatusFilter('Semua');
              }}
              className={`py-3.5 text-center border-b-2 transition cursor-pointer ${
                activeTab === tab.key
                  ? 'border-[#D81B60] text-[#D81B60]'
                  : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-3.5 space-y-3">
        <div
          className={`grid gap-3 ${
            activeTab === 'selesai' ? 'grid-cols-1' : 'grid-cols-2'
          }`}
        >
          {activeTab !== 'selesai' && (
            <FilterDropdown
              value={statusFilter}
              options={statusOptions}
              onChange={setStatusFilter}
              ariaLabel="Filter Status"
            />
          )}

          <FilterDropdown
            value={typeFilter}
            options={typeOptions}
            onChange={setTypeFilter}
            ariaLabel="Filter Tipe Asuransi"
          />
        </div>

        {loading ? (
          <div className="space-y-3">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-32 rounded-2xl bg-white border border-gray-100 animate-pulse"
              />
            ))}
          </div>
        ) : filteredClaims.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-12 h-14 rounded-lg bg-[#E0E0E0] flex flex-col justify-center px-2.5 gap-1.5">
              <span className="h-1 w-full bg-[#BDBDBD] rounded-full" />
              <span className="h-1 w-4/5 bg-[#BDBDBD] rounded-full" />
              <span className="h-1 w-3/5 bg-[#BDBDBD] rounded-full" />
            </div>
            <p className="text-[13px] font-medium text-gray-400">
              Tidak ada klaim
            </p>
            <button
              type="button"
              onClick={() => router.push('/klaim')}
              className="px-4 h-9 rounded-lg bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] text-[12px] font-semibold transition cursor-pointer"
            >
              Ajukan Klaim Baru
            </button>
          </div>
        ) : (
          filteredClaims.map((claim) => (
            <button
              key={claim.id}
              type="button"
              onClick={() => {
                setSelectedClaimId(claim.id);
                setSubDetailView('main');
              }}
              className="w-full bg-white hover:bg-gray-50/70 rounded-2xl p-4 shadow-2xs border border-gray-100 text-left transition cursor-pointer"
            >
              <span className="inline-block bg-[#FFF6E5] text-[#F5A623] text-[10.5px] font-semibold px-2.5 py-1 rounded-md mb-2.5">
                {claim.categoryLabel}
              </span>

              <div className="flex items-center gap-3.5 pb-3 border-b border-gray-100">
                <div className="w-14 h-11 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                  <img
                    src={claim.providerLogo}
                    alt={claim.provider}
                    className="max-h-8 object-contain"
                  />
                </div>
                <div>
                  <h2 className="text-[14.5px] font-bold text-gray-900">
                    {claim.productName}
                  </h2>
                  <p className="text-[12px] text-gray-700 mt-0.5">
                    Periode Perlindungan :{' '}
                    <span className="font-bold">{claim.period}</span>
                  </p>
                </div>
              </div>

              <div className="pt-3 flex items-end justify-between gap-4">
                <div>
                  <span className="block text-[11px] text-gray-400">
                    Status Klaim
                  </span>
                  <span
                    className={`block text-[12.5px] font-semibold mt-0.5 ${
                      isClosedStatus(claim.claimStatus)
                        ? 'text-[#D32F2F]'
                        : claim.tab === 'selesai'
                        ? 'text-[#2E7D32]'
                        : 'text-[#F5A623]'
                    }`}
                  >
                    {claim.claimStatus}
                  </span>
                </div>

                <div className="text-right">
                  <span className="block text-[11px] text-gray-400">
                    Tanggal Pengajuan
                  </span>
                  <span className="block text-[12.5px] font-bold text-gray-900 mt-0.5">
                    {claim.submittedDate}
                  </span>
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}

function TimelineStep({
  label,
  timestamp,
  state,
}: {
  label: string;
  timestamp: string;
  state: 'ok' | 'fail';
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
          state === 'fail'
            ? 'bg-[#F8BBD0] text-[#D32F2F]'
            : 'bg-[#A5D6A7] text-white'
        }`}
      >
        {state === 'fail' ? (
          <X size={13} strokeWidth={2.8} />
        ) : (
          <Check size={13} strokeWidth={3} />
        )}
      </span>
      <div>
        <p className="text-[13px] font-bold text-gray-900">{label}</p>
        <p className="text-[11.5px] text-gray-400 mt-0.5">{timestamp}</p>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-gray-600 shrink-0">{label}</span>
      <span className="font-semibold text-gray-900 text-right">{value}</span>
    </div>
  );
}

export default function TrackingStatusKlaimPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <TrackingStatusKlaimContent />
    </Suspense>
  );
}