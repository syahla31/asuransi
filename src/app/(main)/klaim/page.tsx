"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  Download,
  FileText,
  ImagePlus,
  Plus,
  ScanLine,
  Trash2,
  Wrench,
  Receipt,
  ClipboardCheck,
  Zap,
  X,
} from "lucide-react";
import {
  buildClaimStorageFolder,
  generateDraftClaimCode,
  getParticipantToken,
  uploadParticipantClaimDocument,
  dataUrlToFile,
} from "@/lib/api";
import {
  applyTimestampWatermark,
  getOptionalGeoInfo,
  isWatermarkEligibleFile,
  type GeoWatermarkInfo,
  type GeoLabelStatus,
} from "@/lib/imageWatermark";
import FilterDropdown from "@/components/FilterDropdown";
import { formatRupiah } from "@/lib/mockAccidentProducts";

const API_BASE = process.env.NEXT_PUBLIC_API_URL;

type ClaimTab = "diproses" | "selesai" | "batal";

interface ClaimListItem {
  id: string;
  tab: ClaimTab;
  policyId?: string;
  claimNumber?: string;
  productName: string;
  provider: string;
  providerLogo: string;
  categoryLabel: string;
  period: string;
  claimStatus: string;
  submittedDate: string;
}

interface BenefitEntry {
  risk?: string;
  coverage?: string;
  compensation?: string;
}

interface PolicyClaimEligibility {
  canClaim: boolean;
  hasCompletedFinal: boolean;
  hasCompletedMedical?: boolean;
  medicalBlocked?: boolean;
  completedClaimNumber?: string;
  completedClaimType?: string;
  blockedReason?: string;
  medicalBlockedReason?: string;
  medicalRule?: string;
}

interface PolicyRecord {
  id: string;
  policyNumber?: string;
  tab?: "diajukan" | "aktif" | "kedaluwarsa";
  category: string;
  provider: string;
  providerLogo: string;
  providerContact?: {
    phone?: string;
    email?: string;
    website?: string;
    address?: string;
  };
  productName: string;
  period: string;
  coverageType?: string;
  price: number;
  validUntil: string;
  status: string;
  claimEligibility?: PolicyClaimEligibility;
  insured?: {
    name?: string;
    nik?: string;
    phone?: string;
    email?: string;
    address?: string;
  };
  beneficiary?: {
    full_name?: string;
    relationship?: string;
  };
  benefits?: BenefitEntry[];
}

interface DbDocumentDetail {
  name: string;
  has_options?: boolean;
  options?: string[];
}

interface RequiredDocConfig {
  key: string;
  title: string;
  uploadTitle?: string;
  subtitle?: string;
  inputType?: "camera" | "file_upload";
  templateLabel?: string;
  isRadioGroup?: boolean;
  radioPrompt?: string;
  radioOptions?: string[];
}

const BENEFITS_BY_CATEGORY: Record<string, string[]> = {
  "Asuransi Kecelakaan": [
    "Meninggal dunia karena kecelakaan lalu lintas dan non lalu lintas",
    "Meninggal dunia bukan karena kecelakaan lalu lintas dan non lalu lintas",
    "Cacat Tetap total karena kecelakaan lalu lintas dan non lalu lintas",
    "Biaya perawatan atau pengobatan akibat kecelakaan lalu lintas",
  ],
  "Asuransi Kendaraan": [
    "Kerusakan Sebagian pada Kendaraan",
    "Kerusakan Sebagian Kendaraan dan Tuntutan dari Pihak ketiga",
    "Kehilangan Sebagian pada Kendaraan",
    "Kehilangan Total Kendaraan",
    "Kerusakan Total Kendaraan",
  ],
  "Asuransi Perjalanan": [
    "Biaya perawatan medis darurat selama perjalanan",
    "Pembatalan atau penundaan jadwal perjalanan",
    "Kehilangan atau kerusakan bagasi dan barang pribadi",
    "Meninggal dunia atau cacat tetap akibat kecelakaan perjalanan",
  ],
};

const LOSS_CAUSES = [
  "Gempa Bumi/Tsunami",
  "Banjir Termasuk Angin Topan",
  "Kecelakaan",
  "Pencurian",
];

const OTHER_IMPACTS = [
  "TJHPK (Tanggung Jawab Hukum Pihak Ketiga)",
  "Kecelakaan Diri",
  "Kecelakaan Penumpang",
  "Tidak Ada",
];

const REPLACEMENT_METHODS = [
  {
    id: "Perbaikan Kendaraan",
    title: "Perbaikan Kendaraan",
    subtitle: "Perbaikan oleh bengkel rekanan/non rekanan",
    icon: "wrench" as const,
  },
  {
    id: "Reimbursement",
    title: "Reimbursement",
    subtitle: "Penggantian biaya perbaikan kendaraan",
    icon: "receipt" as const,
  },
  {
    id: "Penggantian Total",
    title: "Penggantian Total",
    subtitle: "Untuk kehilangan total atau kerusakan >75%",
    icon: "total" as const,
  },
];

const BANK_OPTIONS = [
  "BCA",
  "BNI",
  "BRI",
  "Mandiri",
  "CIMB Niaga",
  "Bank Permata",
  "BSI",
];

const HEIR_RELATION_OPTIONS = [
  "Orang tua",
  "Suami / Istri",
  "Pasangan",
  "Anak",
  "Saudara Kandung",
];

function slugKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function buildDocsFromDbConfig(
  documentsDetail: DbDocumentDetail[],
  documents: string[],
  forms: string[],
): RequiredDocConfig[] {
  const out: RequiredDocConfig[] = [];

  if (documentsDetail.length > 0) {
    documentsDetail.forEach((item, idx) => {
      const clean = (item.name || "").trim();
      if (!clean || clean.toLowerCase() === "tidak ada") return;
      const opts = (item.options || [])
        .map((o) => o.replace(/,\s*atau$/i, "").trim())
        .filter(Boolean);

      if (item.has_options && opts.length > 0) {
        out.push({
          key: slugKey(clean) || `doc_${idx}`,
          title: clean,
          isRadioGroup: true,
          radioPrompt: "Pilih salah satu dokumen yang akan dilampirkan :",
          radioOptions: opts,
        });
      } else {
        out.push({
          key: slugKey(clean) || `doc_${idx}`,
          title: clean,
          inputType: "camera",
        });
      }
    });
  } else {
    documents.forEach((docName, idx) => {
      const clean = (docName || "").trim();
      if (!clean || clean.toLowerCase() === "tidak ada") return;
      out.push({
        key: slugKey(clean) || `doc_${idx}`,
        title: clean,
        inputType: "camera",
      });
    });
  }

  forms.forEach((formName, idx) => {
    const clean = (formName || "").trim();
    if (!clean || clean.toLowerCase() === "tidak ada") return;
    out.push({
      key: `form_${slugKey(clean) || idx}`,
      title: clean,
      inputType: "file_upload",
      templateLabel: "Unduh Formulir",
    });
  });

  return out;
}

function getFallbackDocsForBenefit(category: string): RequiredDocConfig[] {
  if (category === "Asuransi Kendaraan") {
    return [
      {
        key: "ktp_tertanggung",
        title: "E-KTP Tertanggung",
        inputType: "camera",
      },
      { key: "stnk", title: "STNK", inputType: "camera" },
      { key: "sim_pengemudi", title: "SIM Pengemudi", inputType: "camera" },
      {
        key: "lkkb",
        title: "Laporan Kerugian Kendaraan Bermotor (LKKB)",
        inputType: "file_upload",
        templateLabel: "Unduh Formulir",
      },
    ];
  }
  return [
    { key: "ktp_peserta", title: "E-KTP Peserta", inputType: "camera" },
    { key: "kk_peserta", title: "Kartu Keluarga Peserta", inputType: "camera" },
  ];
}

