'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { fetchLegalContentBySlug, LegalContentItem } from '@/lib/api';

export default function SyaratKetentuanPage() {
  const router = useRouter();
  const [content, setContent] = useState<LegalContentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    fetchLegalContentBySlug('terms')
      .then((data) => setContent(data))
      .catch((err) =>
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Gagal memuat Syarat dan Ketentuan'
        )
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-dvh md:min-h-[calc(100vh-64px)] bg-[#F7F7F7] flex flex-col">
      {/* Top Bar Putih */}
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
            {content?.content_title || 'Syarat dan Ketentuan'}
          </h1>
        </div>
      </header>

      {/* Isi Konten dari Database */}
      <div className="flex-1 max-w-3xl w-full mx-auto px-4 md:px-6 py-4 pb-24">
        {loading ? (
          <div className="bg-white rounded-2xl p-6 text-center text-[13px] text-gray-500 border border-gray-100">
            Memuat Syarat dan Ketentuan...
          </div>
        ) : errorMsg ? (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-[12.5px] text-red-700">
            {errorMsg}
          </div>
        ) : (
          <div className="bg-white rounded-2xl p-5 md:p-6 shadow-2xs border border-gray-100">
            {content?.content_body ? (
              <div
                className="prose prose-sm max-w-none text-[13.5px] text-gray-700 leading-relaxed space-y-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_h1]:text-base [&_h1]:font-bold [&_h2]:text-[15px] [&_h2]:font-bold [&_h3]:text-[14px] [&_h3]:font-semibold"
                dangerouslySetInnerHTML={{ __html: content.content_body }}
              />
            ) : (
              <p className="text-[13px] text-gray-500 text-center py-8">
                Konten Syarat dan Ketentuan belum tersedia di database.
              </p>
            )}

            {content?.updated_at && (
              <p className="text-[11.5px] text-gray-400 mt-5 pt-3 border-t border-gray-100">
                Terakhir diperbarui: {content.updated_at}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}