'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Tag, Clock, Shield, Columns2 } from 'lucide-react';
import {
  AUTH_EXPIRED_EVENT,
  BannerItem,
  fetchActivePolicies,
  fetchCategories,
  fetchParticipantProfile,
  fetchPartners,
  fetchPublicBanners,
  getParticipantToken,
  InsuranceCategory,
  InsurancePartner,
  PolicyItem,
} from '@/lib/api';

interface DisplayCategory {
  id: string;
  title: string;
  href: string;
  image: string;
}

interface DisplayPartner {
  id: string;
  companyName: string;
  logoUrl: string;
  logoText: string;
  logoColor: string;
}

const reasons = [
  {
    title: 'Transparan',
    desc: 'Bandingkan produk asuransi dari berbagai mitra terbaik kami',
    icon: Columns2,
  },
  {
    title: 'Harga Terjangkau',
    desc: 'Tersedia banyak pilihan asuransi sesuai dengan kebutuhan kamu',
    icon: Tag,
  },
  {
    title: 'Cepat dan Praktis',
    desc: 'Beli produk asuransi dengan cepat dan gak pake ribet',
    icon: Clock,
  },
  {
    title: 'Aman dan Terpercaya',
    desc: 'Semua mitra asuransi resmi dan diawasi oleh OJK',
    icon: Shield,
  },
];

interface DisplayBanner {
  id: string;
  title: string;
  desc: string;
  ctaLabel: string;
  href: string;
  image: string;
  bgColor: string;
}

const FALLBACK_BANNERS: DisplayBanner[] = [
  {
    id: 'fallback-kendaraan',
    title: 'Biar Mobil Aman, Kamu Pun Tenang',
    desc: 'Proteksi kendaraan kamu dari kejadian tak terduga setiap harinya',
    ctaLabel: 'Cek Disini',
    href: '/asuransi/kendaraan',
    image: '/images/mobil.png',
    bgColor: 'linear-gradient(90deg, #C81462 0%, #E11B6D 100%)',
  },
  {
    id: 'fallback-kecelakaan',
    title: 'Asuransi Kecelakaan Diri',
    desc: 'Dapatkan perlindungan finansial ketika terjadi risiko tidak terduga',
    ctaLabel: 'Cek Disini',
    href: '/asuransi/kecelakaan',
    image: '/images/Accident Insurance.png',
    bgColor: 'linear-gradient(90deg, #E69512 0%, #F5A623 100%)',
  },
  {
    id: 'fallback-promo',
    title: 'Asuransi mulai dari Rp 2.000',
    desc: 'Asuransi mudah dan ringan yang siap jaga kamu setiap hari....',
    ctaLabel: 'Cek Disini',
    href: '/asuransi/kecelakaan',
    image: '/images/insurance.png',
    bgColor: 'linear-gradient(90deg, #4E8BC4 0%, #65A3DC 100%)',
  },
  {
    id: 'fallback-perjalanan',
    title: 'Siap Jalan? Jangan Lupa Proteksinya!',
    desc: 'Dari berangkat sampai pulang - Pastikan kamu terlindungi selama perjalanan',
    ctaLabel: 'Cek Disini',
    href: '/asuransi/perjalanan',
    image: '/images/Luggage.png',
    bgColor: 'linear-gradient(90deg, #6E074C 0%, #8C0E62 100%)',
  },
];

function mapBannerToDisplay(item: BannerItem): DisplayBanner {
  return {
    id: item.id,
    title: item.title || '',
    desc: item.subtitle || '',
    ctaLabel: item.cta_label || 'Cek Disini',
    href: item.target_url || '/',
    image: resolveImageURL(item.image_url),
    bgColor: item.bg_color || 'linear-gradient(90deg, #C81462 0%, #E11B6D 100%)',
  };
}

function resolveCategoryHref(rawName: string): string {
  const slug = rawName
    .toLowerCase()
    .replace(/^asuransi\s+/i, '')
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug ? `/asuransi/${slug}` : '/';
}

