'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  Video,
  Camera,
  Play,
  Pause,
  Square,
  Info,
  X,
  Check,
  Bookmark,
  ImagePlus,
} from 'lucide-react';
import { VEHICLE_PRODUCTS } from '@/lib/mockVehicleProducts';
import {
  BYPASS_VEHICLE_INSPECTION,
  dataUrlToFile,
  uploadParticipantVehicleDocument,
} from '@/lib/api';
import { getOptionalGeoInfo } from '@/lib/imageWatermark';
import MediaStampOverlay, {
  type MediaStampMetadata,
} from '@/components/MediaStampOverlay';

const PURCHASE_DRAFT_STORAGE_KEY = 'sp_vehicle_purchase_draft';

function generateInspectionDraftCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `APP-${y}${m}${d}-${rand}`;
}

function generateMockInspectionSvg(label: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="380" viewBox="0 0 640 380">
    <rect width="640" height="380" rx="18" fill="#FEF3C7"/>
    <rect x="28" y="28" width="584" height="324" rx="12" fill="#FFFFFF" fill-opacity="0.82" stroke="#F5A623" stroke-width="2" stroke-dasharray="8 6"/>
    <text x="320" y="168" font-family="Arial, sans-serif" font-size="21" font-weight="bold" fill="#B45309" text-anchor="middle">${label}</text>
    <text x="320" y="202" font-family="Arial, sans-serif" font-size="14" fill="#6B7280" text-anchor="middle">Media Inspeksi Terlampir (Fallback Kamera)</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

interface InspectionArea {
  id: string;
  stepNumber: number;
  title: string;
  summaryTitle: string;
  description: string;
  guideText: string;
  question: string;
  yesLabel: string;
  noLabel: string;
}

const INSPECTION_AREAS: InspectionArea[] = [
  {
    id: 'depan',
    stepNumber: 1,
    title: 'Tampak Depan',
    summaryTitle: 'Tampak Depan',
    description: 'kap mesin, gril, bumper depan, lampu depan, sepatbor',
    guideText:
      'Arahkan kamera ke bagian kap mesin, gril, bumper depan, lampu depan, sepatbor',
    question: 'Apakah ada kerusakan dibagian depan kendaraan?',
    yesLabel: 'Ya, ada',
    noLabel: 'Tidak ada',
  },
  {
    id: 'kanan',
    stepNumber: 2,
    title: 'Sisi Kanan',
    summaryTitle: 'Sisi Kanan',
    description: 'kaca spion, pintu mobil, jendela, fender roda, pilar bodi.',
    guideText:
      'Arahkan kamera ke bagian kaca spion, pintu mobil, jendela, fender roda, pilar bodi',
    question: 'Apakah terdapat kerusakan pada bagian ini?',
    yesLabel: 'Ada kerusakan',
    noLabel: 'Tidak ada kerusakan',
  },
  {
    id: 'belakang',
    stepNumber: 3,
    title: 'Tampak Belakang',
    summaryTitle: 'Tampak belakang',
    description:
      'pintu bagasi, lampu rem, lampu mundur, bumper belakang, kaca belakang',
    guideText:
      'Arahkan kamera ke bagian pintu bagasi, lampu rem, lampu mundur, bumper belakang, kaca belakang',
    question: 'Apakah terdapat kerusakan pada bagian ini?',
    yesLabel: 'Ada kerusakan',
    noLabel: 'Tidak ada kerusakan',
  },
  {
    id: 'kiri',
    stepNumber: 4,
    title: 'Sisi Kiri',
    summaryTitle: 'Sisi Kiri',
    description: 'kaca spion, pintu mobil, jendela, fender roda, pilar bodi.',
    guideText:
      'Arahkan kamera ke bagian kaca spion, pintu mobil, jendela, fender roda, pilar bodi',
    question: 'Apakah terdapat kerusakan pada bagian ini?',
    yesLabel: 'Ada kerusakan',
    noLabel: 'Tidak ada kerusakan',
  },
  {
    id: 'interior',
    stepNumber: 5,
    title: 'Interior',
    summaryTitle: 'Interior',
    description: 'dashboard, jok, setir, sabuk pengaman, panel pintu',
    guideText:
      'Arahkan kamera ke bagian dashboard, jok, setir, sabuk pengaman, panel pintu',
    question: 'Apakah terdapat kerusakan pada bagian ini?',
    yesLabel: 'Ada kerusakan',
    noLabel: 'Tidak ada kerusakan',
  },
];

interface DamagePanelItem {
  name: string;
  damageType: string;
  videoRecorded: boolean;
  photoCaptured: boolean;
  videoObjectKey?: string;
  videoUrl?: string;
  videoPreview?: string;
  videoMeta?: MediaStampMetadata;
  photoObjectKey?: string;
  photoUrl?: string;
  photoPreview?: string;
  photoMeta?: MediaStampMetadata;
}

interface AreaInspectionResult {
  completed: boolean;
  durationSec: number;
  videoObjectKey?: string;
  videoUrl?: string;
  videoPreview?: string;
  videoMime?: string;
  videoMeta?: MediaStampMetadata;
  hasDamage: 'yes' | 'no' | null;
  panelCount: string;
  panels: DamagePanelItem[];
}

function isVideoUrlOrMime(url?: string, mime?: string): boolean {
  if (mime && mime.toLowerCase().startsWith('video/')) return true;
  const val = (url || '').toLowerCase();
  if (!val) return false;
  if (val.startsWith('data:video/')) return true;
  if (val.startsWith('blob:')) return true;
  return (
    val.includes('.mp4') ||
    val.includes('.m4v') ||
    val.includes('.webm') ||
    val.includes('.mov')
  );
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function InspeksiKendaraanContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isClaimMode = searchParams.get('mode') === 'klaim';
  const shouldBypassInspection = BYPASS_VEHICLE_INSPECTION && !isClaimMode;

  const product =
    VEHICLE_PRODUCTS.find((p) => p.id === params.id) || VEHICLE_PRODUCTS[0];

  useEffect(() => {
    if (!shouldBypassInspection) return;
    const targetProductId = String(params?.id || product.id);
    try {
      const raw = sessionStorage.getItem(PURCHASE_DRAFT_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      sessionStorage.setItem(
        PURCHASE_DRAFT_STORAGE_KEY,
        JSON.stringify({
          ...(parsed && typeof parsed === 'object' ? parsed : {}),
          productId: parsed?.productId || targetProductId,
          inspectionBypassed: true,
          inspectionAreas: [],
        })
      );
    } catch {
      // ignore storage errors
    }
    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.set('inspectionBypassed', '1');
    router.replace(
      `/asuransi/kendaraan/${encodeURIComponent(
        targetProductId
      )}/beli/konfirmasi?${nextParams.toString()}`
    );
  }, [shouldBypassInspection, params?.id, product.id, searchParams, router]);

  const [view, setView] = useState<'list' | 'camera' | 'review' | 'summary'>(
    'list'
  );
  const [activeIndex, setActiveIndex] = useState<number>(0);

  const [results, setResults] = useState<Record<string, AreaInspectionResult>>(
    {}
  );

  const [cameraMode, setCameraMode] = useState<
    | { type: 'area' }
    | { type: 'damage_video'; panelIdx: number }
    | { type: 'damage_photo'; panelIdx: number }
  >({ type: 'area' });

  const [recordState, setRecordState] = useState<
    'idle' | 'recording' | 'paused' | 'preview'
  >('idle');
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [claimSubmitModal, setClaimSubmitModal] = useState<
    'none' | 'confirm' | 'success'
  >('none');
  const [capturedMediaFile, setCapturedMediaFile] = useState<File | null>(null);
  const [capturedMediaPreview, setCapturedMediaPreview] = useState<string | null>(null);
  const [capturedMediaMeta, setCapturedMediaMeta] =
    useState<MediaStampMetadata | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [cameraLive, setCameraLive] = useState(false);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const cachedGeoRef = useRef<{
    fetchedAt: number;
    latitude: number | null;
    longitude: number | null;
    location_text?: string;
  } | null>(null);
  const pendingGeoRef = useRef<Promise<{
    latitude: number | null;
    longitude: number | null;
    location_text?: string;
  }> | null>(null);

  const resolveGeoCached = () => {
    const now = Date.now();
    if (cachedGeoRef.current && now - cachedGeoRef.current.fetchedAt < 120_000) {
      return Promise.resolve({
        latitude: cachedGeoRef.current.latitude,
        longitude: cachedGeoRef.current.longitude,
        location_text: cachedGeoRef.current.location_text,
      });
    }
    if (pendingGeoRef.current) return pendingGeoRef.current;

    const p = getOptionalGeoInfo(3500, 2500)
      .then((geo) => {
        const res = {
          latitude: geo.latitude,
          longitude: geo.longitude,
          location_text: geo.addressText || undefined,
        };
        if (geo.latitude !== null && geo.longitude !== null) {
          cachedGeoRef.current = { fetchedAt: Date.now(), ...res };
        }
        return res;
      })
      .catch(() => ({
        latitude: null,
        longitude: null,
        location_text: undefined,
      }))
      .finally(() => {
        pendingGeoRef.current = null;
      });

    pendingGeoRef.current = p;
    return p;
  };

  const stopLiveCamera = () => {
    try {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore stop errors
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setCameraLive(false);
  };

  useEffect(() => {
    return () => {
      stopLiveCamera();
    };
  }, []);

  const resolveDraftCode = (): string => {
    const qCode = (searchParams.get('draftCode') || '').trim();
    if (qCode) return qCode;
    try {
      const raw = sessionStorage.getItem(PURCHASE_DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.draftCode === 'string' && parsed.draftCode.trim()) {
          return parsed.draftCode.trim();
        }
      }
      const generated = generateInspectionDraftCode();
      const prevObj = raw ? JSON.parse(raw) : {};
      sessionStorage.setItem(
        PURCHASE_DRAFT_STORAGE_KEY,
        JSON.stringify({ ...(prevObj || {}), draftCode: generated })
      );
      return generated;
    } catch {
      return generateInspectionDraftCode();
    }
  };

  useEffect(() => {
    if (view !== 'camera' || recordState !== 'recording') return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [view, recordState]);

  const currentArea = INSPECTION_AREAS[activeIndex];
  const currentResult: AreaInspectionResult = results[currentArea.id] || {
    completed: false,
    durationSec: 12,
    hasDamage: null,
    panelCount: '',
    panels: [],
  };

  const updateCurrentResult = (patch: Partial<AreaInspectionResult>) => {
    setResults((prev) => ({
      ...prev,
      [currentArea.id]: {
        ...currentResult,
        ...patch,
      },
    }));
  };

  const captureMediaMetaAsync = async (
    source: 'camera' | 'gallery' | 'fallback'
  ) => {
    const baseMeta: MediaStampMetadata = {
      captured_at: new Date().toISOString(),
      source,
    };
    setCapturedMediaMeta(baseMeta);
    const geo = await resolveGeoCached();
    if (geo.latitude !== null && geo.longitude !== null) {
      setCapturedMediaMeta((curr) =>
        curr && curr.captured_at === baseMeta.captured_at
          ? {
              ...baseMeta,
              latitude: geo.latitude,
              longitude: geo.longitude,
              location_text: geo.location_text,
            }
          : curr
      );
    }
  };

  const resetCameraMedia = () => {
    stopLiveCamera();
    if (capturedMediaPreview && capturedMediaPreview.startsWith('blob:')) {
      URL.revokeObjectURL(capturedMediaPreview);
    }
    setCapturedMediaFile(null);
    setCapturedMediaPreview(null);
    setCapturedMediaMeta(null);
    setCameraError('');
    recordedChunksRef.current = [];
  };

  const startLiveRecording = async () => {
    setCameraError('');
    recordedChunksRef.current = [];

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setRecordState('recording');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraLive(true);
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        await liveVideoRef.current.play().catch(() => {});
      }

      const preferredTypes = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4',
      ];
      const mimeType =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };
      recorder.start(250);
      mediaRecorderRef.current = recorder;
      void captureMediaMetaAsync('camera');
      setRecordState('recording');
    } catch {
      // Graceful fallback bila izin kamera ditolak / perangkat tanpa kamera
      setCameraError(
        'Kamera tidak tersedia atau izin ditolak. Anda tetap bisa memilih file video dari perangkat.'
      );
      setRecordState('recording');
    }
  };

  const togglePauseRecording = () => {
    const rec = mediaRecorderRef.current;
    if (recordState === 'recording') {
      try {
        if (rec && rec.state === 'recording') rec.pause();
      } catch {
        // ignore
      }
      setRecordState('paused');
    } else {
      try {
        if (rec && rec.state === 'paused') rec.resume();
      } catch {
        // ignore
      }
      setRecordState('recording');
    }
  };

  const stopAndPreviewRecording = () => {
    const rec = mediaRecorderRef.current;
    if (!rec || rec.state === 'inactive') {
      stopLiveCamera();
      setRecordState('preview');
      return;
    }

    const mime = rec.mimeType || 'video/webm';
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    rec.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: mime });
      stopLiveCamera();
      if (blob.size > 0) {
        if (capturedMediaPreview && capturedMediaPreview.startsWith('blob:')) {
          URL.revokeObjectURL(capturedMediaPreview);
        }
        const fileName = `${currentArea.id}-${Date.now()}.${ext}`;
        const file = new File([blob], fileName, { type: mime });
        setCapturedMediaFile(file);
        setCapturedMediaPreview(URL.createObjectURL(blob));
      }
      setRecordState('preview');
    };
    try {
      rec.stop();
    } catch {
      stopLiveCamera();
      setRecordState('preview');
    }
  };

  const openAreaCamera = (index: number) => {
    resetCameraMedia();
    setActiveIndex(index);
    setCameraMode({ type: 'area' });
    setRecordState('idle');
    setElapsedSec(0);
    setView('camera');
  };

  const openAreaReview = (index: number) => {
    resetCameraMedia();
    setActiveIndex(index);
    setView('review');
  };

  const handleMediaFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraError('');
    if (capturedMediaPreview && capturedMediaPreview.startsWith('blob:')) {
      URL.revokeObjectURL(capturedMediaPreview);
    }
    setCapturedMediaFile(file);
    void captureMediaMetaAsync('gallery');
    if (file.type.startsWith('video/')) {
      setCapturedMediaPreview(URL.createObjectURL(file));
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setCapturedMediaPreview(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
    setRecordState('preview');
    e.target.value = '';
  };

  const handleSaveCamera = async () => {
    if (uploadingMedia) return;
    setCameraError('');
    stopLiveCamera();

    if (cameraMode.type === 'area') {
      const nextDuration = elapsedSec > 0 ? elapsedSec : 12;
      const labelBase = `${currentArea.id}-area-video`;

      try {
        setUploadingMedia(true);
        let fileToUpload: File;
        let localPreview = capturedMediaPreview || '';
        let uploadedMime = capturedMediaFile?.type || '';

        if (capturedMediaFile) {
          fileToUpload = capturedMediaFile;
        } else {
          const fallbackLabel = `${currentArea.title} (Video Inspeksi)`;
          const fallbackDataUrl = generateMockInspectionSvg(fallbackLabel);
          localPreview = fallbackDataUrl;
          uploadedMime = 'image/svg+xml';
          fileToUpload = dataUrlToFile(fallbackDataUrl, `${labelBase}.svg`);
        }

        const activeDraftCode = resolveDraftCode();
        const uploaded = await uploadParticipantVehicleDocument({
          file: fileToUpload,
          fileName: fileToUpload.name || `${labelBase}.mp4`,
          draftCode: activeDraftCode,
          target: 'inspections',
          label: labelBase,
        });
        const previewUrl = `/api/backoffice/v1/storage/preview?key=${encodeURIComponent(
          uploaded.object_key
        )}`;

        const uploadedAt = new Date().toISOString();
        const latestGeo =
          capturedMediaMeta?.latitude != null &&
          capturedMediaMeta?.longitude != null
            ? {
                latitude: capturedMediaMeta.latitude,
                longitude: capturedMediaMeta.longitude,
                location_text: capturedMediaMeta.location_text,
              }
            : pendingGeoRef.current
            ? await pendingGeoRef.current
            : cachedGeoRef.current;
        const finalAreaMeta: MediaStampMetadata = {
          ...(capturedMediaMeta || {
            captured_at: uploadedAt,
            source: capturedMediaFile ? 'camera' : 'fallback',
          }),
          ...(latestGeo &&
          latestGeo.latitude !== null &&
          latestGeo.longitude !== null
            ? {
                latitude: latestGeo.latitude,
                longitude: latestGeo.longitude,
                location_text: latestGeo.location_text,
              }
            : {}),
          uploaded_at: uploadedAt,
        };
        updateCurrentResult({
          durationSec: nextDuration,
          videoObjectKey: uploaded.object_key,
          videoUrl: previewUrl,
          videoPreview: localPreview || previewUrl,
          videoMime: uploadedMime,
          videoMeta: finalAreaMeta,
        });
        resetCameraMedia();
        setView('review');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal mengunggah video inspeksi sisi kendaraan. Silakan coba lagi.';
        setCameraError(msg);
      } finally {
        setUploadingMedia(false);
      }
      return;
    }

    const panelIdx = cameraMode.panelIdx;
    const isVideo = cameraMode.type === 'damage_video';
    const labelBase = `${currentArea.id}-panel-${panelIdx + 1}-${isVideo ? 'video' : 'photo'}`;

    try {
      setUploadingMedia(true);
      let fileToUpload: File;
      let localPreview = capturedMediaPreview || '';

      if (capturedMediaFile) {
        fileToUpload = capturedMediaFile;
      } else {
        const fallbackLabel = `${currentArea.title} Panel ${panelIdx + 1} (${isVideo ? 'Video' : 'Foto'})`;
        const fallbackDataUrl = generateMockInspectionSvg(fallbackLabel);
        localPreview = fallbackDataUrl;
        fileToUpload = dataUrlToFile(fallbackDataUrl, `${labelBase}.svg`);
      }

      const activeDraftCode = resolveDraftCode();
      const uploaded = await uploadParticipantVehicleDocument({
        file: fileToUpload,
        fileName: fileToUpload.name || `${labelBase}.${isVideo ? 'mp4' : 'jpg'}`,
        draftCode: activeDraftCode,
        target: 'inspections',
        label: labelBase,
      });
      const previewUrl = `/api/backoffice/v1/storage/preview?key=${encodeURIComponent(
        uploaded.object_key
      )}`;

      const uploadedAt = new Date().toISOString();
      const latestGeo =
        capturedMediaMeta?.latitude != null &&
        capturedMediaMeta?.longitude != null
          ? {
              latitude: capturedMediaMeta.latitude,
              longitude: capturedMediaMeta.longitude,
              location_text: capturedMediaMeta.location_text,
            }
          : pendingGeoRef.current
          ? await pendingGeoRef.current
          : cachedGeoRef.current;
      const finalPanelMeta: MediaStampMetadata = {
        ...(capturedMediaMeta || {
          captured_at: uploadedAt,
          source: capturedMediaFile ? 'camera' : 'fallback',
        }),
        ...(latestGeo &&
        latestGeo.latitude !== null &&
        latestGeo.longitude !== null
          ? {
              latitude: latestGeo.latitude,
              longitude: latestGeo.longitude,
              location_text: latestGeo.location_text,
            }
          : {}),
        uploaded_at: uploadedAt,
      };
      const nextPanels = [...currentResult.panels];
      if (nextPanels[panelIdx]) {
        if (isVideo) {
          nextPanels[panelIdx] = {
            ...nextPanels[panelIdx],
            videoRecorded: true,
            videoObjectKey: uploaded.object_key,
            videoUrl: previewUrl,
            videoPreview: localPreview || previewUrl,
            videoMeta: finalPanelMeta,
          };
        } else {
          nextPanels[panelIdx] = {
            ...nextPanels[panelIdx],
            photoCaptured: true,
            photoObjectKey: uploaded.object_key,
            photoUrl: previewUrl,
            photoPreview: localPreview || previewUrl,
            photoMeta: finalPanelMeta,
          };
        }
      }
      updateCurrentResult({ panels: nextPanels });
      resetCameraMedia();
      setView('review');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal mengunggah media inspeksi. Silakan coba lagi.';
      setCameraError(msg);
    } finally {
      setUploadingMedia(false);
    }
  };

  const handlePanelCountChange = (rawVal: string) => {
    const clean = rawVal.replace(/\D/g, '');
    const count = Math.min(Number(clean || 0), 10);
    const nextPanels: DamagePanelItem[] = Array.from(
      { length: count },
      (_, idx) =>
        currentResult.panels[idx] || {
          name: '',
          damageType: '',
          videoRecorded: false,
          photoCaptured: false,
        }
    );
    updateCurrentResult({
      panelCount: clean,
      panels: nextPanels,
    });
  };

  const updatePanelField = (
    idx: number,
    patch: Partial<DamagePanelItem>
  ) => {
    const nextPanels = [...currentResult.panels];
    nextPanels[idx] = { ...nextPanels[idx], ...patch };
    updateCurrentResult({ panels: nextPanels });
  };

  if (shouldBypassInspection) {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col items-center justify-center px-6 text-center">
        <p className="text-[14px] font-medium text-gray-800">
          Melewati langkah inspeksi kendaraan, menuju konfirmasi...
        </p>
      </div>
    );
  }

  /* ==========================================================================
   * LAYAR 2: KAMERA VIDEO KONDISI KENDARAAN / REKAM BAGIAN KERUSAKAN
   * ======================================================================== */
  if (view === 'camera') {
    const isDamageCamera = cameraMode.type !== 'area';
    const isPhotoOnly = cameraMode.type === 'damage_photo';

    return (
      <div className="fixed inset-0 bg-[#1A1A1A] z-50 flex flex-col justify-between text-white">
        <div>
          <div className="bg-[#0D0D0D] px-4 h-14 flex items-center">
            <button
              type="button"
              onClick={() =>
                isDamageCamera ? setView('review') : setView('list')
              }
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
          </div>

          <div className="bg-[#242424] px-4 py-3 flex items-center justify-between text-[13px]">
            {isDamageCamera ? (
              <span className="font-medium text-white">
                {isPhotoOnly
                  ? 'Foto Bagian Kerusakan'
                  : 'Rekam Bagian Kerusakan'}
              </span>
            ) : (
              <>
                <span className="font-bold text-[#F5A623] tracking-wide">
                  LANGKAH {currentArea.stepNumber} DARI {INSPECTION_AREAS.length}
                </span>
                <span className="font-medium text-white">
                  {currentArea.title}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex-1 relative overflow-hidden bg-gray-800 flex items-center justify-center">
          {capturedMediaPreview &&
          capturedMediaFile?.type.startsWith('video/') ? (
            <video
              src={capturedMediaPreview}
              controls
              playsInline
              className="w-full h-full object-contain bg-black"
            />
          ) : cameraLive && !isPhotoOnly ? (
            <video
              ref={liveVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover bg-black"
            />
          ) : (
            <img
              src={capturedMediaPreview || '/images/kendaraan.png'}
              alt="Preview Kendaraan"
              className="w-full h-full object-cover opacity-85"
            />
          )}

          <input
            ref={mediaInputRef}
            type="file"
            accept={isPhotoOnly ? 'image/*' : 'video/*'}
            capture={isPhotoOnly ? 'environment' : undefined}
            className="hidden"
            onChange={handleMediaFilePick}
          />

          <div
            className="bg-black/65 backdrop-blur-xs rounded-xl px-3.5 py-2.5 flex items-start gap-2.5"
            style={{
              position: 'absolute',
              bottom: capturedMediaPreview ? '68px' : '16px',
              left: '16px',
              right: '16px',
            }}
          >
            <Info size={16} className="text-[#F5A623] shrink-0 mt-0.5" />
            <p className="text-[11.5px] text-white/95 leading-relaxed">
              {isDamageCamera
                ? 'Arahkan kamera ke bagian yang rusak atau unggah file dari perangkat'
                : currentArea.guideText}
            </p>
          </div>
          {(capturedMediaPreview || cameraLive) && (
            <MediaStampOverlay
              metadata={capturedMediaMeta}
              compact
              position={capturedMediaPreview ? 'bottom' : 'top'}
            />
          )}
        </div>

        <div className="bg-[#0D0D0D] px-6 pt-5 pb-8">
          {cameraError && (
            <div className="max-w-md mx-auto mb-3 rounded-xl bg-red-500/20 border border-red-400/50 px-3 py-2 text-[11.5px] text-red-100 text-center">
              {cameraError}
            </div>
          )}

          {!isPhotoOnly && (
            <div className="flex items-center justify-center gap-2 mb-5">
              <span
                className={`w-2.5 h-2.5 rounded-full bg-[#E53935] ${
                  recordState === 'recording' ? 'animate-pulse' : ''
                }`}
              />
              <span className="text-[15px] font-bold tracking-wider tabular-nums">
                {formatTimer(elapsedSec)}
              </span>
            </div>
          )}

          {isPhotoOnly ? (
            recordState === 'preview' ? (
              <div className="max-w-md mx-auto flex items-center justify-between px-4">
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={() => {
                    resetCameraMedia();
                    setRecordState('idle');
                  }}
                  className="text-[15px] font-medium text-white hover:opacity-80 cursor-pointer disabled:opacity-50"
                >
                  Ambil Ulang
                </button>
                <button
                  type="button"
                  disabled={uploadingMedia}
                  onClick={handleSaveCamera}
                  className="text-[15px] font-semibold text-[#F5A623] hover:opacity-85 cursor-pointer disabled:opacity-50"
                >
                  {uploadingMedia ? 'Mengunggah...' : 'Simpan'}
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3">
                <button
                  type="button"
                  onClick={() => setRecordState('preview')}
                  className="w-16 h-16 rounded-full border-2 border-white p-1 flex items-center justify-center cursor-pointer"
                >
                  <span className="w-full h-full rounded-full bg-white block" />
                </button>
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#F5A623] bg-white/10 hover:bg-white/20 px-3.5 py-1.5 rounded-full transition cursor-pointer"
                >
                  <ImagePlus size={14} />
                  Pilih Foto dari Perangkat
                </button>
              </div>
            )
          ) : recordState === 'idle' ? (
            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={startLiveRecording}
                aria-label="Mulai Rekam"
                className="w-16 h-16 rounded-full border-2 border-white/80 p-1.5 flex items-center justify-center hover:scale-105 transition cursor-pointer"
              >
                <span className="w-full h-full rounded-full bg-[#E53935] block" />
              </button>
              <p className="text-[12px] text-white/85 mt-4">
                Rekam minimal 30 detik secara perlahan
              </p>
              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-[#F5A623] bg-white/10 hover:bg-white/20 px-3.5 py-1.5 rounded-full transition cursor-pointer"
              >
                <Video size={14} />
                Pilih Video dari Perangkat
              </button>
            </div>
          ) : recordState === 'recording' || recordState === 'paused' ? (
            <div className="flex flex-col items-center">
              <div className="bg-[#242424] rounded-full px-6 py-3 flex items-center gap-7">
                <button
                  type="button"
                  onClick={togglePauseRecording}
                  aria-label="Jeda"
                  className="text-white hover:opacity-80 cursor-pointer"
                >
                  {recordState === 'recording' ? (
                    <Pause size={20} fill="white" />
                  ) : (
                    <Play size={20} fill="white" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={stopAndPreviewRecording}
                  aria-label="Stop"
                  className="text-white hover:opacity-80 cursor-pointer"
                >
                  <Square size={18} fill="white" />
                </button>
              </div>
              <p className="text-[12px] text-white/85 mt-4">
                Rekam minimal 30 detik secara perlahan
              </p>
            </div>
          ) : (
            <div className="max-w-md mx-auto flex items-center justify-between px-4 pt-2 pb-1">
              <button
                type="button"
                disabled={uploadingMedia}
                onClick={() => {
                  resetCameraMedia();
                  setElapsedSec(0);
                  setRecordState('idle');
                }}
                className="text-[15px] font-medium text-white hover:opacity-80 cursor-pointer disabled:opacity-50"
              >
                Rekam Ulang
              </button>
              <button
                type="button"
                disabled={uploadingMedia}
                onClick={handleSaveCamera}
                className="text-[15px] font-semibold text-[#F5A623] hover:opacity-85 cursor-pointer disabled:opacity-50"
              >
                {uploadingMedia ? 'Mengunggah...' : 'Simpan'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * LAYAR 3: REVIEW VIDEO & FORM KERUSAKAN PANEL
   * ======================================================================== */
  if (view === 'review') {
    const isPanelsValid =
      currentResult.hasDamage === 'no' ||
      (currentResult.hasDamage === 'yes' &&
        Number(currentResult.panelCount) > 0 &&
        currentResult.panels.every(
          (p) => p.name.trim() !== '' && p.damageType.trim() !== ''
        ));

    const handleConfirmArea = () => {
      const updated = {
        ...results,
        [currentArea.id]: {
          ...currentResult,
          completed: true,
        },
      };
      setResults(updated);

      const nextUnfinished = INSPECTION_AREAS.findIndex(
        (a, idx) => idx > activeIndex && !updated[a.id]?.completed
      );
      if (nextUnfinished !== -1) {
        openAreaCamera(nextUnfinished);
      } else {
        setView('summary');
      }
    };

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setView('list')}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                {currentArea.title}
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 py-4 space-y-3.5">
            <div className="relative h-48 rounded-2xl overflow-hidden bg-gray-900 shadow-2xs">
              {(() => {
                const areaMediaSrc =
                  currentResult.videoPreview || currentResult.videoUrl || '';
                const areaIsVideo =
                  Boolean(areaMediaSrc) &&
                  isVideoUrlOrMime(
                    currentResult.videoPreview || currentResult.videoUrl,
                    currentResult.videoMime
                  );

                if (areaMediaSrc && areaIsVideo) {
                  return (
                    <video
                      src={areaMediaSrc}
                      controls
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                  );
                }
                if (areaMediaSrc) {
                  return (
                    <img
                      src={areaMediaSrc}
                      alt={currentArea.title}
                      className="w-full h-full object-contain bg-white"
                    />
                  );
                }
                return (
                  <>
                    <img
                      src="/images/kendaraan.png"
                      alt={currentArea.title}
                      className="w-full h-full object-cover"
                    />
                    <div
                      className="bg-black/25 flex items-center justify-center"
                      style={{ position: 'absolute', inset: 0 }}
                    >
                      <span className="w-11 h-11 rounded-full bg-black/55 text-white flex items-center justify-center">
                        <Play size={20} fill="white" />
                      </span>
                    </div>
                  </>
                );
              })()}
              <span
                className="bg-black/65 text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-full pointer-events-none"
                style={{ position: 'absolute', top: '10px', right: '12px' }}
              >
                {formatTimer(currentResult.durationSec)}
              </span>
              {(currentResult.videoPreview || currentResult.videoUrl) && (
                <MediaStampOverlay
                  metadata={currentResult.videoMeta}
                  duration={formatTimer(currentResult.durationSec)}
                  compact
                />
              )}
            </div>

            <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
              <p className="text-[13.5px] font-medium text-gray-900 mb-3">
                {currentArea.question}
                <span className="text-[#D32F2F]">*</span>
              </p>

              <div className="flex items-center gap-8">
                <button
                  type="button"
                  onClick={() => updateCurrentResult({ hasDamage: 'yes' })}
                  className="flex items-center gap-2.5 cursor-pointer"
                >
                  <span
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      currentResult.hasDamage === 'yes'
                        ? 'border-[#F5A623]'
                        : 'border-gray-300'
                    }`}
                  >
                    {currentResult.hasDamage === 'yes' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                    )}
                  </span>
                  <span className="text-[13.5px] text-gray-900">
                    {currentArea.yesLabel}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateCurrentResult({
                      hasDamage: 'no',
                      panelCount: '',
                      panels: [],
                    })
                  }
                  className="flex items-center gap-2.5 cursor-pointer"
                >
                  <span
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                      currentResult.hasDamage === 'no'
                        ? 'border-[#F5A623]'
                        : 'border-gray-300'
                    }`}
                  >
                    {currentResult.hasDamage === 'no' && (
                      <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                    )}
                  </span>
                  <span className="text-[13.5px] text-gray-900">
                    {currentArea.noLabel}
                  </span>
                </button>
              </div>
            </div>

            {currentResult.hasDamage === 'yes' && (
              <>
                <FloatingInput
                  label="Jumlah panel yang rusak"
                  inputMode="numeric"
                  value={currentResult.panelCount}
                  onChange={handlePanelCountChange}
                  required
                />

                {currentResult.panels.map((panel, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100 space-y-3"
                  >
                    <FloatingInput
                      label={`Nama Panel ${idx + 1}`}
                      value={panel.name}
                      onChange={(val) =>
                        updatePanelField(idx, { name: val })
                      }
                      required
                    />

                    <FloatingInput
                      label="Keterangan (penyok/baret/dsb)"
                      value={panel.damageType}
                      onChange={(val) =>
                        updatePanelField(idx, { damageType: val })
                      }
                      required
                    />

                    <div>
                      <p className="text-[13px] font-medium text-gray-900 mb-2">
                        Rekam bagian kerusakan
                      </p>

                      <div className="grid grid-cols-2 gap-3">
                        {panel.videoRecorded ? (
                          <div className="relative h-24 rounded-xl overflow-hidden bg-gray-900">
                            {(() => {
                              const pSrc =
                                panel.videoPreview || panel.videoUrl || '';
                              const pIsVid =
                                Boolean(pSrc) &&
                                isVideoUrlOrMime(
                                  panel.videoPreview || panel.videoUrl
                                );
                              if (pSrc && pIsVid) {
                                return (
                                  <video
                                    src={pSrc}
                                    controls
                                    playsInline
                                    className="w-full h-full object-contain bg-black"
                                  />
                                );
                              }
                              return (
                                <img
                                  src={pSrc || '/images/kendaraan.png'}
                                  alt="Video Kerusakan"
                                  className="w-full h-full object-cover"
                                />
                              );
                            })()}
                            <button
                              type="button"
                              onClick={() =>
                                updatePanelField(idx, {
                                  videoRecorded: false,
                                  videoObjectKey: '',
                                  videoUrl: '',
                                  videoPreview: '',
                                })
                              }
                              className="w-5 h-5 rounded-full bg-[#D32F2F] text-white flex items-center justify-center cursor-pointer"
                              style={{
                                position: 'absolute',
                                top: '6px',
                                right: '6px',
                              }}
                            >
                              <X size={11} strokeWidth={3} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              resetCameraMedia();
                              setCameraMode({
                                type: 'damage_video',
                                panelIdx: idx,
                              });
                              setRecordState('idle');
                              setElapsedSec(0);
                              setView('camera');
                            }}
                            className="h-24 rounded-xl bg-[#FFF6E5] hover:bg-[#ffefd1] border border-dashed border-[#F5A623] flex flex-col items-center justify-center gap-1 text-[#F5A623] transition cursor-pointer"
                          >
                            <Video size={20} />
                            <span className="text-[11.5px] font-medium">
                              Ambil Video
                            </span>
                          </button>
                        )}

                        {panel.photoCaptured ? (
                          <div className="relative h-24 rounded-xl overflow-hidden bg-gray-800">
                            <img
                              src={panel.photoPreview || '/images/kendaraan.png'}
                              alt="Foto Kerusakan"
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updatePanelField(idx, {
                                  photoCaptured: false,
                                  photoObjectKey: '',
                                  photoUrl: '',
                                  photoPreview: '',
                                })
                              }
                              className="w-5 h-5 rounded-full bg-[#D32F2F] text-white flex items-center justify-center cursor-pointer"
                              style={{
                                position: 'absolute',
                                top: '6px',
                                right: '6px',
                              }}
                            >
                              <X size={11} strokeWidth={3} />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              resetCameraMedia();
                              setCameraMode({
                                type: 'damage_photo',
                                panelIdx: idx,
                              });
                              setRecordState('idle');
                              setView('camera');
                            }}
                            className="h-24 rounded-xl bg-[#FFF6E5] hover:bg-[#ffefd1] border border-dashed border-[#F5A623] flex flex-col items-center justify-center gap-1 text-[#F5A623] transition cursor-pointer"
                          >
                            <Camera size={20} />
                            <span className="text-[11.5px] font-medium">
                              Ambil Foto
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        <div className="bg-white border-t border-gray-100 px-4 md:px-6 py-4 mt-6 sticky bottom-0 z-30">
          <div className="max-w-3xl mx-auto grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => openAreaCamera(activeIndex)}
              className="h-[46px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[14px] transition cursor-pointer"
            >
              Rekam Ulang
            </button>

            <button
              type="button"
              disabled={!isPanelsValid}
              onClick={handleConfirmArea}
              className={`h-[46px] rounded-xl font-semibold text-[14px] text-white transition cursor-pointer ${
                isPanelsValid
                  ? 'bg-[#F5A623] hover:bg-[#e59819]'
                  : 'bg-[#D6D6D6] cursor-not-allowed'
              }`}
            >
              {isClaimMode ? 'Simpan' : 'Lanjutkan'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ==========================================================================
   * LAYAR 4: RINGKASAN INSPEKSI KENDARAAN
   * ======================================================================== */
  if (view === 'summary') {
    const handleSaveAndContinue = () => {
      if (isClaimMode) {
        setClaimSubmitModal('confirm');
        return;
      }

      const areaSlugMap: Record<string, string> = {
        depan: 'tampak-depan',
        kanan: 'sisi-kanan',
        belakang: 'tampak-belakang',
        kiri: 'sisi-kiri',
        interior: 'interior',
      };
      const serializedAreas = INSPECTION_AREAS.map((area) => {
        const res = results[area.id];
        const hasDamage = res?.hasDamage === 'yes';
        const panels =
          hasDamage && Array.isArray(res?.panels)
            ? res.panels.map((p) => {
                const chosenMeta = p.videoMeta || p.photoMeta;
                return {
                  panel_name: String(p.name || '').trim(),
                  notes: String(p.damageType || '').trim(),
                  duration_label: formatTimer(res?.durationSec || 0),
                  video_url: p.videoUrl || '',
                  photo_url: p.photoUrl || '',
                  ...(chosenMeta || {}),
                };
              })
            : [];
        return {
          slug: areaSlugMap[area.id] || area.id,
          side_name: area.title,
          duration_sec: res?.durationSec || 0,
          duration_label: formatTimer(res?.durationSec || 0),
          video_url: res?.videoUrl || '',
          ...(res?.videoMeta || {}),
          has_customer_damage: hasDamage,
          panels,
        };
      });

      const targetProductId = String(params?.id || product.id);
      try {
        const raw = sessionStorage.getItem('sp_vehicle_purchase_draft');
        const parsed = raw ? JSON.parse(raw) : {};
        if (parsed && typeof parsed === 'object') {
          sessionStorage.setItem(
            'sp_vehicle_purchase_draft',
            JSON.stringify({
              ...parsed,
              productId: parsed.productId || targetProductId,
              inspectionAreas: serializedAreas,
            })
          );
        }
      } catch {
        // ignore storage errors
      }

      const nextParams = new URLSearchParams(searchParams.toString());
      const totalDamagedPanels = INSPECTION_AREAS.reduce((acc, area) => {
        const res = results[area.id];
        if (res?.hasDamage === 'yes') {
          return acc + (Number(res.panelCount) || res.panels.length || 0);
        }
        return acc;
      }, 0);
      nextParams.set('panelRusak', String(totalDamagedPanels));
      router.push(
        `/asuransi/kendaraan/${encodeURIComponent(
          targetProductId
        )}/beli/konfirmasi?${nextParams.toString()}`
      );
    };

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-14 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setView('list')}
                className="p-1 -ml-1 text-gray-900 hover:opacity-75 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Ringkasan Inspeksi Kendaraan
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 py-4">
            <h2 className="text-[15px] font-bold text-gray-900">
              Ringkasan Inspeksi
            </h2>
            <p className="text-[12.5px] text-gray-600 mt-1 mb-4 leading-relaxed">
              Periksa kembali rekaman video dan penandaan kerusakan sebelum
              menyimpan hasil rekaman inspeksi kendaraan.
            </p>

            <div className="space-y-3">
              {INSPECTION_AREAS.map((area, idx) => {
                const res = results[area.id];
                const hasDamage = res?.hasDamage === 'yes';
                const panelCount =
                  Number(res?.panelCount) || res?.panels.length || 0;

                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => openAreaReview(idx)}
                    className="w-full bg-white hover:bg-gray-50/80 rounded-2xl p-3.5 shadow-2xs border border-gray-100 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="relative w-14 h-12 rounded-xl overflow-hidden bg-gray-800 shrink-0">
                        <img
                          src="/images/kendaraan.png"
                          alt={area.title}
                          className="w-full h-full object-cover"
                        />
                        <div
                          className="bg-black/25 flex items-center justify-center"
                          style={{ position: 'absolute', inset: 0 }}
                        >
                          <span className="w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center">
                            <Play size={11} fill="white" />
                          </span>
                        </div>
                      </div>

                      <div className="min-w-0">
                        <h3 className="text-[14.5px] font-bold text-gray-900">
                          {area.summaryTitle}
                        </h3>

                        {hasDamage ? (
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            <span className="text-[12px] font-medium text-[#D32F2F]">
                              Kerusakan ditandai
                            </span>
                            <span className="inline-flex items-center gap-1 text-[12px] font-medium text-gray-800">
                              <span className="relative inline-flex items-center justify-center">
                                <Bookmark
                                  size={14}
                                  className="text-[#F5A623] fill-[#F5A623]"
                                />
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-[#D32F2F]"
                                  style={{
                                    position: 'absolute',
                                    top: '-2px',
                                    right: '-2px',
                                  }}
                                />
                              </span>
                              <span>{panelCount} Panel</span>
                            </span>
                          </div>
                        ) : (
                          <p className="text-[12px] font-medium text-[#2E7D32] mt-1">
                            Tidak ada kerusakan
                          </p>
                        )}
                      </div>
                    </div>

                    <span className="w-7 h-7 rounded-full bg-[#E8F5E9] text-[#2E7D32] flex items-center justify-center shrink-0">
                      <Check size={15} strokeWidth={2.5} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="bg-white border-t border-gray-100 px-4 md:px-6 py-4 mt-6 sticky bottom-0 z-30">
          <div className="max-w-3xl mx-auto">
            {isClaimMode ? (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => router.push('/profil/polis')}
                  className="h-[48px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[14px] transition cursor-pointer"
                >
                  Batalkan Pengajuan
                </button>
                <button
                  type="button"
                  onClick={handleSaveAndContinue}
                  className="h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14px] transition cursor-pointer"
                >
                  Kirim Pengajuan
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSaveAndContinue}
                className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
              >
                Simpan dan Lanjut
              </button>
            )}
          </div>
        </div>

        {/* Modal Konfirmasi Kirim Pengajuan Klaim (Kirim Pengajuan.png) */}
        {claimSubmitModal === 'confirm' && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#F5A623] bg-[#FFF6E5] flex items-center justify-center">
                <span className="text-[28px] font-bold text-[#F5A623] leading-none">
                  i
                </span>
              </div>

              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2">
                Kirim Pengajuan Klaim
              </h3>

              <p className="text-[12.5px] text-gray-700 leading-relaxed">
                Pastikan data yang diunggah sudah benar.
              </p>
              <p className="text-[12.5px] text-gray-700 mt-3 mb-6">
                Kirim pengajuan klaim?
              </p>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setClaimSubmitModal('none')}
                  className="h-[42px] rounded-xl bg-[#FFF4E0] hover:bg-[#ffecd0] text-[#F5A623] font-semibold text-[13.5px] transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => setClaimSubmitModal('success')}
                  className="h-[42px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[13.5px] transition cursor-pointer"
                >
                  Ya, Kirim
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Pengajuan Klaim Terkirim (Pengajuan Terkirim.png) */}
        {claimSubmitModal === 'success' && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[330px] bg-white rounded-3xl p-6 text-center shadow-xl">
              <div className="w-16 h-16 mx-auto mb-4 rounded-full border-[3px] border-[#F5A623] bg-[#FFF6E5] flex items-center justify-center">
                <Check size={30} className="text-[#F5A623]" strokeWidth={2.8} />
              </div>

              <h3 className="text-[16.5px] font-bold text-gray-900 mb-2.5">
                Pengajuan Klaim Terkirim
              </h3>

              <p className="text-[12.5px] text-gray-700 leading-relaxed">
                Mohon untuk segera mengirimkan Dokumen Asli ke alamat kantor
                ACA :
              </p>

              <p className="text-[12.5px] font-bold text-gray-900 leading-snug mt-3 mb-6">
                Wisma Asia Lt 10,12–15 Jl. Let. Jend. S.Parman Kav 79 Slipi,
                Jakarta.
              </p>

              <button
                type="button"
                onClick={() => router.push('/profil/polis')}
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

  /* ==========================================================================
   * LAYAR 1: DAFTAR REKAMAN WAJIB
   * ======================================================================== */
  const allCompleted = INSPECTION_AREAS.every((a) => results[a.id]?.completed);

  const handleNextStep = () => {
    const firstPending = INSPECTION_AREAS.findIndex(
      (a) => !results[a.id]?.completed
    );
    if (firstPending !== -1) {
      openAreaCamera(firstPending);
    } else {
      setView('summary');
    }
  };

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between">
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
            <h1 className="text-[16px] font-bold text-gray-900">
              Inspeksi Kendaraan
            </h1>
          </div>
        </header>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 py-4">
          <h2 className="text-[15px] font-bold text-gray-900">
            Daftar Rekaman Wajib
          </h2>
          <p className="text-[12.5px] text-gray-600 mt-1 mb-4 leading-relaxed">
            Rekam video dari berbagai area di bawah ini dengan jelas untuk
            mengajuan Permohonan Klaim Asuransi Kendaraan Anda
          </p>

          <div className="space-y-3">
            {INSPECTION_AREAS.map((area, idx) => {
              const res = results[area.id];
              const isDone = !!res?.completed;
              const hasDamage = res?.hasDamage === 'yes';
              const panelCount =
                Number(res?.panelCount) || res?.panels.length || 0;

              return (
                <button
                  key={area.id}
                  type="button"
                  onClick={() =>
                    isDone ? openAreaReview(idx) : openAreaCamera(idx)
                  }
                  className="w-full bg-white hover:bg-gray-50/80 rounded-2xl p-4 shadow-2xs border border-gray-100 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        isDone
                          ? 'bg-[#E8F5E9] text-[#2E7D32]'
                          : 'bg-[#FFF4E0] text-[#F5A623]'
                      }`}
                    >
                      {isDone ? <Check size={20} /> : <Video size={20} />}
                    </div>

                    <div className="min-w-0">
                      <h3 className="text-[14.5px] font-bold text-gray-900">
                        {area.title}
                      </h3>
                      <p className="text-[11.5px] text-gray-500 mt-0.5 leading-snug">
                        {area.description}
                      </p>

                      {isDone && (
                        <div className="mt-1.5">
                          {hasDamage ? (
                            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#D32F2F]">
                              <span>Kerusakan ditandai</span>
                              <span className="text-gray-800">
                                • {panelCount} Panel
                              </span>
                            </span>
                          ) : (
                            <span className="text-[11.5px] font-semibold text-[#2E7D32]">
                              Tidak ada kerusakan
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <span
                    className={`text-[11px] font-medium px-3 py-1.5 rounded-lg shrink-0 ${
                      isDone
                        ? 'bg-[#E8F5E9] text-[#2E7D32]'
                        : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {isDone ? 'Selesai' : 'Belum Mulai'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bg-white border-t border-gray-100 px-4 md:px-6 py-4 mt-6 sticky bottom-0 z-30">
        <div className="max-w-3xl mx-auto">
          <button
            type="button"
            onClick={handleNextStep}
            className="w-full h-[48px] rounded-xl bg-[#F5A623] hover:bg-[#e59819] text-white font-semibold text-[14.5px] transition cursor-pointer"
          >
            {allCompleted ? 'Lanjutkan' : 'Mulai Rekam'}
          </button>
        </div>
      </div>
    </div>
  );
}

function FloatingInput({
  label,
  value,
  onChange,
  inputMode,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  required?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const showFloatingLabel = focused || value.length > 0;

  return (
    <div className="relative bg-white rounded-xl px-4 h-[54px] border border-gray-200 focus-within:border-[#F5A623] flex flex-col justify-center transition-colors">
      {showFloatingLabel ? (
        <label className="block text-[10.5px] text-gray-400 leading-none mb-1">
          {label}
          {required && <span className="text-[#D32F2F]">*</span>}
        </label>
      ) : (
        <span className="pointer-events-none text-[13.5px] text-gray-500">
          {label}
          {required && <span className="text-[#D32F2F]">*</span>}
        </span>
      )}

      <input
        type="text"
        inputMode={inputMode}
        value={value}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className={`w-full text-[13.5px] font-medium text-gray-900 focus:outline-none bg-transparent ${
          !showFloatingLabel ? 'absolute inset-0 px-4 opacity-0' : ''
        }`}
      />
    </div>
  );
}

export default function InspeksiKendaraanPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <InspeksiKendaraanContent />
    </Suspense>
  );
}