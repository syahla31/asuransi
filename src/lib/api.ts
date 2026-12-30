const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'
).replace(/\/+$/, '');
const TOKEN_KEY = 'sp_participant_token';
const USER_KEY = 'sp_participant_user';
const LAST_ACTIVITY_KEY = 'sp_participant_last_activity';
export const PARTICIPANT_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ACTIVITY_WRITE_THROTTLE_MS = 30 * 1000;
let lastActivityWriteAt = 0;
export const AUTH_EXPIRED_EVENT = 'sp:participant-auth-expired';

export class UnauthorizedError extends Error {
  status = 401;
  constructor(message = 'Sesi Anda telah berakhir. Silakan masuk kembali.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

export function sanitizeRedirectPath(raw: string | null | undefined): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '/';
  if (!cleaned.startsWith('/') || cleaned.startsWith('//')) return '/';
  if (cleaned.startsWith('/login') || cleaned.startsWith('/register')) {
    return '/';
  }
  return cleaned;
}

export function buildLoginRedirectUrl(
  targetPath?: string,
  reason?: 'idle' | 'session_expired'
): string {
  const params = new URLSearchParams();
  const safePath = sanitizeRedirectPath(targetPath);
  if (safePath && safePath !== '/') {
    params.set('redirect', safePath);
  }
  if (reason) {
    params.set('reason', reason);
  }
  const qs = params.toString();
  return qs ? `/login?${qs}` : '/login';
}

export function notifyParticipantUnauthorized(
  reason: 'idle' | 'session_expired' = 'session_expired',
  requestToken?: string | null
) {
  if (typeof window === 'undefined') return;
  const currentToken = localStorage.getItem(TOKEN_KEY);

  // Abaikan 401 dari request lama yang tidak memakai token aktif saat ini
  // (mencegah race condition saat login ulang atau pindah menu).
  if (requestToken !== undefined) {
    if (!requestToken || !currentToken || requestToken !== currentToken) {
      return;
    }
  } else if (!currentToken) {
    return;
  }

  clearParticipantSession();
  window.dispatchEvent(
    new CustomEvent(AUTH_EXPIRED_EVENT, { detail: { reason } })
  );
}

function isAuthEndpoint(path: string): boolean {
  return (
    path.startsWith('/api/v1/auth/login') ||
    path.startsWith('/api/v1/auth/register') ||
    path.startsWith('/api/v1/auth/verify-otp') ||
    path.startsWith('/api/v1/auth/resend-otp') ||
    path.startsWith('/api/v1/auth/forgot-password')
  );
}

export interface ParticipantUser {
  id: string;
  full_name: string;
  phone_number: string;
  email?: string | null;
}

export interface ParticipantAuthResponse {
  token: string;
  user: ParticipantUser;
}

export function touchParticipantActivity(force = false) {
  if (typeof window === 'undefined') return;
  if (!localStorage.getItem(TOKEN_KEY)) return;
  const now = Date.now();
  if (!force && now - lastActivityWriteAt < ACTIVITY_WRITE_THROTTLE_MS) {
    return;
  }
  lastActivityWriteAt = now;
  localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
}

export function isParticipantSessionExpired(
  timeoutMs: number = PARTICIPANT_IDLE_TIMEOUT_MS
): boolean {
  if (typeof window === 'undefined') return false;
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) return false;

  const rawLast = localStorage.getItem(LAST_ACTIVITY_KEY);
  if (!rawLast) {
    touchParticipantActivity(true);
    return false;
  }

  const lastActivity = Number(rawLast);
  if (!Number.isFinite(lastActivity)) {
    touchParticipantActivity(true);
    return false;
  }

  return Date.now() - lastActivity > timeoutMs;
}

export function saveParticipantSession(data: ParticipantAuthResponse) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
  lastActivityWriteAt = Date.now();
  localStorage.setItem(LAST_ACTIVITY_KEY, String(lastActivityWriteAt));
}

export function getParticipantToken(): string | null {
  if (typeof window === 'undefined') return null;
  if (isParticipantSessionExpired()) {
    clearParticipantSession();
    return null;
  }
  return localStorage.getItem(TOKEN_KEY);
}

export function clearParticipantSession() {
  if (typeof window === 'undefined') return;
  lastActivityWriteAt = 0;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  localStorage.removeItem(LAST_ACTIVITY_KEY);
}

