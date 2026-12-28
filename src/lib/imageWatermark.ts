export interface WatermarkOptions {
  timestamp?: Date;
  locationText?: string | null;
  coordinatesText?: string | null;
  maxDimension?: number;
  quality?: number;
}

export interface WatermarkResult {
  file: File;
  dataUrl: string;
  applied: boolean;
}

export type GeoLabelStatus = 'ok' | 'denied' | 'unavailable' | 'timeout';

export interface GeoWatermarkInfo {
  latitude: number | null;
  longitude: number | null;
  addressText: string | null;
  coordinatesText: string | null;
  fallbackCoordsText: string | null;
  status: GeoLabelStatus;
}

const ID_MONTHS_SHORT = [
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

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatWatermarkTimestamp(date: Date): string {
  const dd = pad2(date.getDate());
  const mmm = ID_MONTHS_SHORT[date.getMonth()] || '';
  const yyyy = date.getFullYear();
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  return `${dd} ${mmm} ${yyyy} ${hh}:${min}:${ss}`;
}

export function formatCardinalCoordinates(lat: number, lng: number): string {
  const latDir = lat < 0 ? 'S' : 'N';
  const lngDir = lng < 0 ? 'W' : 'E';
  return `${Math.abs(lat).toFixed(6)}°${latDir} ${Math.abs(lng).toFixed(6)}°${lngDir}`;
}

async function reverseGeocodeNominatim(
  lat: number,
  lng: number,
  timeoutMs = 3500,
): Promise<string | null> {
  if (typeof fetch !== 'function') return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat.toFixed(6),
    )}&lon=${encodeURIComponent(lng.toFixed(6))}&accept-language=id`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    if (!data || typeof data !== 'object') return null;

    const addr =
      data.address && typeof data.address === 'object' ? data.address : {};
    const candidates = [
      addr.state,
      addr.city || addr.county || addr.town || addr.municipality,
      addr.city_district || addr.suburb || addr.district || addr.village,
    ];
    const parts: string[] = [];
    for (const raw of candidates) {
      if (typeof raw !== 'string') continue;
      const clean = raw.trim();
      if (clean && !parts.some((p) => p.toLowerCase() === clean.toLowerCase())) {
        parts.push(clean);
      }
    }
    if (parts.length > 0) {
      return parts.join(' ');
    }
    if (typeof data.display_name === 'string' && data.display_name.trim()) {
      return data.display_name.trim().slice(0, 96);
    }
    return null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function getOptionalGeoInfo(
  geoTimeoutMs = 5000,
  geocodeTimeoutMs = 3500,
): Promise<GeoWatermarkInfo> {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) {
    return {
      latitude: null,
      longitude: null,
      addressText: null,
      coordinatesText: null,
      fallbackCoordsText: null,
      status: 'unavailable',
    };
  }

  const posResult = await new Promise<{
    lat: number | null;
    lng: number | null;
    status: GeoLabelStatus;
  }>((resolve) => {
    let settled = false;
    const finish = (
      lat: number | null,
      lng: number | null,
      status: GeoLabelStatus,
    ) => {
      if (settled) return;
      settled = true;
      resolve({ lat, lng, status });
    };

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => finish(pos.coords.latitude, pos.coords.longitude, 'ok'),
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            finish(null, null, 'denied');
          } else if (err.code === err.TIMEOUT) {
            finish(null, null, 'timeout');
          } else {
            finish(null, null, 'unavailable');
          }
        },
        {
          enableHighAccuracy: true,
          timeout: geoTimeoutMs,
          maximumAge: 60_000,
        },
      );
    } catch {
      finish(null, null, 'unavailable');
    }
  });

  if (posResult.lat === null || posResult.lng === null) {
    return {
      latitude: null,
      longitude: null,
      addressText: null,
      coordinatesText: null,
      fallbackCoordsText: null,
      status: posResult.status,
    };
  }

  const addressText = await reverseGeocodeNominatim(
    posResult.lat,
    posResult.lng,
    geocodeTimeoutMs,
  );
  const coordinatesText = formatCardinalCoordinates(
    posResult.lat,
    posResult.lng,
  );
  const fallbackCoordsText = `${posResult.lat.toFixed(6)}, ${posResult.lng.toFixed(6)}`;

  return {
    latitude: posResult.lat,
    longitude: posResult.lng,
    addressText,
    coordinatesText,
    fallbackCoordsText,
    status: 'ok',
  };
}

export function isWatermarkEligibleFile(file: File): boolean {
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  if (name.endsWith('.pdf') || type === 'application/pdf') return false;
  if (name.endsWith('.svg') || type === 'image/svg+xml') return false;
  if (type) return type.startsWith('image/');
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(name);
}

interface DecodedImageSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageWithOrientation(
  file: File,
): Promise<DecodedImageSource> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: 'from-image',
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback ke HTMLImageElement bila opsi imageOrientation tidak didukung browser
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca gambar'));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca data URL file'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}

function replaceExtension(fileName: string, newExt: string): string {
  const clean = (fileName || 'foto-klaim').trim();
  const withoutExt = clean.replace(/\.[^/.]+$/, '');
  return `${withoutExt || 'foto-klaim'}.${newExt}`;
}

function wrapTextToLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const remainder = [current, ...words.slice(i + 1)].join(' ');
        if (ctx.measureText(remainder).width <= maxWidth) {
          lines.push(remainder);
        } else {
          let truncated = remainder;
          while (
            truncated.length > 1 &&
            ctx.measureText(`${truncated}...`).width > maxWidth
          ) {
            truncated = truncated.slice(0, -1).trimEnd();
          }
          lines.push(`${truncated}...`);
        }
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

export async function applyTimestampWatermark(
  file: File,
  options: WatermarkOptions = {},
): Promise<WatermarkResult> {
  if (!isWatermarkEligibleFile(file)) {
    const dataUrl = await readFileAsDataUrl(file);
    return { file, dataUrl, applied: false };
  }

  const timestamp = options.timestamp || new Date();
  const maxDim = options.maxDimension ?? 2400;
  const quality = options.quality ?? 0.9;
  const outputMime =
    (file.type || '').toLowerCase() === 'image/png' ? 'image/png' : 'image/jpeg';
  const outputExt = outputMime === 'image/png' ? 'png' : 'jpg';

  const decoded = await decodeImageWithOrientation(file);
  try {
    const srcW = Math.max(1, decoded.width);
    const srcH = Math.max(1, decoded.height);
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const dataUrl = await readFileAsDataUrl(file);
      return { file, dataUrl, applied: false };
    }

    if (outputMime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
    }

    ctx.drawImage(decoded.source, 0, 0, targetW, targetH);

    // Bar horizontal semi-transparan penuh di bagian bawah sesuai referensi Figma
    const fontSize = Math.max(11, Math.min(36, Math.round(targetW * 0.028)));
    const padX = Math.round(fontSize * 0.85);
    const padY = Math.round(fontSize * 0.55);
    const lineGap = Math.round(fontSize * 0.26);
    const textMaxWidth = Math.max(80, targetW - padX * 2);

    ctx.font = `500 ${fontSize}px "Segoe UI", Arial, sans-serif`;

    const renderedLines: string[] = [formatWatermarkTimestamp(timestamp)];
    if (options.locationText && options.locationText.trim()) {
      renderedLines.push(
        ...wrapTextToLines(ctx, options.locationText.trim(), textMaxWidth, 2),
      );
    }
    if (options.coordinatesText && options.coordinatesText.trim()) {
      renderedLines.push(options.coordinatesText.trim());
    }

    const totalTextHeight =
      renderedLines.length * fontSize +
      Math.max(0, renderedLines.length - 1) * lineGap;
    const barHeight = Math.ceil(totalTextHeight + padY * 2);
    const barY = Math.max(0, targetH - barHeight);

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(0, barY, targetW, barHeight);

    ctx.font = `500 ${fontSize}px "Segoe UI", Arial, sans-serif`;
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'top';
    let cursorY = barY + padY;
    for (const line of renderedLines) {
      ctx.fillText(line, padX, cursorY, textMaxWidth);
      cursorY += fontSize + lineGap;
    }
    ctx.restore();

    const dataUrl =
      outputMime === 'image/png'
        ? canvas.toDataURL('image/png')
        : canvas.toDataURL('image/jpeg', quality);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(
        (b) => resolve(b),
        outputMime,
        outputMime === 'image/png' ? undefined : quality,
      ),
    );
    if (!blob) {
      const fallbackDataUrl = await readFileAsDataUrl(file);
      return { file, dataUrl: fallbackDataUrl, applied: false };
    }

    const stampedFile = new File(
      [blob],
      replaceExtension(file.name, outputExt),
      {
        type: outputMime,
        lastModified: timestamp.getTime(),
      },
    );

    return { file: stampedFile, dataUrl, applied: true };
  } finally {
    decoded.cleanup();
  }
}
