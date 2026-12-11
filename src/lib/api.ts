const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
const TOKEN_KEY = 'sp_participant_token';
const USER_KEY = 'sp_participant_user';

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

export function saveParticipantSession(data: ParticipantAuthResponse) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, data.token);
  localStorage.setItem(USER_KEY, JSON.stringify(data.user));
}

export function getParticipantToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function clearParticipantSession() {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function participantFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getParticipantToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(payload.message || 'Terjadi kesalahan pada server');
  }
  return payload as T;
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

export interface LegalContentItem {
  id: string;
  content_slug: string;
  content_title: string;
  content_body: string;
  updated_at: string;
}

export async function fetchLegalContentBySlug(
  slug: 'terms' | 'privacy'
): Promise<LegalContentItem> {
  const res = await participantFetch<{ data: LegalContentItem }>(
    `/api/v1/legal/${slug}`
  );
  return res.data;
}