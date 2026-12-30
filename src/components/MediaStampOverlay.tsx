'use client';

import React, { useEffect, useState } from 'react';

export interface MediaStampMetadata {
  captured_at?: string;
  uploaded_at?: string;
  latitude?: number | null;
  longitude?: number | null;
  location_text?: string;
  source?: 'camera' | 'gallery' | 'fallback' | string;
}

const ID_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const GEOCODE_CACHE_PREFIX = 'sp_revgeo_v1:';
const memoryGeocodeCache = new Map<string, string>();

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatIsoToWib(raw?: string): string {
  const val = (raw || '').trim();
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return val;
  const wibMs = d.getTime() + 7 * 60 * 60 * 1000;
  const w = new Date(wibMs);
  return `${pad2(w.getUTCDate())} ${ID_MONTHS[w.getUTCMonth()] || ''} ${w.getUTCFullYear()} ${pad2(w.getUTCHours())}:${pad2(w.getUTCMinutes())}:${pad2(w.getUTCSeconds())} WIB`;
}

function formatCoords(lat?: number | null, lng?: number | null): string {
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return '';
  }
  const latDir = lat < 0 ? 'S' : 'N';
  const lngDir = lng < 0 ? 'W' : 'E';
  return `${Math.abs(lat).toFixed(6)}°${latDir} ${Math.abs(lng).toFixed(6)}°${lngDir}`;
}

function formatSourceLabel(source?: string): string {
  const s = (source || '').trim().toLowerCase();
  if (s === 'camera') return 'Kamera';
  if (s === 'gallery') return 'Galeri';
  if (s === 'fallback') return 'Fallback';
  return '';
}

function readCachedAddress(cacheKey: string): string {
  const mem = memoryGeocodeCache.get(cacheKey);
  if (mem) return mem;
  if (typeof window === 'undefined') return '';
  try {
    const stored = window.sessionStorage.getItem(GEOCODE_CACHE_PREFIX + cacheKey);
    if (stored) {
      memoryGeocodeCache.set(cacheKey, stored);
      return stored;
    }
  } catch {
    // ignore storage errors
  }
  return '';
}

function writeCachedAddress(cacheKey: string, addr: string) {
  memoryGeocodeCache.set(cacheKey, addr);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(GEOCODE_CACHE_PREFIX + cacheKey, addr);
  } catch {
    // ignore storage errors
  }
}

export default function MediaStampOverlay({
  metadata,
  fallbackDate,
  duration,
  compact = false,
  position = 'bottom',
}: {
  metadata?: MediaStampMetadata | null;
  fallbackDate?: string;
  duration?: string;
  compact?: boolean;
  position?: 'bottom' | 'top';
}) {
  const [visible, setVisible] = useState(true);
  const [resolvedAddress, setResolvedAddress] = useState('');

  const lat = metadata?.latitude;
  const lng = metadata?.longitude;
  const hasRealCoords =
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng);
  const explicitLocation = (metadata?.location_text || '').trim();

  useEffect(() => {
    setResolvedAddress('');
    if (!hasRealCoords || explicitLocation) return;
    const cacheKey = `${lat!.toFixed(4)},${lng!.toFixed(4)}`;
    const cached = readCachedAddress(cacheKey);
    if (cached) {
      setResolvedAddress(cached);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 3000);

    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        lat!.toFixed(6)
      )}&lon=${encodeURIComponent(lng!.toFixed(6))}&accept-language=id`,
      { signal: controller.signal, headers: { Accept: 'application/json' } }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || typeof data !== 'object') return;
        const addr =
          data.address && typeof data.address === 'object' ? data.address : {};
        const parts: string[] = [];
        for (const raw of [
          addr.state,
          addr.city || addr.county || addr.town || addr.municipality,
          addr.city_district || addr.suburb || addr.district || addr.village,
        ]) {
          if (typeof raw !== 'string') continue;
          const clean = raw.trim();
          if (
            clean &&
            !parts.some((p) => p.toLowerCase() === clean.toLowerCase())
          ) {
            parts.push(clean);
          }
        }
        const label =
          parts.length > 0
            ? parts.join(' ')
            : typeof data.display_name === 'string'
            ? data.display_name.trim().slice(0, 96)
            : '';
        if (label) {
          writeCachedAddress(cacheKey, label);
          setResolvedAddress(label);
        }
      })
      .catch(() => {
        // Fallback silently to real coordinates only
      })
      .finally(() => {
        window.clearTimeout(timer);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hasRealCoords, explicitLocation, lat, lng]);

  const capturedFormatted = formatIsoToWib(metadata?.captured_at);
  const uploadedFormatted = formatIsoToWib(metadata?.uploaded_at);
  const cleanFallback =
    fallbackDate && fallbackDate.trim() && fallbackDate.trim() !== '-'
      ? fallbackDate.trim()
      : '';

  const timestampLine = capturedFormatted
    ? capturedFormatted
    : uploadedFormatted
    ? `Diunggah: ${uploadedFormatted}`
    : cleanFallback
    ? `Tanggal DB: ${cleanFallback}`
    : 'Waktu unggah tidak tercatat';

  const coordsLine = formatCoords(lat, lng);
  const locationLine = explicitLocation || resolvedAddress;
  const sourceLabel = formatSourceLabel(metadata?.source);
  const tags = [sourceLabel, duration ? `Durasi ${duration}` : '']
    .filter(Boolean)
    .join(' • ');

  const posClass =
    position === 'top' ? 'top-3 left-3 right-3' : 'bottom-3 left-3 right-3';

  if (!visible) {
    return (
      <div
        className={`absolute ${
          position === 'top' ? 'top-3 right-3' : 'bottom-3 right-3'
        } z-10 pointer-events-none flex justify-end`}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setVisible(true);
          }}
          className="pointer-events-auto rounded-md bg-black/65 hover:bg-black/80 px-2.5 py-1 text-[10px] font-medium text-white/95 backdrop-blur-[2px] shadow-sm transition cursor-pointer"
        >
          Tampilkan Stamp
        </button>
      </div>
    );
  }

  return (
    <div
      className={`absolute ${posClass} z-10 pointer-events-none flex items-end justify-between gap-3`}
    >
      <div
        className={`rounded-lg bg-black/65 backdrop-blur-[2px] text-white/95 shadow-sm ${
          compact
            ? 'px-2 py-1 text-[9.5px] leading-tight max-w-[74%]'
            : 'px-2.5 py-1.5 text-[10.5px] leading-snug max-w-[74%]'
        }`}
      >
        <div className="font-semibold tracking-tight tabular-nums">
          {timestampLine}
        </div>
        {locationLine && (
          <div className="text-white/90 truncate">{locationLine}</div>
        )}
        {coordsLine && (
          <div className="text-white/85 tabular-nums">{coordsLine}</div>
        )}
        {tags && <div className="text-white/75 text-[9.5px] mt-0.5">{tags}</div>}
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setVisible(false);
        }}
        title="Sembunyikan overlay metadata"
        className="pointer-events-auto shrink-0 rounded-md bg-black/65 hover:bg-black/80 px-2.5 py-1 text-[10px] font-medium text-white/95 backdrop-blur-[2px] shadow-sm transition cursor-pointer"
      >
        Sembunyikan
      </button>
    </div>
  );
}
