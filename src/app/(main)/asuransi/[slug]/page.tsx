'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  fetchCategories,
  fetchParticipantProducts,
  fetchParticipantVehicleMaster,
  type InsuranceCategory,
  type ParticipantProductItem,
  type ParticipantVehicleMasterItem,
} from '@/lib/api';
import FilterDropdown from '@/components/FilterDropdown';

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .replace(/^asuransi\s+/i, '')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatPrice(product: ParticipantProductItem): string {
  if (product.price_from && product.price_from.trim() !== '') {
    const numeric = Number(product.price_from.replace(/[^0-9.]/g, ''));
    if (Number.isFinite(numeric) && numeric > 0) {
      return `Mulai ${new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
      }).format(numeric)}`;
    }
    return product.price_from;
  }
  if (product.price && product.price > 0) {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      maximumFractionDigits: 0,
    }).format(product.price);
  }
  return 'Sesuai Polis';
}

function getInitials(name?: string): string {
  const parts = (name || 'AS').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function DynamicInsuranceCategoryContent() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = toSlug(String(params?.slug || ''));

  const [categories, setCategories] = useState<InsuranceCategory[]>([]);
  const [products, setProducts] = useState<ParticipantProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [detailProduct, setDetailProduct] = useState<ParticipantProductItem | null>(null);

  const [vehicleCategory, setVehicleCategory] = useState('ALL');
  const [brand, setBrand] = useState('ALL');
  const [series, setSeries] = useState('ALL');
  const [model, setModel] = useState('ALL');
  const [year, setYear] = useState('ALL');
  const [plateNumber, setPlateNumber] = useState('');
  const [vehicles, setVehicles] = useState<ParticipantVehicleMasterItem[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState(false);

  const activeCategory = useMemo(() => {
    return categories.find(
      (cat) =>
        cat.id.toLowerCase() === slug ||
        toSlug(cat.category_name || cat.name || '') === slug
    );
  }, [categories, slug]);

  const isVehicleFlow = useMemo(() => {
    const label = `${slug} ${activeCategory?.category_name || ''}`.toLowerCase();
    return label.includes('kendaraan') || label.includes('mobil') || label.includes('motor');
  }, [slug, activeCategory]);

  const pageTitle = useMemo(() => {
    const rawName = activeCategory?.category_name || activeCategory?.name;
    if (rawName) {
      return rawName.toLowerCase().startsWith('asuransi ')
        ? rawName
        : `Asuransi ${rawName}`;
    }
    if (!slug) return 'Produk Asuransi';
    return `Asuransi ${slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`;
  }, [activeCategory, slug]);

  useEffect(() => {
    let mounted = true;
    fetchCategories()
      .then((list) => {
        if (mounted) setCategories(list);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setErrorMsg('');

    fetchParticipantProducts({
      category: activeCategory?.id || slug,
      search: searchQuery.trim() || undefined,
    })
      .then((items) => {
        if (!mounted) return;
        const filtered = items.filter((item) => {
          if (!slug) return true;
          const itemSlug = toSlug(item.category_slug || item.category_name || '');
          const matchesCat =
            !item.category_id && !item.category_slug && !item.category_name
              ? true
              : itemSlug === slug ||
                item.category_id === activeCategory?.id ||
                itemSlug.includes(slug);
          if (!matchesCat) return false;

          if (!searchQuery.trim()) return true;
          const q = searchQuery.toLowerCase();
          return (
            (item.product_name || '').toLowerCase().includes(q) ||
            (item.provider_name || '').toLowerCase().includes(q) ||
            (item.summary || '').toLowerCase().includes(q)
          );
        });
        setProducts(filtered);
      })
      .catch((err: unknown) => {
        if (!mounted) return;
        setErrorMsg(
          err instanceof Error ? err.message : 'Gagal memuat daftar produk asuransi'
        );
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [slug, activeCategory?.id, searchQuery]);

  useEffect(() => {
    if (!isVehicleFlow) return;
    let mounted = true;
    setLoadingVehicles(true);
    fetchParticipantVehicleMaster({
      vehicle_category: vehicleCategory,
      brand,
      series,
      model,
      year,
      limit: 100,
    })
      .then((rows) => {
        if (mounted) setVehicles(rows);
      })
      .catch(() => {
        if (mounted) setVehicles([]);
      })
      .finally(() => {
        if (mounted) setLoadingVehicles(false);
      });
    return () => {
      mounted = false;
    };
  }, [isVehicleFlow, vehicleCategory, brand, series, model, year]);

  const vehicleOptions = useMemo(() => {
    const categoriesSet = new Set<string>();
    const brandsSet = new Set<string>();
    const seriesSet = new Set<string>();
    const modelsSet = new Set<string>();
    const yearsSet = new Set<string>();

    for (const v of vehicles) {
      if (v.vehicle_category) categoriesSet.add(v.vehicle_category);
      if (v.brand_name) brandsSet.add(v.brand_name);
      if (v.series_name) seriesSet.add(v.series_name);
      if (v.model_name) modelsSet.add(v.model_name);
      if (v.year) yearsSet.add(String(v.year));
    }

    return {
      categories: Array.from(categoriesSet).sort(),
      brands: Array.from(brandsSet).sort(),
      series: Array.from(seriesSet).sort(),
      models: Array.from(modelsSet).sort(),
      years: Array.from(yearsSet).sort((a, b) => Number(b) - Number(a)),
    };
  }, [vehicles]);

  const comparedProducts = useMemo(
    () => products.filter((p) => compareIds.includes(p.id)),
    [products, compareIds]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleBuyProduct = (product: ParticipantProductItem) => {
    const query = new URLSearchParams({
      productId: product.id,
      category: slug,
    });
    if (isVehicleFlow && plateNumber.trim()) {
      query.set('plate', plateNumber.trim().toUpperCase());
    }
    router.push(`/transaksi/checkout?${query.toString()}`);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
        <div>
          <Link href="/" className="text-sm font-medium text-pink-700 hover:underline">
            ← Kembali ke Beranda
          </Link>
          <h1 className="mt-1 text-2xl font-bold text-gray-900">{pageTitle}</h1>
          <p className="text-sm text-gray-600">
            Bandingkan manfaat polis dan pilih perlindungan sesuai kebutuhan Anda.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari produk atau mitra..."
            className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-pink-600 focus:outline-none"
          />
          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={() => setShowCompareModal(true)}
              className="rounded-lg bg-pink-700 px-4 py-2 text-sm font-semibold text-white hover:bg-pink-800"
            >
              Bandingkan ({compareIds.length})
            </button>
          )}
        </div>
      </div>

      {isVehicleFlow && (
        <section className="rounded-2xl border border-pink-100 bg-pink-50/50 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Filter Data Kendaraan</h2>
            {loadingVehicles && (
              <span className="text-xs text-gray-500">Memuat master kendaraan...</span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <input
              type="text"
              value={plateNumber}
              onChange={(e) => setPlateNumber(e.target.value)}
              placeholder="No. Plat (mis. B 1234 XYZ)"
              className="rounded-xl border border-gray-200 bg-white px-3.5 h-10 text-[12.5px]"
            />
            <FilterDropdown
              value={vehicleCategory}
              onChange={setVehicleCategory}
              ariaLabel="Filter Jenis Kendaraan"
              options={[
                { value: 'ALL', label: 'Semua Jenis' },
                ...vehicleOptions.categories.map((opt) => ({
                  value: opt,
                  label: opt,
                })),
              ]}
            />
            <FilterDropdown
              value={brand}
              onChange={setBrand}
              ariaLabel="Filter Merek Kendaraan"
              options={[
                { value: 'ALL', label: 'Semua Merek' },
                ...vehicleOptions.brands.map((opt) => ({
                  value: opt,
                  label: opt,
                })),
              ]}
            />
            <FilterDropdown
              value={series}
              onChange={setSeries}
              ariaLabel="Filter Seri Kendaraan"
              options={[
                { value: 'ALL', label: 'Semua Seri' },
                ...vehicleOptions.series.map((opt) => ({
                  value: opt,
                  label: opt,
                })),
              ]}
            />
            <FilterDropdown
              value={model}
              onChange={setModel}
              ariaLabel="Filter Model Kendaraan"
              options={[
                { value: 'ALL', label: 'Semua Model' },
                ...vehicleOptions.models.map((opt) => ({
                  value: opt,
                  label: opt,
                })),
              ]}
            />
            <FilterDropdown
              value={year}
              onChange={setYear}
              ariaLabel="Filter Tahun Kendaraan"
              options={[
                { value: 'ALL', label: 'Semua Tahun' },
                ...vehicleOptions.years.map((opt) => ({
                  value: String(opt),
                  label: String(opt),
                })),
              ]}
            />
          </div>
        </section>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-52 animate-pulse rounded-2xl border border-gray-200 bg-gray-100"
            />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-base font-semibold text-gray-800">
            Belum ada produk aktif untuk kategori ini.
          </p>
          <p className="mt-1 text-sm text-gray-500">
            Produk baru yang diaktifkan di backoffice akan otomatis tampil di sini.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const isCompared = compareIds.includes(product.id);
            return (
              <article
                key={product.id}
                className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-pink-300"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {product.provider_logo_url ? (
                        <img
                          src={product.provider_logo_url}
                          alt={product.provider_name || product.product_name}
                          className="h-10 w-10 rounded-lg border border-gray-100 object-contain p-1"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-100 text-xs font-bold text-sky-800">
                          {getInitials(product.provider_name || product.product_name)}
                        </div>
                      )}
                      <div>
                        <p className="text-xs font-medium text-gray-500">
                          {product.provider_name || 'Mitra Asuransi'}
                        </p>
                        <h2 className="text-base font-bold text-gray-900">
                          {product.product_name}
                        </h2>
                      </div>
                    </div>

                    <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-gray-700">
                      <input
                        type="checkbox"
                        checked={isCompared}
                        onChange={() => toggleCompare(product.id)}
                        className="rounded border-gray-300 text-pink-700"
                      />
                      Bandingkan
                    </label>
                  </div>

                  <p className="line-clamp-3 text-sm text-gray-600">
                    {product.summary || 'Perlindungan menyeluruh sesuai ketentuan polis.'}
                  </p>
                </div>

                <div className="mt-5 space-y-3 border-t border-gray-100 pt-4">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-gray-500">
                      {product.period_label || 'Premi'}
                    </span>
                    <span className="text-base font-bold text-pink-700">
                      {formatPrice(product)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailProduct(product)}
                      className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-800 hover:bg-gray-50"
                    >
                      Lihat Manfaat Polis
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBuyProduct(product)}
                      className="flex-1 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-gray-950 hover:bg-amber-500"
                    >
                      Beli Sekarang
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-gray-500">
                  {detailProduct.provider_name || 'Mitra Asuransi'}
                </p>
                <h3 className="text-lg font-bold text-gray-900">
                  {detailProduct.product_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="rounded-lg px-2 py-1 text-sm text-gray-500 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>
            <p className="text-sm leading-relaxed text-gray-700">
              {detailProduct.summary || 'Detail manfaat polis tersedia pada dokumen penawaran.'}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailProduct;
                  setDetailProduct(null);
                  handleBuyProduct(target);
                }}
                className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-gray-950"
              >
                Beli Sekarang
              </button>
            </div>
          </div>
        </div>
      )}

      {showCompareModal && comparedProducts.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-4xl rounded-2xl bg-white p-6 space-y-4 overflow-x-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">
                Perbandingan Produk Asuransi
              </h3>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                className="rounded-lg px-2 py-1 text-sm text-gray-500 hover:bg-gray-100"
              >
                ✕
              </button>
            </div>

            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="py-2 pr-4 font-semibold text-gray-600">Fitur</th>
                  {comparedProducts.map((p) => (
                    <th key={p.id} className="py-2 px-3 font-bold text-gray-900">
                      {p.product_name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                <tr>
                  <td className="py-2.5 pr-4 font-medium text-gray-600">Mitra</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3">
                      {p.provider_name || '-'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-medium text-gray-600">Premi</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 font-semibold text-pink-700">
                      {formatPrice(p)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 pr-4 font-medium text-gray-600">Ringkasan</td>
                  {comparedProducts.map((p) => (
                    <td key={p.id} className="py-2.5 px-3 text-gray-700">
                      {p.summary || '-'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default function DynamicInsuranceCategoryPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-8">
          <div className="h-64 animate-pulse rounded-2xl bg-gray-100" />
        </div>
      }
    >
      <DynamicInsuranceCategoryContent />
    </Suspense>
  );
}