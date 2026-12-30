'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import ProductInfoOverlay, {
  InfoSheetType,
} from '@/components/ProductInfoOverlay';

const API_BASE = process.env.NEXT_PUBLIC_API_URL;

interface AccidentBenefit {
  risk: string;
  coverage: string;
  isCheck?: boolean;
}

interface AccidentPlanItem {
  planName: string;
  premi: number;
  protectionPeriod: string;
  maxPurchase: string;
  features: string[];
  benefits: AccidentBenefit[];
}

interface AccidentProductDetail {
  id: string;
  name: string;
  provider: string;
  logo: string;
  logoColor?: string;
  periodLabel: string;
  price: number;
  description?: string;
  terms?: string[];
  exclusions?: string[];
  claimTerms?: string[];
  claimTermsText?: string;
  plans: AccidentPlanItem[];
}

function formatRupiah(amount: number): string {
  return 'Rp ' + Math.round(amount).toLocaleString('id-ID');
}

function DetailProdukKecelakaanContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const productId = params?.id || '';

  const [activeSheet, setActiveSheet] = useState<InfoSheetType | null>(null);
  const [product, setProduct] = useState<AccidentProductDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);

    fetch(`${API_BASE}/api/v1/accident/products`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const rows: AccidentProductDetail[] = Array.isArray(payload?.data)
          ? payload.data
          : [];
        const found = rows.find((p) => p.id === productId) || rows[0] || null;
        setProduct(found);
      })
      .catch(() => {
        if (!active) return;
        setProduct(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [productId]);

  const firstPlan = product?.plans?.[0];
  const benefits =
    firstPlan?.benefits?.map((b) => ({
      risk: b.risk,
      compensation: b.coverage || 'Terjamin',
    })) || [];

  const overlayProduct = product
    ? {
        id: product.id,
        name: product.name,
        provider: product.provider,
        logo: product.logo,
        period: firstPlan?.protectionPeriod || product.periodLabel,
        price: product.price,
        benefits,
        terms: product.terms || [],
        exclusions: product.exclusions || [],
        claimTerms: product.claimTerms || [],
        claimTermsText: product.claimTermsText || '',
      }
    : null;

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
          <h1 className="text-[16px] font-bold text-gray-900">
            Detail Asuransi
          </h1>
        </div>
      </header>

      <div className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-4 space-y-3.5 pb-24">
        {loading ? (
          <div className="h-44 rounded-2xl bg-white border border-gray-100 animate-pulse" />
        ) : !product ? (
          <div className="bg-white rounded-2xl p-8 text-center border border-gray-100 text-[13px] text-gray-600">
            Data produk tidak ditemukan.
          </div>
        ) : (
          <>
            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
                <img
                  src={product.logo}
                  alt={product.provider}
                  className="w-12 h-8 object-contain"
                />
                <div>
                  <h2 className="text-[15px] font-bold text-gray-900">
                    {product.name}
                  </h2>
                  <p className="text-[11.5px] text-gray-500">
                    {product.provider}
                  </p>
                </div>
              </div>

              <div className="pt-3 flex items-center justify-between">
                <div>
                  <p className="text-[11px] text-gray-400">
                    Periode Perlindungan
                  </p>
                  <p className="text-[13px] font-semibold text-gray-800 mt-0.5">
                    {firstPlan?.protectionPeriod || product.periodLabel}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-gray-400">Premi</p>
                  <p className="text-[16px] font-bold text-[#F5A623] mt-0.5">
                    {product.price > 0
                      ? formatRupiah(product.price)
                      : 'Sesuai Polis'}
                  </p>
                </div>
              </div>
            </div>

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
                      <span className="text-gray-700 leading-relaxed whitespace-pre-line">
                        {b.risk}
                      </span>
                      <span className="font-bold text-gray-900 shrink-0">
                        {b.compensation}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="py-3 text-[12px] text-gray-600">
                    {product.description ||
                      'Perlindungan kecelakaan diri sesuai ketentuan polis.'}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-2xl divide-y divide-gray-100 shadow-2xs border border-gray-100">
              <button
                type="button"
                onClick={() => setActiveSheet('terms')}
                className="w-full px-4 py-3.5 flex items-center justify-between text-[13px] font-semibold text-gray-800 hover:bg-gray-50 cursor-pointer"
              >
                <span>Syarat dan Ketentuan</span>
                <ChevronRight size={18} className="text-gray-400" />
              </button>

              <button
                type="button"
                onClick={() => setActiveSheet('exclusions')}
                className="w-full px-4 py-3.5 flex items-center justify-between text-[13px] font-semibold text-gray-800 hover:bg-gray-50 cursor-pointer"
              >
                <span>Pengecualian</span>
                <ChevronRight size={18} className="text-gray-400" />
              </button>

              <button
                type="button"
                onClick={() => setActiveSheet('claim')}
                className="w-full px-4 py-3.5 flex items-center justify-between text-[13px] font-semibold text-gray-800 hover:bg-gray-50 cursor-pointer"
              >
                <span>Cara Klaim</span>
                <ChevronRight size={18} className="text-gray-400" />
              </button>
            </div>
          </>
        )}
      </div>

      {product && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4 z-30">
          <div className="max-w-3xl mx-auto">
            <Link
              href={`/asuransi/kecelakaan/${product.id}/beli`}
              className="w-full h-[46px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] flex items-center justify-center transition"
            >
              Beli Asuransi Ini
            </Link>
          </div>
        </div>
      )}

      {activeSheet && overlayProduct && (
        <ProductInfoOverlay
          product={overlayProduct as never}
          type={activeSheet}
          onClose={() => setActiveSheet(null)}
        />
      )}
    </div>
  );
}

export default function DetailProdukKecelakaanPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <DetailProdukKecelakaanContent />
    </Suspense>
  );
}