async function verifyTokenStillValid(token: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/profile`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    return res.status !== 401;
  } catch {
    // Error jaringan sementara — jangan logout paksa
    return true;
  }
}

async function participantFetch<T>(
  path: string,
  init: RequestInit & { skipAuthRedirect?: boolean } = {}
): Promise<T> {
  const { skipAuthRedirect, ...fetchInit } = init;
  const token = getParticipantToken();
  const isFormData =
    typeof FormData !== 'undefined' && fetchInit.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((fetchInit.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...fetchInit,
    headers,
    cache: 'no-store',
  });

  const payload = await res.json().catch(() => ({}));
  if (res.status === 401 && !isAuthEndpoint(path)) {
    const msg = payload.message || 'Sesi Anda telah berakhir. Silakan masuk kembali.';
    if (!skipAuthRedirect && token) {
      if (path === '/api/v1/profile') {
        notifyParticipantUnauthorized('session_expired', token);
      } else {
        const stillValid = await verifyTokenStillValid(token);
        if (!stillValid) {
          notifyParticipantUnauthorized('session_expired', token);
        }
      }
    }
    throw new UnauthorizedError(msg);
  }
  if (!res.ok) {
    throw new Error(payload.message || 'Terjadi kesalahan pada server');
  }
  return payload as T;
}

export interface StorageUploadResult {
  object_key: string;
  preview_url: string;
  file_name: string;
  size: number;
}

export function sanitizeReadableStorageSegment(raw: string): string {
  const cleaned = (raw || '')
    .replace(/[\x00-\x1f\x7f\\/:*?"<>|;#%]/g, ' ')
    .replace(/\.{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[. ]+|[. ]+$/g, '');
  return cleaned.slice(0, 120).replace(/^[. ]+|[. ]+$/g, '');
}

export function generateDraftClaimCode(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  let rand = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(3);
    crypto.getRandomValues(buf);
    rand = Array.from(buf)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  } else {
    rand = Math.random().toString(16).slice(2, 8).toUpperCase().padEnd(6, '0');
  }
  return `CLM-${y}${m}${d}-${rand}`;
}

export function buildClaimStorageFolder(params: {
  policyNumber?: string;
  holderName?: string;
  claimCode?: string;
  bucket: 'documents' | 'revisions' | 'proof';
}): string {
  const pol = sanitizeReadableStorageSegment(params.policyNumber || '');
  const holder = sanitizeReadableStorageSegment(params.holderName || '');
  const claim = sanitizeReadableStorageSegment(params.claimCode || '');

  const polHolder =
    pol && holder ? `${pol} - ${holder}` : pol || holder || '';
  if (!polHolder || !claim) {
    return 'claims/documents';
  }
  return `claims/${polHolder}/${claim}/${params.bucket}`;
}

export async function uploadParticipantClaimDocument(params: {
  file: File | Blob;
  fileName: string;
  label?: string;
  folder?: string;
}): Promise<StorageUploadResult> {
  const formData = new FormData();
  formData.append('file', params.file, params.fileName);
  formData.append('folder', params.folder || 'claims/documents');
  if (params.label) {
    formData.append('label', params.label);
  }

  const res = await participantFetch<{ data: StorageUploadResult }>(
    '/api/v1/storage/upload',
    {
      method: 'POST',
      body: formData,
    }
  );
  return res.data;
}

export function dataUrlToFile(dataUrl: string, fileName: string): File {
  const commaIdx = dataUrl.indexOf(',');
  const header = commaIdx >= 0 ? dataUrl.slice(0, commaIdx) : '';
  const body = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : '';
  const mimeMatch = header.match(/data:([^;,]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';

  if (header.toLowerCase().includes(';base64')) {
    const bstr = atob(body);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], fileName, { type: mime });
  }

  // Handle UTF-8 / URL-encoded data URLs (e.g. data:image/svg+xml;utf8,...)
  const decoded = decodeURIComponent(body);
  return new File([decoded], fileName, { type: mime });
}

export type VehicleDocUploadFolderKey =
  | 'ktp'
  | 'stnk'
  | 'vin'
  | 'front'
  | 'right'
  | 'rear'
  | 'left'
  | 'inspections';

export function buildVehicleApplicationFolder(
  draftCode: string,
  target: VehicleDocUploadFolderKey
): string {
  const safeCode =
    String(draftCode || '')
      .trim()
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'DRAFT';
  if (
    target === 'front' ||
    target === 'right' ||
    target === 'rear' ||
    target === 'left'
  ) {
    return `applications/${safeCode}/vehicles/${target}`;
  }
  return `applications/${safeCode}/${target}`;
}

export async function uploadParticipantVehicleDocument(params: {
  file: File | Blob;
  fileName: string;
  draftCode: string;
  target: VehicleDocUploadFolderKey;
  label?: string;
}): Promise<StorageUploadResult> {
  const formData = new FormData();
  formData.append('file', params.file, params.fileName);
  formData.append(
    'folder',
    buildVehicleApplicationFolder(params.draftCode, params.target)
  );
  if (params.label) {
    formData.append('label', params.label);
  }

  const res = await participantFetch<{ data: StorageUploadResult }>(
    '/api/v1/storage/upload',
    {
      method: 'POST',
      body: formData,
    }
  );
  return res.data;
}

export function loginParticipant(credentials: {
  phone_number: string;
  password: string;
}) {
  return participantFetch<ParticipantAuthResponse>('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
}

export function registerParticipant(payload: {
  full_name: string;
  phone_number: string;
  password: string;
}) {
  return participantFetch<{ message: string; user: ParticipantUser }>(
    '/api/v1/auth/register',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export function verifyParticipantOtp(payload: {
  phone_number: string;
  otp_code: string;
}) {
  return participantFetch<ParticipantAuthResponse>('/api/v1/auth/verify-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function resendParticipantOtp(payload: { phone_number: string }) {
  return participantFetch<{ message: string }>('/api/v1/auth/resend-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface ParticipantProfileDetail {
  id: string;
  full_name: string;
  phone_number: string;
  nik_number: string;
  email: string;
  birth_date: string;
  gender: string;
  address_detail: string;
}

export function getSavedParticipantUser(): ParticipantUser | null {
  if (typeof window === 'undefined') return null;
  if (!getParticipantToken()) return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as ParticipantUser) : null;
  } catch {
    return null;
  }
}

export async function fetchParticipantProfile(): Promise<ParticipantProfileDetail> {
  const res = await participantFetch<{ data: ParticipantProfileDetail }>(
    '/api/v1/profile'
  );
  if (typeof window !== 'undefined' && res.data) {
    localStorage.setItem(
      USER_KEY,
      JSON.stringify({
        id: res.data.id,
        full_name: res.data.full_name,
        phone_number: res.data.phone_number,
        email: res.data.email || null,
      })
    );
  }
  return res.data;
}

export async function updateParticipantProfile(payload: {
  full_name: string;
  phone_number: string;
  nik_number?: string;
  email?: string;
  birth_date?: string;
  gender?: string;
  address_detail?: string;
}): Promise<ParticipantProfileDetail> {
  const res = await participantFetch<{
    message: string;
    data: ParticipantProfileDetail;
  }>('/api/v1/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });

  if (typeof window !== 'undefined' && res.data) {
    localStorage.setItem(
      USER_KEY,
      JSON.stringify({
        id: res.data.id,
        full_name: res.data.full_name,
        phone_number: res.data.phone_number,
        email: res.data.email || null,
      })
    );
  }
  return res.data;
}

export function requestChangePhoneOtp(newPhoneNumber: string) {
  return participantFetch<{ message: string }>('/api/v1/profile/phone/request-otp', {
    method: 'POST',
    body: JSON.stringify({ new_phone_number: newPhoneNumber }),
  });
}

export async function confirmChangePhoneOtp(payload: {
  new_phone_number: string;
  otp_code: string;
}) {
  const res = await participantFetch<{
    message: string;
    data: ParticipantProfileDetail;
  }>('/api/v1/profile/phone/verify-otp', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (typeof window !== 'undefined' && res.data) {
    localStorage.setItem(
      USER_KEY,
      JSON.stringify({
        id: res.data.id,
        full_name: res.data.full_name,
        phone_number: res.data.phone_number,
        email: res.data.email || null,
      })
    );
  }
  return res.data;
}

export function changeParticipantPassword(payload: {
  old_password: string;
  new_password: string;
}) {
  return participantFetch<{ message: string }>('/api/v1/profile/password', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export interface BannerItem {
  id: string;
  title: string;
  subtitle: string;
  cta_label: string;
  category_slug: string;
  target_url: string;
  bg_color: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
}

export async function fetchPublicBanners(category?: string): Promise<BannerItem[]> {
  const qs = new URLSearchParams({ active_only: 'true' });
  if (category && category.trim() !== '') {
    qs.set('category', category.trim());
  }
  const res = await participantFetch<{ data?: BannerItem[] }>(
    `/api/v1/banners?${qs.toString()}`,
    { skipAuthRedirect: true }
  );
  return Array.isArray(res?.data) ? res.data : [];
}

export interface LegalContentItem {
  id: string;
  content_slug: string;
  content_title: string;
  content_body: string;
  updated_at: string;
}

export async function fetchLegalContentBySlug(
  slug: 'terms' | 'privacy' | 'claim-guide'
): Promise<LegalContentItem> {
  const res = await participantFetch<{ data: LegalContentItem }>(
    `/api/v1/legal/${slug}`,
    { skipAuthRedirect: true }
  );
  return res.data;
}

export interface InsuranceCategory {
  id: string;
  category_name: string;
  name?: string;
  slug?: string;
  icon_url?: string | null;
}

export interface PolicyItem {
  id: string;
  policy_number?: string;
  product_name?: string;
  status?: string;
}

export async function fetchCategories(): Promise<InsuranceCategory[]> {
  const res = await participantFetch<{ data?: InsuranceCategory[] } | InsuranceCategory[]>(
    '/api/v1/categories',
    { skipAuthRedirect: true }
  );
  return Array.isArray(res) ? res : res.data || [];
}

export async function fetchActivePolicies(): Promise<PolicyItem[]> {
  if (!getParticipantToken()) return [];

  const normalizeList = (raw: unknown): PolicyItem[] => {
    const arr = Array.isArray(raw)
      ? raw
      : Array.isArray((raw as { data?: unknown[] })?.data)
        ? (raw as { data: Record<string, unknown>[] }).data
        : [];

    return arr.map((item) => {
      const row = (item || {}) as Record<string, unknown>;
      return {
        id: String(row.id || ''),
        policy_number: String(row.policy_number ?? row.policyNumber ?? ''),
        product_name: String(row.product_name ?? row.productName ?? ''),
        status: String(row.status ?? row.rawStatus ?? ''),
      };
    });
  };

  try {
    const res = await participantFetch<{ data?: unknown[] } | unknown[]>(
      '/api/v1/policies/active',
      { skipAuthRedirect: true }
    );
    const items = normalizeList(res);
    if (items.length > 0) return items;
  } catch {
    // fallback ke endpoint list polis aktif tanpa memicu auto-logout
  }

  try {
    const res = await participantFetch<{ data?: unknown[] } | unknown[]>(
      '/api/v1/policies?tab=aktif',
      { skipAuthRedirect: true }
    );
    return normalizeList(res);
  } catch {
    return [];
  }
}

export interface InsurancePartner {
  id: string;
  company_name?: string | null;
  logo_text?: string | null;
  logo_color?: string | null;
  logo_url?: string | null;
}

export async function fetchPartners(): Promise<InsurancePartner[]> {
  const res = await participantFetch<
    { data?: InsurancePartner[] } | InsurancePartner[]
  >('/api/v1/partners', { skipAuthRedirect: true });
  return Array.isArray(res) ? res : res.data || [];
}

export interface ParticipantVehicleMasterItem {
  id: string;
  vehicle_category: string;
  vehicle_type: string;
  brand_name: string;
  series_name: string;
  model_name: string;
  year: number;
  market_price: number;
  usage_type: string;
}

export async function fetchParticipantVehicleMaster(params?: {
  vehicle_category?: string;
  vehicle_type?: string;
  brand?: string;
  series?: string;
  model?: string;
  year?: string;
  limit?: number;
}): Promise<ParticipantVehicleMasterItem[]> {
  const qs = new URLSearchParams();
  if (params?.vehicle_category && params.vehicle_category !== 'ALL') {
    qs.set('vehicle_category', params.vehicle_category);
  }
  if (params?.vehicle_type && params.vehicle_type !== 'ALL') {
    qs.set('vehicle_type', params.vehicle_type);
  }
  if (params?.brand && params.brand !== 'ALL') {
    qs.set('brand', params.brand);
  }
  if (params?.series && params.series !== 'ALL') {
    qs.set('series', params.series);
  }
  if (params?.model && params.model !== 'ALL') {
    qs.set('model', params.model);
  }
  if (params?.year && params.year !== 'ALL') {
    qs.set('year', params.year);
  }
  if (params?.limit) {
    qs.set('limit', String(params.limit));
  }

  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await participantFetch<{
    data?: ParticipantVehicleMasterItem[];
  }>(`/api/v1/vehicles/master${query}`);
  return res.data || [];
}

export function requestForgotPasswordOtp(phoneNumber: string) {
  return participantFetch<{ message: string }>('/api/v1/auth/forgot-password/request-otp', {
    method: 'POST',
    body: JSON.stringify({ phone_number: phoneNumber }),
  });
}

export function resetParticipantPasswordWithOtp(payload: {
  phone_number: string;
  otp_code: string;
  new_password: string;
}) {
  return participantFetch<{ message: string }>('/api/v1/auth/forgot-password/reset', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface ParticipantProductItem {
  id: string;
  product_name: string;
  provider_name?: string;
  provider_logo_url?: string | null;
  category_id?: string;
  category_name?: string;
  category_slug?: string;
  period_label?: string;
  price?: number;
  price_from?: string;
  summary?: string;
}

export async function fetchParticipantProducts(params?: {
  category?: string;
  search?: string;
}): Promise<ParticipantProductItem[]> {
  const qs = new URLSearchParams();
  if (params?.category) qs.set('category', params.category);
  if (params?.search) qs.set('search', params.search);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await participantFetch<
    { data?: ParticipantProductItem[] } | ParticipantProductItem[]
  >(`/api/v1/products${query}`, { skipAuthRedirect: true });
  return Array.isArray(res) ? res : res.data || [];
}

export interface VehicleOptionsResponse {
  categories: string[];
  typesByCat: Record<string, string[]>;
}

export async function fetchVehicleOptions(): Promise<VehicleOptionsResponse> {
  const res = await participantFetch<{ data?: VehicleOptionsResponse }>(
    '/api/v1/vehicles/options'
  );
  return {
    categories: res.data?.categories || [],
    typesByCat: res.data?.typesByCat || {},
  };
}

export const BYPASS_VEHICLE_INSPECTION =
  process.env.NEXT_PUBLIC_BYPASS_VEHICLE_INSPECTION === 'true' ||
  process.env.NEXT_PUBLIC_BYPASS_VEHICLE_INSPECTION === '1';

export interface MediaCaptureMetadata {
  captured_at?: string;
  uploaded_at?: string;
  latitude?: number | null;
  longitude?: number | null;
  location_text?: string;
  source?: 'camera' | 'gallery' | 'fallback' | string;
}

export interface VehicleCheckoutPayload {
  draft_code: string;
  product_id: string;
  plan_id?: string;
  plan_name?: string;
  period_label: string;
  duration_multiplier: number;
  agreed_terms: boolean;
  inspection_bypassed?: boolean;
  extensions: Array<{
    id: string;
    extension_name: string;
    selected_limit?: string;
    insured_count?: number;
  }>;
  insured: {
    full_name: string;
    nik: string;
    phone: string;
    email?: string;
    birth_date: string;
    gender: string;
    province?: string;
    city?: string;
    district?: string;
    address_detail: string;
  };
  vehicle: {
    vehicle_type: string;
    plate_code?: string;
    brand: string;
    model: string;
    variant?: string;
    year: string;
    plate_number: string;
    chassis_number: string;
    engine_number: string;
    usage_type: string;
    condition_label: string;
  };
  documents: Array<
    {
      doc_key: string;
      object_key: string;
      file_url: string;
    } & MediaCaptureMetadata
  >;
  inspection_areas: Array<
    {
      slug: string;
      side_name?: string;
      duration_sec?: number;
      duration_label?: string;
      video_url?: string;
      has_customer_damage: boolean;
      panels: Array<
        {
          panel_name: string;
          notes: string;
          duration_label?: string;
          video_url?: string;
          photo_url?: string;
        } & MediaCaptureMetadata
      >;
    } & MediaCaptureMetadata
  >;
}

export interface VehicleCheckoutResult {
  application_id: string;
  spau_number: string;
  draft_code: string;
  policy_id: string;
  policy_number: string;
  transaction_id: string;
  transaction_code: string;
  base_premium: number;
  extensions_total: number;
  total_premium: number;
  platform_fee?: number;
  total_payment?: number;
  status: string;
  policy_status: string;
  payment_status?: string;
  idempotent_replay?: boolean;
}

export async function submitVehicleCheckout(
  payload: VehicleCheckoutPayload
): Promise<VehicleCheckoutResult> {
  const res = await participantFetch<{ data: VehicleCheckoutResult }>(
    '/api/v1/vehicles/checkout',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  return res.data;
}