function resolveImageURL(rawUrl: string | null | undefined): string {
  const clean = (rawUrl || '').trim();
  if (!clean) return '';
  if (
    clean.startsWith('/') ||
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:')
  ) {
    return clean;
  }
  return '';
}

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function mapCategoryToDisplay(item: InsuranceCategory): DisplayCategory {
  const rawName = (item.category_name || item.name || '').trim();
  const lower = rawName.toLowerCase();

  const formattedTitle = lower.startsWith('asuransi ')
    ? `Asuransi\n${rawName.slice('asuransi '.length).trim()}`
    : rawName;

  return {
    id: item.id,
    title: formattedTitle,
    href: resolveCategoryHref(rawName),
    image: resolveImageURL(item.icon_url),
  };
}

function mapPartnerToDisplay(item: InsurancePartner): DisplayPartner {
  const logoText = (item.logo_text || '').trim();
  const companyName = (item.company_name || '').trim() || logoText;
  return {
    id: item.id,
    companyName,
    logoUrl: resolveImageURL(item.logo_url),
    logoText,
    logoColor: (item.logo_color || '').trim(),
  };
}

export default function HomePage() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [categories, setCategories] = useState<DisplayCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [brokenCategoryIds, setBrokenCategoryIds] = useState<Record<string, boolean>>({});

  const [partners, setPartners] = useState<DisplayPartner[]>([]);
  const [partnersLoading, setPartnersLoading] = useState(true);
  const [brokenPartnerIds, setBrokenPartnerIds] = useState<Record<string, boolean>>({});

  const [activePolicies, setActivePolicies] = useState<PolicyItem[]>([]);
  const [participantName, setParticipantName] = useState<string>('');
  const [bannerList, setBannerList] = useState<DisplayBanner[]>(FALLBACK_BANNERS);
  const safeSlideIndex =
    bannerList.length > 0 ? activeSlide % bannerList.length : 0;
  const currentBanner = bannerList[safeSlideIndex] || FALLBACK_BANNERS[0];

  useEffect(() => {
    let active = true;

    fetchPublicBanners()
      .then((rows) => {
        if (!active || !Array.isArray(rows) || rows.length === 0) return;
        const mapped = rows
          .map(mapBannerToDisplay)
          .filter((b) => b.title.trim() !== '');
        if (mapped.length > 0) {
          setBannerList(mapped);
          setActiveSlide(0);
        }
      })
      .catch(() => {
        // tetap pakai fallback default Figma jika gagal memuat banner dinamis
      });

    fetchCategories()
      .then((rows) => {
        if (!active || !Array.isArray(rows)) return;
        const mapped = rows
          .map(mapCategoryToDisplay)
          .filter((cat) => cat.title.trim() !== '');
        setCategories(mapped);
      })
      .catch(() => {
        if (!active) return;
        setCategories([]);
      })
      .finally(() => {
        if (active) setCategoriesLoading(false);
      });

    fetchPartners()
      .then((rows) => {
        if (!active || !Array.isArray(rows)) return;
        const mapped = rows
          .map(mapPartnerToDisplay)
          .filter((p) => Boolean(p.logoUrl) || Boolean(p.logoText) || Boolean(p.companyName));
        setPartners(mapped);
      })
      .catch(() => {
        if (!active) return;
        setPartners([]);
      })
      .finally(() => {
        if (active) setPartnersLoading(false);
      });

    const handleAuthExpired = () => {
      if (!active) return;
      setParticipantName('');
      setActivePolicies([]);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);

    if (getParticipantToken()) {
      fetchParticipantProfile()
        .then((profile) => {
          if (!active || !profile) return;
          const fullName =
            profile.full_name ||
            (profile as { name?: string }).name ||
            '';
          setParticipantName(fullName.trim());
        })
        .catch(() => {
          if (!active) return;
          setParticipantName('');
        });

      fetchActivePolicies()
        .then((policies) => {
          if (!active || !Array.isArray(policies)) return;
          setActivePolicies(policies);
        })
        .catch(() => {
          if (!active) return;
          setActivePolicies([]);
        });
    } else {
      setParticipantName('');
      setActivePolicies([]);
    }

    return () => {
      active = false;
      window.removeEventListener(AUTH_EXPIRED_EVENT, handleAuthExpired);
    };
  }, []);

  const activePolicyCount = activePolicies.length;
  const policySummaryText =
    activePolicyCount > 0
      ? `${activePolicyCount}`
      : 'belum ada polis';

  return (
    <div className="w-full bg-[#F7F7F7]">
      {/* 1. HEADER UNGU-MAGENTA + KARTU POLIS AKTIF */}
      <section
        className="w-full pt-8 pb-24 md:pt-10 md:pb-28 px-4 md:px-6 text-white rounded-b-[28px] md:rounded-none"
        style={{
          background:
            'linear-gradient(180deg, #830958 0%, #A80E5D 65%, #C41463 100%)',
        }}
      >
        <div className="max-w-5xl mx-auto">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div className="max-w-[260px] md:max-w-md">
              <h1 className="text-[20px] md:text-2xl font-bold tracking-tight mb-1.5">
                {participantName ? `Halo, ${participantName}` : 'Proteksi Online'}
              </h1>
              <p className="text-[12.5px] md:text-sm text-white/95 leading-[1.45]">
                Lagi cari asuransi yang aman dan terjangkau?
                <br className="hidden sm:inline" /> cari dan bandingkan di sini!
              </p>
            </div>

            <div className="w-16 h-16 md:w-20 md:h-20 shrink-0 -mt-1">
              <img
                src="/images/logo.svg"
                alt="Logo Proteksi Online"
                className="w-full h-full object-contain drop-shadow-md"
              />
            </div>
          </div>

          <div className="bg-white/20 backdrop-blur-xs rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-white">Polis Aktif</p>
              <p
                className={`text-[12px] mt-1 truncate ${
                  activePolicyCount > 0
                    ? 'text-white font-semibold not-italic'
                    : 'italic text-white/85'
                }`}
              >
                {policySummaryText}
              </p>
            </div>

            <Link
              href="/profil/polis"
              className="bg-[#F5A623] hover:bg-[#e59819] text-white text-[12px] font-semibold px-4 py-2.5 rounded-lg shadow-xs transition shrink-0"
            >
              Lihat Polis Saya
            </Link>
          </div>
        </div>
      </section>

      {/* 2. KARTU PUTIH MENGAMBANG: CEK PRODUK ASURANSI DISINI! */}
      <div className="max-w-5xl mx-auto px-4 md:px-6 -mt-16 md:-mt-20">
        <div className="bg-white rounded-2xl p-5 md:p-6 shadow-[0_6px_20px_rgba(0,0,0,0.06)]">
          <h2 className="text-[13.5px] md:text-base font-bold text-gray-900 mb-4">
            Cek Produk Asuransi disini!
          </h2>

          {categoriesLoading ? (
            <div className="grid grid-cols-3 gap-3 md:gap-6">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="flex flex-col items-center py-2">
                  <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-gray-100 animate-pulse mb-2" />
                  <div className="h-3 w-20 rounded bg-gray-100 animate-pulse" />
                </div>
              ))}
            </div>
          ) : categories.length === 0 ? (
            <p className="text-[12.5px] text-gray-500 text-center py-4">
              Data kategori belum tersedia di database.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-3 md:gap-6">
              {categories.map((cat) => {
                const showImage = Boolean(cat.image) && !brokenCategoryIds[cat.id];
                const label = cat.title.replace('\n', ' ');
                return (
                  <Link
                    key={cat.id}
                    href={cat.href}
                    className="flex flex-col items-center text-center group"
                  >
                    <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl flex items-center justify-center mb-2 group-hover:scale-105 transition-transform overflow-hidden bg-pink-50">
                      {showImage ? (
                        <img
                          src={cat.image}
                          alt={label}
                          onError={() =>
                            setBrokenCategoryIds((prev) => ({
                              ...prev,
                              [cat.id]: true,
                            }))
                          }
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-sm font-bold text-[#A80E5D]">
                          {getInitials(label)}
                        </span>
                      )}
                    </div>
                    <span className="text-[11.5px] md:text-xs font-medium text-gray-800 whitespace-pre-line leading-snug">
                      {cat.title}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* 3. KENAPA HARUS BELI ASURANSI DI PROTEKSI ONLINE? */}
      <section className="max-w-5xl mx-auto px-4 md:px-6 pt-7 pb-6">
        <h2 className="text-[14.5px] md:text-lg font-normal text-gray-900 mb-3.5">
          Kenapa harus beli asuransi di{' '}
          <span className="font-bold">Proteksi Online</span>?
        </h2>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
          {reasons.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-[#FCEBF3] rounded-2xl p-4 flex flex-col justify-start"
              >
                <div className="text-[#D81B60] mb-2.5">
                  <Icon size={22} strokeWidth={2.2} />
                </div>
                <h3 className="text-[12.5px] md:text-sm font-bold text-gray-900 mb-1">
                  {item.title}
                </h3>
                <p className="text-[11px] md:text-xs text-gray-700 leading-[1.4]">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. SECTION LATAR KREM: BIAR TEPAT PILIH ASURANSI! */}
      <section className="w-full bg-[#F5EEDB] py-6 px-4 md:px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-[15px] md:text-lg font-bold text-gray-900 mb-1">
            Biar Tepat Pilih Asuransi!
          </h2>
          <p className="text-[12.5px] md:text-sm text-gray-800 leading-snug mb-4">
            Bandingkan produk asuransi dengan mudah dan temukan yang paling pas
            buat kamu
          </p>

          <Link
            href={currentBanner.href}
            style={{ background: currentBanner.bgColor }}
            className="block relative overflow-hidden rounded-[16px] px-5 py-5 md:p-7 text-white shadow-xs transition-all duration-300"
          >
            <div className="relative z-10">
              <h3 className="text-[14.5px] sm:text-[16px] md:text-xl font-bold tracking-tight mb-2">
                {currentBanner.title}
              </h3>

              <p className="text-[11.5px] md:text-sm text-white/95 leading-[1.45] max-w-[63%] md:max-w-md mb-5">
                {currentBanner.desc}
              </p>

              <span className="inline-block bg-white hover:bg-gray-100 text-gray-900 text-[12px] font-semibold px-4 py-2 rounded-[6px] shadow-xs transition">
                {currentBanner.ctaLabel || 'Cek Disini'}
              </span>
            </div>

            {currentBanner.image && (
              <div className="absolute bottom-0 right-0 w-[135px] h-[110px] md:w-48 md:h-36 pointer-events-none flex items-end justify-end">
                <img
                  src={currentBanner.image}
                  alt={currentBanner.title}
                  className="w-full h-full object-contain object-right-bottom"
                />
              </div>
            )}
          </Link>

          <div className="flex items-center justify-center gap-2 mt-4">
            {bannerList.map((b, idx) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Slide ${idx + 1}`}
                className={`w-2 h-2 rounded-full transition-colors cursor-pointer ${
                  safeSlideIndex === idx ? 'bg-[#D81B60]' : 'bg-gray-300'
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* 5. MITRA ASURANSI TERBAIK DAN TERPERCAYA */}
      <section className="w-full bg-white py-6 px-4 md:px-6">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-[14.5px] md:text-lg font-bold text-gray-900">
            Mitra Asuransi Terbaik dan Terpercaya
          </h2>
          <p className="text-[12px] md:text-sm text-gray-600 mt-0.5 mb-5">
            Produk asuransi terbaik dari mitra terbaik kami
          </p>

          {partnersLoading ? (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-y-6 gap-x-4 items-center justify-items-center">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="w-full h-14 rounded-lg bg-gray-100 animate-pulse"
                />
              ))}
            </div>
          ) : partners.length === 0 ? (
            <p className="text-[12.5px] text-gray-500 py-2">
              Logo mitra asuransi belum tersedia di database.
            </p>
          ) : (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-y-6 gap-x-4 items-center justify-items-center">
              {partners.map((partner) => {
                const showImage =
                  Boolean(partner.logoUrl) && !brokenPartnerIds[partner.id];
                const fallbackLabel = getInitials(partner.companyName || partner.logoText);
                return (
                  <div
                    key={partner.id}
                    className="relative group w-full h-14 flex items-center justify-center px-2 cursor-pointer"
                  >
                    {partner.companyName && (
                      <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute -top-9 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-lg bg-gray-900 px-2.5 py-1 text-[11px] font-medium text-white shadow-md">
                        {partner.companyName}
                        <span className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-gray-900" />
                      </div>
                    )}

                    {showImage ? (
                      <img
                        src={partner.logoUrl}
                        alt={partner.companyName || 'Logo Mitra'}
                        onError={() =>
                          setBrokenPartnerIds((prev) => ({
                            ...prev,
                            [partner.id]: true,
                          }))
                        }
                        className="max-h-11 max-w-[105px] object-contain"
                      />
                    ) : (
                      <span
                        className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-xs font-extrabold tracking-wide text-white select-none"
                        style={{ backgroundColor: partner.logoColor || '#0284C7' }}
                      >
                        {fallbackLabel}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}