function generateDocPreviewSvg(label: string, isKtp = false): string {
  const bg = isKtp ? "#D8EEFA" : "#F3F4F6";
  const accent = isKtp ? "#1E6091" : "#374151";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="320" viewBox="0 0 520 320">
    <rect width="520" height="320" rx="16" fill="${bg}"/>
    <rect x="22" y="22" width="476" height="276" rx="10" fill="#FFFFFF" fill-opacity="0.82" stroke="${accent}" stroke-width="2" stroke-dasharray="6 5"/>
    <text x="260" y="142" font-family="Arial, sans-serif" font-size="18" font-weight="bold" fill="${accent}" text-anchor="middle">${label.slice(0, 32)}</text>
    <text x="260" y="176" font-family="Arial, sans-serif" font-size="13" fill="#4B5563" text-anchor="middle">Dokumen Klaim Terunggah</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function generateLkkbPageSvg(pageNum: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="350" viewBox="0 0 500 350">
    <rect width="500" height="350" rx="8" fill="#FFFFFF"/>
    <text x="36" y="42" font-family="Arial, sans-serif" font-size="15" font-weight="900" fill="#1D4ED8">ACA</text>
    <text x="250" y="44" font-family="Arial, sans-serif" font-size="11" font-weight="bold" fill="#334155" text-anchor="middle">FORMULIR LKKB — HALAMAN ${pageNum}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function KlaimPolisContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const policyIdParam = searchParams.get("policyId");

  const [activePolicies, setActivePolicies] = useState<PolicyRecord[]>([]);
  const [loadingPolicies, setLoadingPolicies] = useState(true);
  const [selectedPolicy, setSelectedPolicy] = useState<PolicyRecord | null>(
    null,
  );
  const [claimList, setClaimList] = useState<ClaimListItem[]>([]);
  const [dbDocsList, setDbDocsList] = useState<RequiredDocConfig[] | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [uploadingDocKey, setUploadingDocKey] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ClaimTab>("diproses");
  const [statusFilter, setStatusFilter] = useState<string>("Semua");
  const [typeFilter, setTypeFilter] = useState<string>("Semua");

  const [step, setStep] = useState<
    | "claim_list"
    | "select_policy"
    | "select_benefit"
    | "loss_info"
    | "required_docs"
    | "upload_docs"
    | "beneficiary"
    | "bank_account"
  >(policyIdParam ? "select_benefit" : "claim_list");

  const [selectedBenefit, setSelectedBenefit] = useState<string>("");
  const [lossCause, setLossCause] = useState<string>("");
  const [otherImpacts, setOtherImpacts] = useState<string[]>([]);
  const [replacementMethod, setReplacementMethod] = useState<string>("");
  const [showReplacementSheet, setShowReplacementSheet] = useState(false);

  const [selectedRadioOptions, setSelectedRadioOptions] = useState<
    Record<string, string>
  >({});
  const [uploadedDocs, setUploadedDocs] = useState<Record<string, string>>({});
  const [uploadedDocKeys, setUploadedDocKeys] = useState<Record<string, string>>(
    {},
  );
  const [lkkbFileNames, setLkkbFileNames] = useState<Record<string, string>>(
    {},
  );
  const [showLkkbSheet, setShowLkkbSheet] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);

  const [cameraTarget, setCameraTarget] = useState<{
    key: string;
    title: string;
  } | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [watermarkTimestamp, setWatermarkTimestamp] = useState<Date | null>(
    null,
  );
  const [watermarkGeoInfo, setWatermarkGeoInfo] =
    useState<GeoWatermarkInfo | null>(null);
  const [watermarkGeoStatus, setWatermarkGeoStatus] = useState<
    "idle" | "loading" | GeoLabelStatus
  >("idle");
  const [watermarkPreview, setWatermarkPreview] = useState<string | null>(null);
  const [watermarkFile, setWatermarkFile] = useState<File | null>(null);
  const [watermarkProcessing, setWatermarkProcessing] = useState<boolean>(false);
  const watermarkSeqRef = useRef<number>(0);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);

  const [scanDocKey, setScanDocKey] = useState<string | null>(null);
  const [scannedPages, setScannedPages] = useState<string[]>([]);
  const [activeScanIndex, setActiveScanIndex] = useState<number>(0);
  const [scanReviewMode, setScanReviewMode] = useState<boolean>(false);
  const [flashEnabled, setFlashEnabled] = useState<boolean>(false);

  const [showDocConfirmModal, setShowDocConfirmModal] = useState(false);

  const [recipientType, setRecipientType] = useState<
    "Tertanggung" | "Ahli Waris" | null
  >(null);
  const [useExistingHeir, setUseExistingHeir] = useState<
    "yes" | "change" | null
  >(null);
  const [customHeirName, setCustomHeirName] = useState("");
  const [customHeirRelation, setCustomHeirRelation] = useState("");

  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [bankModalState, setBankModalState] = useState<
    "none" | "confirm" | "success"
  >("none");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const scanGalleryInputRef = useRef<HTMLInputElement>(null);
  const draftClaimCodeRef = useRef<string>("");

  const getOrCreateDraftClaimCode = () => {
    if (!draftClaimCodeRef.current) {
      draftClaimCodeRef.current = generateDraftClaimCode();
    }
    return draftClaimCodeRef.current;
  };

  const getClaimDocumentsFolder = () =>
    buildClaimStorageFolder({
      policyNumber: selectedPolicy?.policyNumber,
      holderName: selectedPolicy?.insured?.name,
      claimCode: getOrCreateDraftClaimCode(),
      bucket: "documents",
    });

  useEffect(() => {
    let active = true;
    const token = getParticipantToken();
    if (!token || !API_BASE) {
      setLoadingPolicies(false);
      return;
    }

    setLoadingPolicies(true);
    fetch(`${API_BASE}/api/v1/policies?tab=aktif`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        setActivePolicies(Array.isArray(payload?.data) ? payload.data : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPolicies(false);
      });

    if (policyIdParam) {
      fetch(
        `${API_BASE}/api/v1/policies/${encodeURIComponent(policyIdParam)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        },
      )
        .then((res) => (res.ok ? res.json() : Promise.reject()))
        .then((payload) => {
          if (!active) return;
          if (payload?.data) {
            setSelectedPolicy(payload.data);
            setStep("select_benefit");
          }
        })
        .catch(() => {});
    }

    fetch(`${API_BASE}/api/v1/claims`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        setClaimList(Array.isArray(payload?.data) ? payload.data : []);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [policyIdParam]);

  useEffect(() => {
    let active = true;
    const token = getParticipantToken();
    if (!token || !API_BASE || !selectedPolicy?.id || !selectedBenefit) {
      setDbDocsList(null);
      return;
    }

    const qs = new URLSearchParams({
      benefit: selectedBenefit,
      policyId: selectedPolicy.id,
    });

    fetch(`${API_BASE}/api/v1/claims/document-config?${qs.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((payload) => {
        if (!active) return;
        const detailRows: DbDocumentDetail[] = Array.isArray(
          payload?.data?.documents_detail,
        )
          ? payload.data.documents_detail
          : [];
        const docs: string[] = Array.isArray(payload?.data?.documents)
          ? payload.data.documents
          : [];
        const forms: string[] = Array.isArray(payload?.data?.forms)
          ? payload.data.forms
          : [];
        const built = buildDocsFromDbConfig(detailRows, docs, forms);
        setDbDocsList(built.length > 0 ? built : null);
      })
      .catch(() => {
        if (active) setDbDocsList(null);
      });

    return () => {
      active = false;
    };
  }, [selectedPolicy?.id, selectedBenefit]);

  const handleSelectPolicyWithDetail = async (pol: PolicyRecord) => {
    setSelectedBenefit("");
    setDbDocsList(null);
    setLossCause("");
    setOtherImpacts([]);
    setReplacementMethod("");
    setUploadedDocs({});
    setUploadedDocKeys({});
    setLkkbFileNames({});
    setSelectedRadioOptions({});
    setAgreed(false);
    draftClaimCodeRef.current = "";
    setSelectedPolicy(pol);
    setStep("select_benefit");

    const token = getParticipantToken();
    if (!token || !API_BASE || !pol.id) return;
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/policies/${encodeURIComponent(pol.id)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        },
      );
      if (res.ok) {
        const payload = await res.json().catch(() => ({}));
        if (payload?.data) setSelectedPolicy(payload.data);
      }
    } catch {
      // ignore
    }
  };

  const isTotalLossVehicle =
    selectedPolicy?.category === "Asuransi Kendaraan" &&
    selectedBenefit === "Kehilangan Total Kendaraan";
  const isTotalDamageVehicle =
    selectedPolicy?.category === "Asuransi Kendaraan" &&
    selectedBenefit === "Kerusakan Total Kendaraan";
  const isVehicleInspectionFlow =
    selectedPolicy?.category === "Asuransi Kendaraan" &&
    !isTotalLossVehicle &&
    (selectedBenefit === "Kerusakan Sebagian pada Kendaraan" ||
      selectedBenefit ===
        "Kerusakan Sebagian Kendaraan dan Tuntutan dari Pihak ketiga" ||
      selectedBenefit === "Kehilangan Sebagian pada Kendaraan" ||
      isTotalDamageVehicle);
  const isVehicleLossInfoFlow =
    selectedPolicy?.category === "Asuransi Kendaraan" &&
    (isTotalLossVehicle || isVehicleInspectionFlow);

  const resetWatermarkState = () => {
    watermarkSeqRef.current += 1;
    setWatermarkTimestamp(null);
    setWatermarkGeoInfo(null);
    setWatermarkGeoStatus("idle");
    setWatermarkPreview(null);
    setWatermarkFile(null);
    setWatermarkProcessing(false);
  };

  const buildWatermarkOptions = (ts: Date, geo: GeoWatermarkInfo | null) => {
    if (!geo || geo.status !== "ok") {
      return { timestamp: ts, locationText: null, coordinatesText: null };
    }
    if (geo.addressText) {
      return {
        timestamp: ts,
        locationText: geo.addressText,
        coordinatesText: geo.coordinatesText,
      };
    }
    return {
      timestamp: ts,
      locationText: geo.fallbackCoordsText,
      coordinatesText: null,
    };
  };

  const applyAutoWatermarkForCamera = async (file: File, ts: Date) => {
    const seq = ++watermarkSeqRef.current;
    if (!isWatermarkEligibleFile(file)) {
      setWatermarkProcessing(false);
      setWatermarkPreview(null);
      setWatermarkFile(null);
      return;
    }

    setWatermarkProcessing(true);
    setWatermarkGeoStatus("loading");
    try {
      const geo = await getOptionalGeoInfo(5000, 3500);
      if (seq !== watermarkSeqRef.current) return;
      setWatermarkGeoInfo(geo);
      setWatermarkGeoStatus(geo.status);

      const result = await applyTimestampWatermark(
        file,
        buildWatermarkOptions(ts, geo),
      );
      if (seq !== watermarkSeqRef.current) return;
      if (result.applied) {
        setWatermarkPreview(result.dataUrl);
        setWatermarkFile(result.file);
      } else {
        setWatermarkPreview(null);
        setWatermarkFile(null);
      }
    } catch {
      if (seq !== watermarkSeqRef.current) return;
      try {
        const fallback = await applyTimestampWatermark(file, { timestamp: ts });
        if (seq !== watermarkSeqRef.current) return;
        if (fallback.applied) {
          setWatermarkPreview(fallback.dataUrl);
          setWatermarkFile(fallback.file);
        }
      } catch {
        setWatermarkPreview(null);
        setWatermarkFile(null);
      }
    } finally {
      if (seq === watermarkSeqRef.current) {
        setWatermarkProcessing(false);
      }
    }
  };

  const openCamera = (key: string, title: string) => {
    setCameraTarget({ key, title });
    setCapturedPreview(null);
    setCapturedFile(null);
    resetWatermarkState();
  };

  const handleShutter = () => {
    if (!cameraTarget) return;
    setCapturedFile(null);
    resetWatermarkState();
    setWatermarkTimestamp(new Date());
    setCapturedPreview(
      generateDocPreviewSvg(
        cameraTarget.title,
        cameraTarget.key.includes("ktp"),
      ),
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const capturedAt = new Date();
    setCapturedFile(file);
    setWatermarkTimestamp(capturedAt);
    setWatermarkPreview(null);
    setWatermarkFile(null);
    setWatermarkGeoInfo(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setCapturedPreview(reader.result);
    };
    reader.readAsDataURL(file);
    void applyAutoWatermarkForCamera(file, capturedAt);
  };

  const handleSaveCamera = async () => {
    if (!cameraTarget || !capturedPreview || watermarkProcessing) return;
    const key = cameraTarget.key;
    const title = cameraTarget.title;
    const eligible =
      Boolean(capturedFile) && isWatermarkEligibleFile(capturedFile!);

    let preview = watermarkPreview || capturedPreview;
    let fileToUpload =
      watermarkFile ||
      capturedFile ||
      dataUrlToFile(capturedPreview, `${key}.jpg`);

    // Pastikan jika user sempat langsung klik Simpan, foto non-PDF/non-SVG tetap di-watermark
    if (eligible && capturedFile && (!watermarkFile || !watermarkPreview)) {
      try {
        const res = await applyTimestampWatermark(
          capturedFile,
          buildWatermarkOptions(
            watermarkTimestamp || new Date(),
            watermarkGeoInfo,
          ),
        );
        if (res.applied) {
          preview = res.dataUrl;
          fileToUpload = res.file;
        }
      } catch {
        // Fallback aman ke file asli jika canvas gagal
      }
    }

    setUploadedDocs((prev) => ({ ...prev, [key]: preview }));
    setCameraTarget(null);
    setCapturedPreview(null);
    setCapturedFile(null);
    resetWatermarkState();

    setUploadingDocKey(key);
    try {
      const uploaded = await uploadParticipantClaimDocument({
        file: fileToUpload,
        fileName: fileToUpload.name || `${key}.jpg`,
        label: title,
        folder: getClaimDocumentsFolder(),
      });
      if (uploaded?.object_key) {
        setUploadedDocKeys((prev) => ({ ...prev, [key]: uploaded.object_key }));
      }
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Gagal mengunggah dokumen ke penyimpanan",
      );
    } finally {
      setUploadingDocKey((cur) => (cur === key ? null : cur));
    }
  };

  const openScanFormulir = (docKey: string) => {
    setScanDocKey(docKey);
    setScannedPages([]);
    setActiveScanIndex(0);
    setScanReviewMode(false);
  };

  const handleScanShutter = () => {
    const nextImg = generateLkkbPageSvg(scannedPages.length + 1);
    setScannedPages((prev) => {
      const updated = [...prev, nextImg];
      setActiveScanIndex(updated.length - 1);
      return updated;
    });
  };

  const handleScanGalleryPick = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const capturedAt = new Date();
    if (isWatermarkEligibleFile(file)) {
      try {
        const geo = watermarkGeoInfo || (await getOptionalGeoInfo(5000, 3500));
        if (!watermarkGeoInfo) setWatermarkGeoInfo(geo);
        const result = await applyTimestampWatermark(
          file,
          buildWatermarkOptions(capturedAt, geo),
        );
        if (result.applied && result.dataUrl) {
          setScannedPages((prev) => {
            const updated = [...prev, result.dataUrl];
            setActiveScanIndex(updated.length - 1);
            return updated;
          });
          return;
        }
      } catch {
        // Fallback baca file asli bila canvas gagal
      }
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setScannedPages((prev) => {
          const updated = [...prev, reader.result as string];
          setActiveScanIndex(updated.length - 1);
          return updated;
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteScannedPage = (idx: number) => {
    setScannedPages((prev) => {
      const filtered = prev.filter((_, i) => i !== idx);
      if (filtered.length === 0) {
        setScanReviewMode(false);
        setActiveScanIndex(0);
      } else if (activeScanIndex >= filtered.length) {
        setActiveScanIndex(filtered.length - 1);
      }
      return filtered;
    });
  };

  const handleSaveScannedPages = async () => {
    if (!scanDocKey || scannedPages.length === 0) return;
    const key = scanDocKey;
    const firstPage = scannedPages[0];
    setUploadedDocs((prev) => ({ ...prev, [key]: firstPage }));
    setLkkbFileNames((prev) => ({
      ...prev,
      [key]: `Formulir-${scannedPages.length}-Halaman.pdf`,
    }));
    setScanDocKey(null);
    setScannedPages([]);
    setScanReviewMode(false);

    setUploadingDocKey(key);
    try {
      const file = dataUrlToFile(firstPage, `formulir-${key}-hal-1.jpg`);
      const uploaded = await uploadParticipantClaimDocument({
        file,
        fileName: file.name,
        label: key,
        folder: getClaimDocumentsFolder(),
      });
      if (uploaded?.object_key) {
        setUploadedDocKeys((prev) => ({ ...prev, [key]: uploaded.object_key }));
      }
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Gagal mengunggah hasil scan ke penyimpanan",
      );
    } finally {
      setUploadingDocKey((cur) => (cur === key ? null : cur));
    }
  };

  const toggleOtherImpact = (impact: string) => {
    if (impact === "Tidak Ada") {
      setOtherImpacts((prev) =>
        prev.includes("Tidak Ada") ? [] : ["Tidak Ada"],
      );
      return;
    }
    setOtherImpacts((prev) => {
      const withoutNone = prev.filter((item) => item !== "Tidak Ada");
      return withoutNone.includes(impact)
        ? withoutNone.filter((item) => item !== impact)
        : [...withoutNone, impact];
    });
  };

  const handleDownloadTemplate = (labelText?: string) => {
    const content = `${labelText || "TEMPLATE FORMULIR KLAIM ACA"}\nSilakan lengkapi dan tanda tangani.`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Template-Formulir-ACA.txt";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePdfSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !showLkkbSheet) return;
    const key = showLkkbSheet;
    setLkkbFileNames((prev) => ({ ...prev, [key]: file.name }));
    setShowLkkbSheet(null);

    setUploadingDocKey(key);
    try {
      const uploaded = await uploadParticipantClaimDocument({
        file,
        fileName: file.name,
        label: key,
        folder: getClaimDocumentsFolder(),
      });
      if (uploaded?.object_key) {
        setUploadedDocKeys((prev) => ({ ...prev, [key]: uploaded.object_key }));
      }
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "Gagal mengunggah PDF ke penyimpanan",
      );
    } finally {
      setUploadingDocKey((cur) => (cur === key ? null : cur));
    }
  };

  const insuredName = selectedPolicy?.insured?.name || "-";
  const existingHeirName = selectedPolicy?.beneficiary?.full_name || "-";
  const existingHeirRelation = selectedPolicy?.beneficiary?.relationship || "-";

  const beneficiaryDisplayName =
    recipientType === "Tertanggung"
      ? insuredName
      : useExistingHeir === "change"
        ? customHeirName
        : existingHeirName;

  const beneficiaryRelation =
    recipientType === "Ahli Waris"
      ? useExistingHeir === "change"
        ? customHeirRelation
        : existingHeirRelation
      : "";

  const handleSubmitClaimToDb = async () => {
    const token = getParticipantToken();
    if (!token || !API_BASE || !selectedPolicy) return;
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/claims`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          policy_id: selectedPolicy.id,
          draft_claim_code: getOrCreateDraftClaimCode(),
          claim_type: selectedBenefit,
          loss_cause: lossCause,
          other_impacts: otherImpacts.join(", "),
          replacement_method: replacementMethod,
          metadata: {
            recipient: {
              type: recipientType,
              name: beneficiaryDisplayName,
              relationship: beneficiaryRelation,
              bankAccount: `${bankName} - ${accountNumber}`,
            },
            form_files: lkkbFileNames,
            radio_options: selectedRadioOptions,
            documents: uploadedDocKeys,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data?.message || "Gagal mengirim pengajuan klaim");
        return;
      }
      draftClaimCodeRef.current = "";
      setBankModalState("success");
    } finally {
      setSubmitting(false);
    }
  };

  if (scanDocKey) {
    const previewPage = scannedPages[activeScanIndex] || generateLkkbPageSvg(1);
    return (
      <div className="fixed inset-0 bg-[#E5E5E5] z-50 flex flex-col justify-between">
        <header className="bg-[#0D0D0D] text-white px-4 h-15 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setScanDocKey(null);
                setScannedPages([]);
                setScanReviewMode(false);
              }}
              className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
            >
              <X size={18} />
            </button>
            <h1 className="text-[16px] font-semibold">Scan Formulir</h1>
          </div>
          {!scanReviewMode && (
            <button
              type="button"
              onClick={() => setFlashEnabled((f) => !f)}
              className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
                flashEnabled
                  ? "bg-[#F5A623] text-white"
                  : "bg-white/15 text-white"
              }`}
            >
              <Zap size={16} />
            </button>
          )}
        </header>
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="relative w-full max-w-md bg-white rounded-md shadow-lg overflow-hidden">
            <img
              src={previewPage}
              alt={`Halaman ${activeScanIndex + 1}`}
              className="w-full h-auto object-contain"
            />
            {scanReviewMode && scannedPages.length > 0 && (
              <button
                type="button"
                onClick={() => handleDeleteScannedPage(activeScanIndex)}
                className="w-9 h-9 rounded-full bg-[#1C1C1C] text-white flex items-center justify-center cursor-pointer"
                style={{ position: "absolute", bottom: "12px", right: "12px" }}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        </div>
        <div className="bg-[#0D0D0D] text-white px-5 pt-4 pb-8">
          {scanReviewMode ? (
            <div className="max-w-md mx-auto grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setScannedPages([]);
                  setActiveScanIndex(0);
                  setScanReviewMode(false);
                }}
                className="h-[46px] rounded-xl border border-[#F5A623] text-[#F5A623] font-semibold cursor-pointer"
              >
                Hapus Pemindaian
              </button>
              <button
                type="button"
                onClick={handleSaveScannedPages}
                className="h-[46px] rounded-xl bg-[#F5A623] text-white font-semibold cursor-pointer"
              >
                Simpan
              </button>
            </div>
          ) : (
            <div className="max-w-md mx-auto flex items-center justify-center relative h-16">
              <button
                type="button"
                onClick={() => scanGalleryInputRef.current?.click()}
                className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
                style={{ position: "absolute", left: "12px" }}
              >
                <ImagePlus size={18} />
              </button>
              <button
                type="button"
                onClick={handleScanShutter}
                className="w-16 h-16 rounded-full border-2 border-white p-1 flex items-center justify-center cursor-pointer"
              >
                <span className="w-full h-full rounded-full bg-white block" />
              </button>
              <input
                ref={scanGalleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleScanGalleryPick}
                className="hidden"
              />
              {scannedPages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setScanReviewMode(true)}
                  className="w-10 h-14 rounded-full bg-[#F5A623] text-white flex items-center justify-center cursor-pointer"
                  style={{ position: "absolute", right: "12px" }}
                >
                  <ArrowRight size={18} />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (cameraTarget) {
    const isKtp = cameraTarget.key.includes("ktp");
    const canWatermarkCaptured =
      Boolean(capturedFile) && isWatermarkEligibleFile(capturedFile!);
    const displayPreview = watermarkPreview || capturedPreview;
    const geoNoticeText =
      watermarkGeoStatus === "denied"
        ? "Izin lokasi ditolak — hanya cap waktu yang ditambahkan."
        : watermarkGeoStatus === "timeout"
          ? "Lokasi timeout — hanya cap waktu yang ditambahkan."
          : watermarkGeoStatus === "unavailable"
            ? "Lokasi tidak tersedia — hanya cap waktu yang ditambahkan."
            : "";
    return (
      <div className="fixed inset-0 bg-[#6E6E6E] z-50 flex flex-col justify-between text-white">
        <header className="bg-[#0D0D0D] px-4 h-15 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setCameraTarget(null);
              setCapturedPreview(null);
              setCapturedFile(null);
              resetWatermarkState();
            }}
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-[16px] font-semibold">
            {isKtp ? "Foto E-KTP" : "Ambil Foto Dokumen"}
          </h1>
        </header>
        <div className="flex-1 flex flex-col items-center justify-center px-5 gap-2.5 overflow-y-auto py-4">
          {displayPreview ? (
            <>
              <div className="relative w-full max-w-md rounded-2xl overflow-hidden bg-black/40 border border-white/15">
                <img
                  src={displayPreview}
                  alt={cameraTarget.title}
                  className="w-full max-h-[64vh] object-contain mx-auto"
                />
                {watermarkProcessing && (
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center text-[12px] font-medium px-4 text-center">
                    Menambahkan cap waktu &amp; lokasi...
                  </div>
                )}
              </div>

              {canWatermarkCaptured && !watermarkProcessing && geoNoticeText && (
                <p className="w-full max-w-md text-[11px] text-white/85 text-center leading-snug">
                  {geoNoticeText}
                </p>
              )}
            </>
          ) : (
            <div className="w-full max-w-md h-56 rounded-2xl border-2 border-white/90 bg-white/10 flex flex-col items-center justify-center p-4 text-center">
              <Camera size={36} className="text-white/80 mb-2" />
              <p className="text-[12.5px]">{cameraTarget.title}</p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-3 inline-flex items-center gap-1.5 bg-black/45 text-white text-[11px] px-3 py-1.5 rounded-full cursor-pointer"
              >
                <ImagePlus size={13} />
                <span>Pilih dari Galeri</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          )}
        </div>
        <div className="bg-[#0D0D0D] px-6 pt-5 pb-9">
          {capturedPreview ? (
            <div className="max-w-md mx-auto flex items-center justify-between px-4">
              <button
                type="button"
                onClick={() => {
                  setCapturedPreview(null);
                  setCapturedFile(null);
                  resetWatermarkState();
                }}
                className="text-[15px] cursor-pointer"
              >
                Ambil Ulang
              </button>
              <button
                type="button"
                disabled={watermarkProcessing}
                onClick={handleSaveCamera}
                className="text-[15px] font-semibold cursor-pointer disabled:opacity-50"
              >
                {watermarkProcessing ? "Memproses..." : "Simpan"}
              </button>
            </div>
          ) : (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleShutter}
                className="w-16 h-16 rounded-full border-2 border-white p-1 flex items-center justify-center cursor-pointer"
              >
                <span className="w-full h-full rounded-full bg-white block" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (step === "claim_list") {
    const filteredClaims = claimList.filter((item) => {
      const matchTab = item.tab === activeTab;
      const matchStatus =
        statusFilter === "Semua" || item.claimStatus === statusFilter;
      const matchType =
        typeFilter === "Semua" || item.categoryLabel === typeFilter;
      return matchTab && matchStatus && matchType;
    });

    return (
      <div className="min-h-[calc(100dvh-64px)] bg-[#F7F7F7] flex flex-col pb-8">
        <div
          className="relative overflow-hidden text-white px-4 md:px-6 h-24 flex items-center"
          style={{
            background:
              "linear-gradient(90deg, #8B0D5B 0%, #B81462 55%, #D31B6C 100%)",
          }}
        >
          <div className="max-w-3xl w-full mx-auto flex items-center justify-between">
            <div>
              <h1 className="text-[20px] font-bold tracking-tight">
                Klaim Polis
              </h1>
              <button
                type="button"
                onClick={() => {
                  setSelectedPolicy(null);
                  setStep("select_policy");
                }}
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold bg-white/20 hover:bg-white/30 px-2.5 py-0.5 rounded-lg transition cursor-pointer"
              >
                <Plus size={12} />
                <span>Ajukan Klaim</span>
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white border-b border-gray-200">
          <div className="max-w-3xl mx-auto grid grid-cols-3 text-[13px] font-semibold">
            {(["diproses", "selesai", "batal"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`py-3.5 text-center border-b-2 transition cursor-pointer ${
                  activeTab === tab
                    ? "border-[#D81B60] text-[#D81B60]"
                    : "border-transparent text-gray-500"
                }`}
              >
                {tab === "diproses"
                  ? "Diproses"
                  : tab === "selesai"
                    ? "Selesai"
                    : "Batal"}
              </button>
            ))}
          </div>
        </div>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-3.5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <FilterDropdown
              value={statusFilter}
              onChange={setStatusFilter}
              ariaLabel="Filter Status"
              options={[
                { value: "Semua", label: "Status" },
                { value: "Pengajuan Klaim", label: "Pengajuan Klaim" },
                { value: "Revisi Dokumen", label: "Revisi Dokumen" },
                { value: "SPK Terbit", label: "SPK Terbit" },
                { value: "SKHP Terbit", label: "SKHP Terbit" },
                { value: "Sedang Diperbaiki", label: "Sedang Diperbaiki" },
                { value: "Proses Pembayaran", label: "Proses Pembayaran" },
              ]}
            />

            <FilterDropdown
              value={typeFilter}
              onChange={setTypeFilter}
              ariaLabel="Filter Tipe Asuransi"
              options={[
                { value: "Semua", label: "Semua Asuransi" },
                { value: "Asuransi Kendaraan", label: "Asuransi Kendaraan" },
                { value: "Asuransi Perjalanan", label: "Asuransi Perjalanan" },
                { value: "Asuransi Kecelakaan", label: "Asuransi Kecelakaan" },
              ]}
            />
          </div>

          {filteredClaims.length === 0 ? (
            <div className="py-16 text-center text-[13px] font-medium text-gray-400">
              Tidak ada klaim
            </div>
          ) : (
            filteredClaims.map((claim) => (
              <button
                key={claim.id}
                type="button"
                onClick={() => router.push("/klaim/status")}
                className="w-full bg-white hover:bg-gray-50/70 rounded-2xl p-4 shadow-2xs border border-gray-100 text-left transition cursor-pointer"
              >
                <span className="inline-block bg-[#FFF6E5] text-[#F5A623] text-[10.5px] font-semibold px-2.5 py-1 rounded-md mb-2.5">
                  {claim.categoryLabel}
                </span>
                <div className="flex items-center gap-3.5 pb-3 border-b border-gray-100">
                  <div className="w-14 h-11 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                    {claim.providerLogo ? (
                      <img
                        src={claim.providerLogo}
                        alt={claim.provider}
                        className="max-h-8 object-contain"
                      />
                    ) : (
                      <span className="text-[10.5px] font-extrabold text-[#0284C7]">
                        AS
                      </span>
                    )}
                  </div>
                  <div>
                    <h2 className="text-[14.5px] font-bold text-gray-900">
                      {claim.productName}
                    </h2>
                    <p className="text-[12px] text-gray-700 mt-0.5">
                      Periode Perlindungan :{" "}
                      <span className="font-bold">{claim.period}</span>
                    </p>
                  </div>
                </div>
                <div className="pt-3 flex items-end justify-between gap-4">
                  <div>
                    <span className="block text-[11px] text-gray-400">
                      Status Klaim
                    </span>
                    <span className="block text-[12.5px] font-semibold text-[#F5A623] mt-0.5">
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

  if (step === "select_policy" || !selectedPolicy) {
    return (
      <div className="min-h-[calc(100dvh-64px)] bg-[#F7F7F7] flex flex-col pb-6">
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-13 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep("claim_list")}
              className="p-1 -ml-1 text-gray-900 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">Klaim Polis</h1>
          </div>
        </header>
        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-3.5 space-y-2.5">
          <h2 className="text-[14px] font-bold text-gray-900 mb-1">
            Pilih Polis Aktif yang Ingin Diklaim
          </h2>
          {loadingPolicies ? (
            <div className="h-20 rounded-2xl bg-white animate-pulse" />
          ) : activePolicies.length === 0 ? (
            <div className="bg-white rounded-2xl p-6 text-center text-[13px] text-gray-500">
              Belum ada polis aktif.
            </div>
          ) : (
            activePolicies.map((pol) => (
              <button
                key={pol.id}
                type="button"
                onClick={() => handleSelectPolicyWithDetail(pol)}
                className="w-full bg-white hover:bg-gray-50 rounded-2xl p-3.5 border border-gray-100 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                    {pol.providerLogo ? (
                      <img
                        src={pol.providerLogo}
                        alt={pol.provider}
                        className="max-h-7 object-contain"
                      />
                    ) : (
                      <span className="text-[10.5px] font-extrabold text-[#0284C7]">
                        AS
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#2E7D32]">
                      {pol.status} • {pol.category}
                    </p>
                    <h3 className="text-[14px] font-bold text-gray-900 truncate">
                      {pol.productName}
                    </h3>
                    <p className="text-[11.5px] text-gray-500">
                      Premi {formatRupiah(pol.price)} • Berlaku s.d.{" "}
                      {pol.validUntil}
                    </p>
                  </div>
                </div>
                <ChevronRight size={18} className="text-gray-600 shrink-0" />
              </button>
            ))
          )}
        </div>
      </div>
    );
  }

  const isVehicleClaim = selectedPolicy.category === "Asuransi Kendaraan";
  const dbBenefits = (selectedPolicy.benefits || [])
    .map((b) => (b.risk || "").trim())
    .filter(Boolean);
  const benefitOptions =
    dbBenefits.length > 0
      ? dbBenefits
      : BENEFITS_BY_CATEGORY[selectedPolicy.category] || [];

  const warningNote = isVehicleClaim
    ? "Pengajuan Klaim harus sudah dilaporkan maksimal dalam waktu 5×24 jam setelah terjadinya kerugian."
    : "Pengajuan Klaim harus dilaporkan maksimal dalam waktu 30 (tiga puluh) hari kalender setelah tanggal terjadinya musibah";

  if (step === "select_benefit") {
    const isPolicyClaimLocked = Boolean(
      selectedPolicy?.claimEligibility?.hasCompletedFinal ||
        selectedPolicy?.claimEligibility?.canClaim === false
    );
    const isMedicalBenefitBlocked = (benefitLabel: string) => {
      if (!selectedPolicy?.claimEligibility?.medicalBlocked) return false;
      const lower = benefitLabel.toLowerCase();
      return (
        lower.includes("biaya perawatan") ||
        lower.includes("pengobatan") ||
        lower.includes("perawatan medis")
      );
    };

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-32">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-20">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-13 flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  policyIdParam ? router.back() : setStep("select_policy")
                }
                className="p-1 -ml-1 text-gray-900 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Pilih Jenis Klaim
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4">
            {isPolicyClaimLocked && (
              <div className="mb-4 rounded-2xl bg-[#FFF5F5] border border-[#FECACA] px-4 py-3.5 text-[12.5px] text-[#991B1B] space-y-1">
                <p className="font-bold">Polis Sudah Tidak Dapat Diklaim</p>
                <p className="leading-relaxed">
                  {selectedPolicy?.claimEligibility?.blockedReason ||
                    "Klaim manfaat final pada polis ini telah selesai sehingga pengajuan klaim baru tidak diperbolehkan."}
                </p>
              </div>
            )}

            <h2 className="text-[14px] font-medium text-gray-900 mb-3">
              {isVehicleClaim
                ? "Pilih jenis kerugian yang dialami kendaraan Anda"
                : "Klaim mana yang ingin Anda ajukan ?"}
            </h2>

            <div className="space-y-2.5">
              {benefitOptions.map((benefit) => {
                const isSelected = selectedBenefit === benefit;
                const isOptionDisabled =
                  isPolicyClaimLocked || isMedicalBenefitBlocked(benefit);
                return (
                  <button
                    key={benefit}
                    type="button"
                    disabled={isOptionDisabled}
                    onClick={() => {
                      if (isOptionDisabled) return;
                      setSelectedBenefit(benefit);
                      setDbDocsList(null);
                      setLossCause("");
                      setOtherImpacts([]);
                      setReplacementMethod("");
                      setUploadedDocs({});
                      setUploadedDocKeys({});
                      setLkkbFileNames({});
                      setSelectedRadioOptions({});
                      setAgreed(false);
                    }}
                    className={`w-full rounded-2xl px-4 py-3.5 text-left flex items-center gap-3 transition ${
                      isOptionDisabled
                        ? "bg-gray-100 border border-gray-200 text-gray-400 cursor-not-allowed opacity-75"
                        : isSelected
                        ? "bg-white border border-[#F5A623] shadow-2xs cursor-pointer"
                        : "bg-white border border-gray-100 shadow-2xs cursor-pointer"
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${isSelected && !isOptionDisabled ? "border-[#F5A623]" : "border-gray-300"}`}
                    >
                      {isSelected && !isOptionDisabled && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span
                        className={`block text-[12.5px] font-medium leading-snug ${isOptionDisabled ? "text-gray-500" : "text-gray-900"}`}
                      >
                        {benefit}
                      </span>
                      {!isPolicyClaimLocked && isMedicalBenefitBlocked(benefit) && (
                        <span className="block text-[11px] text-[#B45309] mt-0.5">
                          Sudah pernah diklaim (aturan maksimal 1x klaim per polis)
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 md:px-6 py-4 z-30">
          <div className="max-w-3xl mx-auto space-y-3.5">
            <div className="flex items-start gap-2.5">
              <span className="w-4.5 h-4.5 rounded-full bg-[#B71C1C] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                i
              </span>
              <p className="text-[11.5px] text-gray-800 leading-snug">
                {warningNote}
              </p>
            </div>
            <button
              type="button"
              disabled={!selectedBenefit}
              onClick={() =>
                setStep(isVehicleLossInfoFlow ? "loss_info" : "required_docs")
              }
              className={`w-full h-[46px] rounded-xl font-semibold text-[14px] text-white transition cursor-pointer ${
                selectedBenefit
                  ? "bg-[#F5A623] hover:bg-[#e59819]"
                  : "bg-[#D6D6D6] cursor-not-allowed"
              }`}
            >
              Lanjutkan Klaim
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === "loss_info") {
    const canChooseMethod = lossCause !== "" && otherImpacts.length > 0;
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-32">
        <div>
          <header className="bg-white border-b border-gray-100">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-13 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStep("select_benefit")}
                className="p-1 -ml-1 text-gray-900 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Informasi Kerugian
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3.5">
            <div className="bg-white rounded-2xl p-4 border border-gray-100">
              <h3 className="text-[13.5px] font-bold text-gray-900 mb-3">
                Penyebab Utama Kerugian<span className="text-[#D32F2F]">*</span>
              </h3>
              <div className="space-y-3">
                {LOSS_CAUSES.map((cause) => (
                  <button
                    key={cause}
                    type="button"
                    onClick={() => setLossCause(cause)}
                    className="w-full flex items-center gap-3 text-left cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${lossCause === cause ? "border-[#F5A623]" : "border-gray-300"}`}
                    >
                      {lossCause === cause && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                      )}
                    </span>
                    <span className="text-[13px] text-gray-900">{cause}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-4 border border-gray-100">
              <h3 className="text-[13.5px] font-bold text-gray-900 mb-3">
                Dampak Kerugian Lainnya<span className="text-[#D32F2F]">*</span>
              </h3>
              <div className="space-y-3">
                {OTHER_IMPACTS.map((impact) => {
                  const isChecked = otherImpacts.includes(impact);
                  return (
                    <button
                      key={impact}
                      type="button"
                      onClick={() => toggleOtherImpact(impact)}
                      className="w-full flex items-center gap-3 text-left cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center border ${isChecked ? "bg-[#F5A623] border-[#F5A623] text-white" : "bg-white border-gray-300"}`}
                      >
                        {isChecked && <Check size={13} strokeWidth={3} />}
                      </span>
                      <span className="text-[13px] text-gray-900">
                        {impact}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 md:px-6 py-4 z-30">
          <div className="max-w-3xl mx-auto">
            <button
              type="button"
              disabled={!canChooseMethod}
              onClick={() => setShowReplacementSheet(true)}
              className={`w-full h-[46px] rounded-xl font-semibold text-[14px] text-white ${canChooseMethod ? "bg-[#F5A623] cursor-pointer" : "bg-[#D6D6D6] cursor-not-allowed"}`}
            >
              Pilih Metode Penggantian
            </button>
          </div>
        </div>

        {showReplacementSheet && (
          <div className="fixed inset-0 bg-black/55 z-50 flex items-end md:items-center justify-center">
            <div className="w-full max-w-md bg-white rounded-t-3xl md:rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[15.5px] font-bold text-gray-900">
                  Pilih Metode Penggantian
                </h3>
                <button
                  type="button"
                  onClick={() => setShowReplacementSheet(false)}
                  className="p-1 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <div className="space-y-2.5">
                {REPLACEMENT_METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setReplacementMethod(m.id);
                      setShowReplacementSheet(false);
                      setStep("required_docs");
                    }}
                    className="w-full rounded-2xl p-3.5 text-left flex items-center justify-between gap-3 bg-white hover:bg-gray-50 border border-gray-200 cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-xl bg-[#FFF4E0] text-[#F5A623] flex items-center justify-center">
                        {m.icon === "wrench" && <Wrench size={18} />}
                        {m.icon === "receipt" && <Receipt size={18} />}
                        {m.icon === "total" && <ClipboardCheck size={18} />}
                      </span>
                      <div>
                        <p className="text-[13.5px] font-bold text-gray-900">
                          {m.title}
                        </p>
                        <p className="text-[11.5px] text-gray-500">
                          {m.subtitle}
                        </p>
                      </div>
                    </div>
                    <ChevronRight size={18} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const requiredDocsList =
    dbDocsList && dbDocsList.length > 0
      ? dbDocsList
      : getFallbackDocsForBenefit(selectedPolicy.category);
  const formDocsList = requiredDocsList.filter(
    (d) => d.inputType === "file_upload",
  );

  if (step === "required_docs") {
    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-32">
        <div>
          <header className="bg-white border-b border-gray-100">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-13 flex items-center gap-3">
              <button
                type="button"
                onClick={() =>
                  setStep(
                    isVehicleLossInfoFlow ? "loss_info" : "select_benefit",
                  )
                }
                className="p-1 -ml-1 text-gray-900 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Dokumen Pengajuan Klaim
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-3.5 space-y-3">
            <div className="bg-white rounded-2xl p-3.5 shadow-2xs border border-gray-100 flex items-center gap-3">
              <div className="w-12 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center p-1.5 shrink-0">
                {selectedPolicy.providerLogo ? (
                  <img
                    src={selectedPolicy.providerLogo}
                    alt={selectedPolicy.provider}
                    className="max-h-7 object-contain"
                  />
                ) : (
                  <span className="text-[10.5px] font-extrabold text-[#0284C7]">
                    AS
                  </span>
                )}
              </div>
              <div>
                <p className="text-[11px] text-gray-400">Jenis Klaim</p>
                <p className="text-[12.5px] font-semibold text-gray-900">
                  {selectedBenefit}
                </p>
              </div>
            </div>

            <p className="text-[12px] text-gray-800 leading-snug">
              Untuk melanjutkan proses klaim Anda harus mengunggah
              dokumen-dokumen berikut :
            </p>

            <div>
              <h2 className="text-[13px] font-bold text-gray-900 mb-1.5">
                Dokumen Wajib
              </h2>
              <ol className="list-decimal pl-5 space-y-1.5 text-[12px] text-gray-800 leading-snug">
                {requiredDocsList
                  .filter((d) => d.inputType !== "file_upload")
                  .map((doc) => (
                    <li key={doc.key}>
                      {doc.isRadioGroup ? (
                        <>
                          <span>{doc.title} (pilih salah satu)</span>
                          <ul className="list-disc pl-4 mt-1 space-y-1 text-[11.5px] text-gray-700 leading-snug">
                            {doc.radioOptions?.map((opt, idx) => (
                              <li key={opt}>
                                {opt}
                                {idx < (doc.radioOptions?.length || 0) - 1
                                  ? ", atau"
                                  : ""}
                              </li>
                            ))}
                          </ul>
                        </>
                      ) : (
                        <span>{doc.title}</span>
                      )}
                    </li>
                  ))}
              </ol>
            </div>

            {formDocsList.length > 0 && (
              <div className="pt-1 space-y-3">
                <h2 className="text-[13px] font-bold text-gray-900">
                  Formulir
                </h2>
                {formDocsList.map((formDoc) => (
                  <div
                    key={formDoc.key}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="text-[12.5px] text-gray-800 flex items-center gap-2">
                      <FileText size={15} className="text-gray-600 shrink-0" />
                      {formDoc.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDownloadTemplate(formDoc.title)}
                      className="h-[36px] px-3.5 rounded-lg bg-white border border-[#F5A623] text-[#F5A623] font-semibold text-[12px] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{formDoc.templateLabel || "Unduh Formulir"}</span>
                      <Download size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 md:px-6 py-4 z-30">
          <div className="max-w-3xl mx-auto space-y-3.5">
            <div className="flex items-start gap-2.5">
              <span className="w-4.5 h-4.5 rounded-full bg-[#B71C1C] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                i
              </span>
              <p className="text-[11.5px] text-gray-800 leading-snug">
                {warningNote}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep("upload_docs")}
              className="w-full h-[46px] rounded-xl bg-[#F5A623] text-white font-semibold text-[14px] cursor-pointer"
            >
              Mulai Unggah Dokumen
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (step === "upload_docs") {
    const isAllDocsUploaded = requiredDocsList.every((doc) => {
      if (doc.inputType === "file_upload")
        return Boolean(lkkbFileNames[doc.key] || uploadedDocs[doc.key]);
      if (doc.isRadioGroup)
        return Boolean(selectedRadioOptions[doc.key] && uploadedDocs[doc.key]);
      return Boolean(uploadedDocs[doc.key]);
    });
    const isFormComplete = isAllDocsUploaded && agreed && !uploadingDocKey;

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-28">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-13 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStep("required_docs")}
                className="p-1 -ml-1 text-gray-900 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Unggah Dokumen
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-3.5 space-y-3">
            {requiredDocsList.map((doc) => {
              const cardTitle = doc.uploadTitle || doc.title;
              if (doc.inputType === "file_upload") {
                const isUploaded = Boolean(
                  lkkbFileNames[doc.key] || uploadedDocs[doc.key],
                );
                return (
                  <div
                    key={doc.key}
                    className="bg-white rounded-2xl p-4 border border-gray-100"
                  >
                    <h3 className="text-[13.5px] font-semibold text-gray-900 mb-3">
                      {cardTitle}
                    </h3>
                    {isUploaded ? (
                      <div className="w-full h-[50px] rounded-xl bg-[#E8F5E9] border border-[#A5D6A7] px-4 flex items-center justify-between text-[#2E7D32] text-[12.5px] font-medium">
                        <span>
                          {uploadingDocKey === doc.key
                            ? "Mengunggah ke penyimpanan..."
                            : "File Terunggah"}
                        </span>
                        <Check size={16} />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowLkkbSheet(doc.key)}
                        className="w-full h-[50px] rounded-xl bg-[#FFF6E5] border border-[#F5A623]/40 px-4 flex items-center justify-between text-[#F5A623] cursor-pointer"
                      >
                        <span className="text-[12.5px] font-medium">
                          Unggah File
                        </span>
                        <CloudUpload size={16} />
                      </button>
                    )}
                  </div>
                );
              }

              if (doc.isRadioGroup) {
                const selectedOpt = selectedRadioOptions[doc.key] || "";
                const preview = uploadedDocs[doc.key];
                return (
                  <div
                    key={doc.key}
                    className="bg-white rounded-2xl p-4 border border-gray-100 space-y-2.5"
                  >
                    <h3 className="text-[13.5px] font-semibold text-gray-900">
                      {cardTitle}
                    </h3>
                    {doc.radioOptions?.map((opt) => {
                      const isSelected = selectedOpt === opt;
                      return (
                        <div
                          key={opt}
                          onClick={() =>
                            setSelectedRadioOptions((prev) => ({
                              ...prev,
                              [doc.key]: opt,
                            }))
                          }
                          className={`rounded-xl p-3 cursor-pointer ${isSelected ? "bg-[#FFF6E5] border border-[#F5A623]" : "bg-[#F8F8F8]"}`}
                        >
                          <p className="text-[12px] text-gray-800">{opt}</p>
                          {isSelected && (
                            <div
                              className="mt-2.5"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {preview ? (
                                <div className="space-y-1">
                                  <img
                                    src={preview}
                                    alt={opt}
                                    onClick={() => setLightboxImage(preview)}
                                    className="w-28 h-20 object-cover rounded-xl cursor-pointer"
                                  />
                                  {uploadingDocKey === doc.key && (
                                    <p className="text-[11px] text-[#F5A623]">
                                      Mengunggah ke MinIO...
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => openCamera(doc.key, opt)}
                                  className="w-full h-[44px] rounded-xl bg-white border border-[#F5A623]/50 px-3.5 flex items-center justify-between text-[#F5A623] cursor-pointer"
                                >
                                  <span className="text-[12px]">
                                    Ambil Gambar
                                  </span>
                                  <Camera size={15} />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              }

              return (
                <CompactDocUploadCard
                  key={doc.key}
                  title={cardTitle}
                  subtitle={
                    uploadingDocKey === doc.key
                      ? "Mengunggah ke MinIO..."
                      : doc.subtitle
                  }
                  preview={uploadedDocs[doc.key]}
                  onUploadClick={() => openCamera(doc.key, cardTitle)}
                  onPreviewClick={() =>
                    uploadedDocs[doc.key] &&
                    setLightboxImage(uploadedDocs[doc.key])
                  }
                  onRemoveClick={() => {
                    setUploadedDocs((prev) => {
                      const next = { ...prev };
                      delete next[doc.key];
                      return next;
                    });
                    setUploadedDocKeys((prev) => {
                      const next = { ...prev };
                      delete next[doc.key];
                      return next;
                    });
                  }}
                />
              );
            })}

            <label
              onClick={() => setAgreed((p) => !p)}
              className="bg-white rounded-2xl p-4 border border-gray-100 flex items-start gap-3 cursor-pointer"
            >
              <span
                className={`w-5 h-5 mt-0.5 rounded flex items-center justify-center border ${agreed ? "bg-[#F5A623] border-[#F5A623] text-white" : "border-gray-300"}`}
              >
                {agreed && <Check size={13} strokeWidth={3} />}
              </span>
              <span className="text-[12px] text-gray-800 leading-relaxed">
                Saya menyatakan bahwa seluruh data dan dokumen yang saya unggah
                adalah benar, lengkap, dan sesuai dengan kondisi sebenarnya.
              </span>
            </label>
          </div>
        </div>

        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 md:px-6 py-4 z-30">
          <div className="max-w-3xl mx-auto">
            <button
              type="button"
              disabled={!isFormComplete}
              onClick={() =>
                isVehicleInspectionFlow
                  ? router.push(
                      `/asuransi/kendaraan/veh-001/beli/inspeksi?mode=klaim`,
                    )
                  : setShowDocConfirmModal(true)
              }
              className={`w-full h-[46px] rounded-xl font-semibold text-[14px] text-white ${isFormComplete ? "bg-[#F5A623] cursor-pointer" : "bg-[#D6D6D6] cursor-not-allowed"}`}
            >
              {isVehicleInspectionFlow
                ? "Lanjut Inspeksi Kendaraan"
                : "Lanjutkan"}
            </button>
          </div>
        </div>

        {showLkkbSheet && (
          <div className="fixed inset-0 bg-black/55 z-50 flex items-end md:items-center justify-center">
            <div className="w-full max-w-md bg-white rounded-t-3xl md:rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[15.5px] font-bold text-gray-900">
                  Unggah Formulir
                </h3>
                <button
                  type="button"
                  onClick={() => setShowLkkbSheet(null)}
                  className="p-1 cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const targetKey = showLkkbSheet;
                  setShowLkkbSheet(null);
                  openScanFormulir(targetKey);
                }}
                className="w-full rounded-2xl p-3.5 text-left flex items-center justify-between border border-[#F5A623] cursor-pointer"
              >
                <span className="text-[13.5px] font-bold text-gray-900">
                  Scan Dokumen
                </span>
                <ChevronRight size={18} />
              </button>
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="w-full rounded-2xl p-3.5 text-left flex items-center justify-between border border-gray-200 cursor-pointer"
              >
                <span className="text-[13.5px] font-bold text-gray-900">
                  Pilih File PDF
                </span>
                <ChevronRight size={18} />
              </button>
              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={handlePdfSelect}
                className="hidden"
              />
            </div>
          </div>
        )}

        {lightboxImage && (
          <div className="fixed inset-0 bg-black/65 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-sm">
              <div className="flex justify-end mb-2">
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  className="w-9 h-9 rounded-full bg-white flex items-center justify-center cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
              <img
                src={lightboxImage}
                alt="Pratinjau"
                className="w-full max-h-[75vh] object-contain rounded-xl bg-black/80"
              />
            </div>
          </div>
        )}

        {showDocConfirmModal && (
          <div className="fixed inset-0 bg-black/30 z-50 flex items-center justify-center px-5">
            <div className="w-full max-w-[320px] bg-white rounded-[20px] px-5 pt-8 pb-7 text-center shadow-xl">
              {/* Icon Informasi */}
              <div
                className="mx-auto w-[58px] h-[58px] rounded-full p-[3px] flex items-center justify-center"
                style={{
                  background:
                    "linear-gradient(135deg, #F5A623 0%, #E94B72 100%)",
                }}
              >
                <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
                  <span
                    className="text-[38px] font-bold leading-none"
                    style={{
                      background:
                        "linear-gradient(135deg, #F5A623 0%, #E94B72 100%)",
                      WebkitBackgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                    }}
                  >
                    i
                  </span>
                </div>
              </div>

              {/* Judul */}
              <h3 className="text-[17px] font-bold text-gray-900 mt-7 mb-3">
                Konfirmasi
              </h3>

              {/* Deskripsi */}
              <div className="text-[14px] text-gray-800 leading-[1.4]">
                <p>
                  Sebelum melanjutkan, pastikan data yang diunggah sudah benar.
                </p>

                <p className="mt-4">Lanjut atur penerima santunan?</p>
              </div>

              {/* Tombol */}
              <div className="grid grid-cols-2 gap-3 mt-7">
                <button
                  type="button"
                  onClick={() => setShowDocConfirmModal(false)}
                  className="h-[42px] rounded-xl bg-[#FFF4E0] text-[#F5A623] font-semibold text-[14px] cursor-pointer"
                >
                  Kembali
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowDocConfirmModal(false);
                    setStep("beneficiary");
                  }}
                  className="h-[42px] rounded-xl bg-[#F5A623] text-white font-semibold text-[14px] cursor-pointer"
                >
                  Lanjut
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (step === "beneficiary") {
    const isBeneficiaryReady =
      recipientType === "Tertanggung" ||
      (recipientType === "Ahli Waris" &&
        (useExistingHeir === "yes" ||
          (useExistingHeir === "change" &&
            customHeirName.trim() !== "" &&
            customHeirRelation !== "")));

    return (
      <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-28">
        <div>
          <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
            <div className="max-w-3xl mx-auto px-4 md:px-6 h-13 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setStep("upload_docs")}
                className="p-1 -ml-1 text-gray-900 cursor-pointer"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="text-[16px] font-bold text-gray-900">
                Data Penerima Santunan
              </h1>
            </div>
          </header>

          <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-3">
            <div className="bg-white rounded-2xl p-4 border border-gray-100">
              <p className="text-[13px] font-medium text-gray-900 mb-3">
                Siapa yang akan menjadi penerima santunan?
              </p>
              <div className="flex items-center gap-8">
                {(["Tertanggung", "Ahli Waris"] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setRecipientType(opt);
                      if (opt === "Ahli Waris" && !useExistingHeir)
                        setUseExistingHeir("yes");
                    }}
                    className="flex items-center gap-2.5 cursor-pointer"
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${recipientType === opt ? "border-[#F5A623]" : "border-gray-300"}`}
                    >
                      {recipientType === opt && (
                        <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                      )}
                    </span>
                    <span className="text-[13.5px] text-gray-900">{opt}</span>
                  </button>
                ))}
              </div>
            </div>

            {recipientType === "Tertanggung" && (
              <div className="bg-white rounded-2xl p-4 border border-gray-100 flex justify-between text-[12.5px]">
                <span className="text-gray-500">Nama Lengkap</span>
                <span className="font-semibold text-gray-900">
                  {insuredName}
                </span>
              </div>
            )}

            {recipientType === "Ahli Waris" && (
              <>
                <div className="bg-white rounded-2xl p-4 border border-gray-100 space-y-2 text-[12.5px]">
                  <h3 className="text-[13px] font-bold text-gray-900 mb-1">
                    Informasi Ahli Waris
                  </h3>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Nama Lengkap</span>
                    <span className="font-semibold text-gray-900">
                      {existingHeirName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">
                      Hubungan dengan Tertanggung
                    </span>
                    <span className="font-semibold text-gray-900">
                      {existingHeirRelation}
                    </span>
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-gray-100">
                  <p className="text-[13px] font-medium text-gray-900 mb-3">
                    Gunakan Ahli Waris ini?
                  </p>
                  <div className="flex items-center gap-8">
                    <button
                      type="button"
                      onClick={() => setUseExistingHeir("yes")}
                      className="flex items-center gap-2.5 cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                          useExistingHeir === "yes"
                            ? "border-[#F5A623]"
                            : "border-gray-300"
                        }`}
                      >
                        {useExistingHeir === "yes" && (
                          <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                        )}
                      </span>
                      <span className="text-[13.5px] text-gray-900">Ya</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setUseExistingHeir("change")}
                      className="flex items-center gap-2.5 cursor-pointer"
                    >
                      <span
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                          useExistingHeir === "change"
                            ? "border-[#F5A623]"
                            : "border-gray-300"
                        }`}
                      >
                        {useExistingHeir === "change" && (
                          <span className="w-2.5 h-2.5 rounded-full bg-[#F5A623]" />
                        )}
                      </span>
                      <span className="text-[13.5px] text-gray-900">
                        Ganti Ahli Waris
                      </span>
                    </button>
                  </div>
                </div>

                {useExistingHeir === "change" && (
                  <div className="space-y-3 pt-1">
                    <h3 className="text-[13.5px] font-semibold text-gray-900">
                      Data Ahli Waris lain
                    </h3>
                    <FloatingInput
                      label="Nama Ahli Waris"
                      value={customHeirName}
                      onChange={setCustomHeirName}
                      required
                    />
                    <FloatingSelectField
                      label="Hubungan dengan Tertanggung"
                      value={customHeirRelation}
                      options={HEIR_RELATION_OPTIONS}
                      onChange={setCustomHeirRelation}
                      required
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 md:px-6 py-4 z-30">
          <div className="max-w-3xl mx-auto">
            <button
              type="button"
              disabled={!isBeneficiaryReady}
              onClick={() => setStep("bank_account")}
              className={`w-full h-[46px] rounded-xl font-semibold text-[14px] text-white ${isBeneficiaryReady ? "bg-[#F5A623] cursor-pointer" : "bg-[#D6D6D6] cursor-not-allowed"}`}
            >
              Masukkan Data Rekening
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isBankReady = bankName !== "" && accountNumber.trim().length >= 6;

  return (
    <div className="min-h-dvh bg-[#F7F7F7] flex flex-col justify-between pb-28">
      <div>
        <header className="bg-white border-b border-gray-100 sticky top-0 z-30">
          <div className="max-w-3xl mx-auto px-4 md:px-6 h-13 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep("beneficiary")}
              className="p-1 -ml-1 text-gray-900 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>
            <h1 className="text-[16px] font-bold text-gray-900">
              Masukkan Data Rekening
            </h1>
          </div>
        </header>

        <div className="max-w-3xl w-full mx-auto px-4 md:px-6 pt-4 space-y-4">
          <div className="bg-white rounded-2xl p-4 border border-gray-100 space-y-3 text-[12.5px]">
            <h2 className="text-[13.5px] font-bold text-gray-900">
              Informasi Penerima Santunan
            </h2>
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-4">
                <span className="text-gray-500">Penerima Santunan</span>
                <span className="font-semibold text-gray-900 text-right">
                  {recipientType || "-"}
                </span>
              </div>
              <div className="flex items-start justify-between gap-4">
                <span className="text-gray-500">Nama Lengkap</span>
                <span className="font-semibold text-gray-900 text-right">
                  {beneficiaryDisplayName || "-"}
                </span>
              </div>
              {recipientType === "Ahli Waris" && beneficiaryRelation && (
                <div className="flex items-start justify-between gap-4">
                  <span className="text-gray-500">
                    Hubungan dengan Tertanggung
                  </span>
                  <span className="font-semibold text-gray-900 text-right">
                    {beneficiaryRelation}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-[13.5px] font-bold text-gray-900 px-0.5">
              Nomor Rekening
            </h2>
            <FloatingSelectField
              label="Nama Bank"
              value={bankName}
              options={BANK_OPTIONS}
              onChange={setBankName}
              required
            />
            <FloatingInput
              label="Nomor Rekening"
              inputMode="numeric"
              value={accountNumber}
              onChange={(v) => setAccountNumber(v.replace(/\D/g, ""))}
              required
            />
            <div className="flex items-start gap-2.5 pt-0.5 px-0.5">
              <span className="w-[18px] h-[18px] rounded-full bg-[#B71C1C] text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                i
              </span>
              <p className="text-[12px] italic text-gray-800 leading-snug">
                Pastikan rekening yang dimasukkan merupakan rekening dari{" "}
                {recipientType || "penerima santunan"} diatas.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 md:px-6 py-4 z-30">
        <div className="max-w-3xl mx-auto">
          <button
            type="button"
            disabled={!isBankReady}
            onClick={() => setBankModalState("confirm")}
            className={`w-full h-[46px] rounded-xl font-semibold text-[14px] text-white ${isBankReady ? "bg-[#F5A623] cursor-pointer" : "bg-[#D6D6D6] cursor-not-allowed"}`}
          >
            Simpan Data Rekening
          </button>
        </div>
      </div>

      {bankModalState === "confirm" && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[330px] bg-white rounded-3xl px-6 pt-8 pb-6 text-center shadow-xl">
            <div
              className="mx-auto w-[60px] h-[60px] rounded-full p-[3px] flex items-center justify-center mb-5"
              style={{
                background:
                  "linear-gradient(135deg, #F5A623 0%, #E94B72 100%)",
              }}
            >
              <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
                <span
                  className="text-[36px] font-bold leading-none"
                  style={{
                    background:
                      "linear-gradient(135deg, #F5A623 0%, #E94B72 100%)",
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                  }}
                >
                  i
                </span>
              </div>
            </div>
            <h3 className="text-[16.5px] font-bold text-gray-900 mb-2.5">
              Konfirmasi
            </h3>
            <p className="text-[12.5px] text-gray-800 leading-relaxed">
              Pastikan data rekening penerima santunan sudah benar.
            </p>
            <p className="text-[12.5px] text-gray-800 leading-relaxed mt-3 mb-6">
              Lanjut kirim Pengajuan Klaim?
            </p>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setBankModalState("none")}
                className="h-[42px] rounded-xl bg-[#FFF4E0] text-[#F5A623] font-semibold text-[13.5px] cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitClaimToDb}
                className="h-[42px] rounded-xl bg-[#F5A623] text-white font-semibold text-[13.5px] cursor-pointer disabled:opacity-60"
              >
                {submitting ? "Mengirim..." : "Kirim"}
              </button>
            </div>
          </div>
        </div>
      )}

      {bankModalState === "success" && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-5">
          <div className="w-full max-w-[330px] bg-white rounded-3xl px-6 pt-8 pb-6 text-center shadow-xl">
            <div
              className="mx-auto w-[60px] h-[60px] rounded-full p-[3px] flex items-center justify-center mb-5"
              style={{
                background:
                  "linear-gradient(135deg, #F5A623 0%, #E94B72 100%)",
              }}
            >
              <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
                <Check size={30} strokeWidth={3} className="text-[#E94B72]" />
              </div>
            </div>
            <h3 className="text-[16.5px] font-bold text-gray-900 mb-2.5">
              Pengajuan Klaim Terkirim
            </h3>
            <p className="text-[12.5px] text-gray-800 leading-relaxed">
              Mohon untuk segera mengirimkan Dokumen Asli ke alamat kantor{" "}
              {selectedPolicy?.provider || "provider asuransi"} :
            </p>
            {selectedPolicy?.providerContact?.address?.trim() ? (
              <p className="text-[12.5px] font-bold text-gray-900 leading-relaxed mt-2">
                {selectedPolicy.providerContact.address.trim()}
              </p>
            ) : (
              <p className="text-[12px] text-gray-600 leading-relaxed mt-2">
                Silakan hubungi kantor{" "}
                {selectedPolicy?.provider || "provider asuransi"} untuk
                konfirmasi alamat pengiriman dokumen asli.
              </p>
            )}
            <button
              type="button"
              onClick={() => router.push("/klaim/status")}
              className="mt-6 px-6 h-[42px] rounded-xl bg-[#FFF4E0] text-[#F5A623] font-semibold text-[13.5px] cursor-pointer"
            >
              Lihat Klaim Saya
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CompactDocUploadCard({
  title,
  subtitle,
  preview,
  onUploadClick,
  onPreviewClick,
  onRemoveClick,
}: {
  title: string;
  subtitle?: string;
  preview?: string;
  onUploadClick: () => void;
  onPreviewClick: () => void;
  onRemoveClick: () => void;
}) {
  return (
    <div className="bg-white rounded-2xl p-4 shadow-2xs border border-gray-100">
      <h3 className="text-[13.5px] font-semibold text-gray-900 leading-snug">
        {title}
      </h3>
      {subtitle && (
        <p className="text-[11px] text-gray-400 mt-1 leading-relaxed">
          {subtitle}
        </p>
      )}
      <div className="mt-3">
        {preview ? (
          <div className="relative inline-block">
            <img
              src={preview}
              alt={title}
              onClick={onPreviewClick}
              className="w-28 h-20 object-cover rounded-xl border border-gray-200 cursor-pointer"
            />
            <button
              type="button"
              onClick={onRemoveClick}
              className="w-5 h-5 rounded-full bg-[#FCEBF3] text-[#D81B60] flex items-center justify-center shadow-2xs cursor-pointer"
              style={{ position: "absolute", top: "-6px", right: "-6px" }}
            >
              <X size={11} strokeWidth={2.5} />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onUploadClick}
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
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  required?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  const showFloatingLabel = focused || value.length > 0;
  return (
    <div className="relative bg-white rounded-xl px-4 h-[54px] border border-gray-200 focus-within:border-[#D81B60] flex flex-col justify-center">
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
        className={`w-full text-[13.5px] font-medium text-gray-900 focus:outline-none bg-transparent ${!showFloatingLabel ? "absolute inset-0 px-4 opacity-0" : ""}`}
      />
    </div>
  );
}

function FloatingSelectField({
  label,
  value,
  options,
  onChange,
  required = false,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (val: string) => void;
  required?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      )
        setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full text-left bg-white rounded-xl px-4 h-[54px] border flex items-center justify-between cursor-pointer ${
          isOpen
            ? "border-[#D81B60] ring-2 ring-[#D81B60]/15"
            : "border-gray-200"
        }`}
      >
        <span className="text-[13.5px] text-gray-800">
          {value || `${label}${required ? "*" : ""}`}
        </span>
        <ChevronDown size={18} />
      </button>
      {isOpen && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white rounded-xl shadow-lg border border-gray-100 py-1.5 z-40">
          {options.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                onChange(opt);
                setIsOpen(false);
              }}
              className="w-full px-4 py-2.5 text-left text-[13px] hover:bg-gray-50 cursor-pointer"
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function KlaimPolisPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#F7F7F7]" />}>
      <KlaimPolisContent />
    </Suspense>
  );
}