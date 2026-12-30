'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { formatRupiah } from '@/lib/mockAccidentProducts';
import { fetchLegalContentBySlug } from '@/lib/api';
import {
  extractGuideSteps,
  hasVisibleGuideText,
  sanitizeGuideHtml,
} from '@/lib/claimGuide';

export type InfoSheetType = 'terms' | 'exclusions' | 'claim';

export interface OverlayProductInput {
  id: string;
  name: string;
  provider: string;
  logo: string;
  price: number;
  terms?: string[];
  exclusions?: Array<string | { title: string; items: string[] }>;
  claimTerms?: string[];
  claimTermsText?: string;
}

export default function ProductInfoOverlay({
  product,
  type,
  onClose,
}: {
  product: OverlayProductInput;
  type: InfoSheetType;
  onClose: () => void;
}) {
  const [globalClaimGuideHtml, setGlobalClaimGuideHtml] = useState('');
  const [loadingClaimGuide, setLoadingClaimGuide] = useState(type === 'claim');
  const [claimGuideError, setClaimGuideError] = useState('');

  // Kunci scroll halaman belakang selama overlay terbuka agar tidak double scrollbar
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = originalOverflow;
    };
  }, []);

  // Selalu baca Cara Klaim global terbaru dari API/DB (tanpa fallback statis lama)
  useEffect(() => {
    if (type !== 'claim') return;
    let active = true;
    setLoadingClaimGuide(true);
    setClaimGuideError('');
    setGlobalClaimGuideHtml('');

    fetchLegalContentBySlug('claim-guide')
      .then((res) => {
        if (!active) return;
        const cleaned = sanitizeGuideHtml(res?.content_body || '');
        setGlobalClaimGuideHtml(hasVisibleGuideText(cleaned) ? cleaned : '');
      })
      .catch(() => {
        if (!active) return;
        setClaimGuideError('Gagal memuat panduan cara klaim dari server.');
      })
      .finally(() => {
        if (active) setLoadingClaimGuide(false);
      });

    return () => {
      active = false;
    };
  }, [type]);

  const titleMap: Record<InfoSheetType, string> = {
    terms: 'Syarat dan Ketentuan',
    exclusions: 'Pengecualian',
    claim: 'Cara Klaim',
  };

  const termsList = Array.isArray(product.terms)
    ? product.terms.map((t) => String(t).trim()).filter(Boolean)
    : [];

  const exclusionsList = Array.isArray(product.exclusions)
    ? product.exclusions
    : [];

  const claimTermsLines =
    Array.isArray(product.claimTerms) && product.claimTerms.length > 0
      ? product.claimTerms.map((t) => String(t).trim()).filter(Boolean)
      : (product.claimTermsText || '')
          .split(/\r?\n/)
          .map((t) => t.trim())
          .filter(Boolean);

  return (
    <div className="fixed inset-0 bg-[#F7F7F7] z-50 flex flex-col overflow-hidden">
      {/* 1. Top Header Putih dengan Tombol X di Kiri */}
      <header className="bg-white border-b border-gray-100 shrink-0 z-10">
        <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3.5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1 -ml-1 text-gray-800 hover:opacity-75 cursor-pointer"
          >
            <X size={21} strokeWidth={2} />
          </button>
          <h1 className="text-[16px] font-bold text-gray-900">
            {titleMap[type]}
          </h1>
        </div>

        {/* 2. Sub-Header Ringkasan Produk Putih */}
        <div className="bg-white border-t border-gray-100 shadow-2xs">
          <div className="max-w-3xl mx-auto px-4 md:px-6 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={product.logo}
                alt={product.provider}
                className="w-12 h-8 object-contain"
              />
              <span className="text-[14px] font-medium text-gray-900">
                {product.name}
              </span>
            </div>

            <div className="text-right">
              <p className="text-[11px] text-gray-500">Premi</p>
              <p className="text-[15px] font-bold text-gray-900 mt-0.5">
                {formatRupiah(product.price)}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* 3. Konten Utama */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 py-4 space-y-4">
          {/* TAMPILAN 1: SYARAT DAN KETENTUAN */}
          {type === 'terms' && (
            <div className="bg-white rounded-2xl p-4 md:p-5 shadow-2xs border border-gray-100">
              <h2 className="text-[14px] font-bold text-gray-900 pb-3 border-b border-gray-100">
                Syarat dan Ketentuan
              </h2>
              <div className="pt-3.5 space-y-3.5 text-[13px] text-gray-800 leading-relaxed">
                {termsList.length > 0 ? (
                  termsList.map((item, idx) => <p key={idx}>{item}</p>)
                ) : (
                  <p className="text-gray-500">
                    Syarat dan ketentuan produk ini belum tersedia di database.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAMPILAN 2: PENGECUALIAN */}
          {type === 'exclusions' && (
            <div className="bg-white rounded-2xl p-4 md:p-5 shadow-2xs border border-gray-100">
              <h2 className="text-[14px] font-bold text-gray-900 pb-3 border-b border-gray-100">
                Pengecualian
              </h2>
              <div className="pt-4 space-y-3.5 text-[13px] text-gray-800 leading-relaxed">
                {exclusionsList.length === 0 ? (
                  <p className="text-gray-500">
                    Data pengecualian produk ini belum tersedia di database.
                  </p>
                ) : (
                  exclusionsList.map((group, idx) => {
                    if (typeof group === 'string') {
                      return <p key={idx}>{group}</p>;
                    }
                    return (
                      <div key={idx}>
                        <div className="flex items-center gap-3 mb-2.5">
                          <span className="w-6 h-6 rounded-full bg-[#FCEBF3] text-[#D81B60] text-[12px] font-bold flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <h3 className="text-[13.5px] font-bold text-gray-900">
                            {group.title}
                          </h3>
                        </div>

                        <div className="pl-9 space-y-3 text-[12.5px] text-gray-800 leading-relaxed">
                          {(group.items || []).map((subItem, subIdx) => (
                            <p key={subIdx}>{subItem}</p>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAMPILAN 3: CARA KLAIM (2 KARTU PUTIH: Global SuperAdmin + Per Produk DB) */}
          {type === 'claim' && (
            <>
              {/* Kartu 1: Cara Klaim (Global SuperAdmin - slug: claim-guide) */}
              <div className="bg-white rounded-2xl p-4 md:p-5 shadow-2xs border border-gray-100">
                <h2 className="text-[14px] font-bold text-gray-900 pb-3 border-b border-gray-100">
                  Cara Klaim
                </h2>
                <div className="pt-3.5 text-[13px] text-gray-800 leading-relaxed">
                  {loadingClaimGuide ? (
                    <div className="space-y-2.5">
                      <div className="h-4 w-3/4 rounded bg-gray-100 animate-pulse" />
                      <div className="h-4 w-5/6 rounded bg-gray-100 animate-pulse" />
                      <div className="h-4 w-2/3 rounded bg-gray-100 animate-pulse" />
                    </div>
                  ) : claimGuideError ? (
                    <p className="text-red-600 text-[12.5px]">
                      {claimGuideError}
                    </p>
                  ) : globalClaimGuideHtml ? (
                    (() => {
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
                    })()
                  ) : (
                    <p className="text-gray-500">
                      Panduan cara klaim global belum diatur di SuperAdmin.
                    </p>
                  )}
                </div>
              </div>

              {/* Kartu 2: Ketentuan Klaim (Per Produk - insurance_products.claim_terms) */}
              <div className="bg-white rounded-2xl p-4 md:p-5 shadow-2xs border border-gray-100">
                <h2 className="text-[14px] font-bold text-gray-900 pb-3 border-b border-gray-100">
                  Ketentuan Klaim
                </h2>
                <div className="pt-3.5 space-y-2.5 text-[13px] text-gray-800 leading-relaxed">
                  {claimTermsLines.length > 0 ? (
                    claimTermsLines.map((rule, idx) => (
                      <p key={idx}>{rule}</p>
                    ))
                  ) : (
                    <p className="text-gray-500">
                      Ketentuan klaim khusus produk ini belum diisi.
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}