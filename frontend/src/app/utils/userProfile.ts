export interface PatientBasicDetails {
  name: string;
  age: number;
  gender: string;
  bloodType: string;
  allergies: string[];
}

export interface PatientQRPayloadV1 {
  version: 'v1';
  id: string;
  timestamp: string;
  basic: PatientBasicDetails;
  meta?: Record<string, unknown>;
}

export const USER_PROFILE_STORAGE_KEY = 'carenavi_user_profile_v1';

const normalizeAllergies = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

const createPatientId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `patient-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};

const toDisplayName = (email: string): string => {
  const local = email.split('@')[0] || 'patient';
  return local
    .split(/[._-]/g)
    .filter((part) => part.length > 0)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`)
    .join(' ');
};

export const createUserPayloadFromEmail = (email: string): PatientQRPayloadV1 => ({
  version: 'v1',
  id: createPatientId(),
  timestamp: new Date().toISOString(),
  basic: {
    name: toDisplayName(email) || 'Patient',
    age: 30,
    gender: 'other',
    bloodType: 'Unknown',
    allergies: [],
  },
  meta: {
    email,
  },
});

export const createUserPayloadFromBasic = (basic: PatientBasicDetails, meta?: Record<string, unknown>): PatientQRPayloadV1 => ({
  version: 'v1',
  id: createPatientId(),
  timestamp: new Date().toISOString(),
  basic: {
    name: basic.name.trim(),
    age: Math.round(basic.age),
    gender: basic.gender.trim(),
    bloodType: basic.bloodType.trim(),
    allergies: basic.allergies,
  },
  meta,
});

export const saveUserPayload = (payload: PatientQRPayloadV1) => {
  localStorage.setItem(USER_PROFILE_STORAGE_KEY, JSON.stringify(payload));
};

export const clearUserPayload = () => {
  localStorage.removeItem(USER_PROFILE_STORAGE_KEY);
};

export const loadUserPayload = (): PatientQRPayloadV1 | null => {
  const raw = localStorage.getItem(USER_PROFILE_STORAGE_KEY);
  if (!raw) {
    return null;
  }
  try {
    return JSON.parse(raw) as PatientQRPayloadV1;
  } catch {
    return null;
  }
};

export const base64UrlEncode = (value: string): string => {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

export const base64UrlDecode = (value: string): string => {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

export const toQrDetailsUrl = (payload: PatientQRPayloadV1): string => {
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const publicBaseUrl =
    (import.meta as any)?.env?.VITE_PUBLIC_APP_URL || window.location.origin;
  return `${publicBaseUrl}/qr-access?payload=${encodeURIComponent(encoded)}`;
};

export const parsePatientPayloadFromUnknown = (raw: string): PatientQRPayloadV1 | null => {
  const parseObject = (obj: unknown): PatientQRPayloadV1 | null => {
    if (!obj || typeof obj !== 'object') {
      return null;
    }

    const candidate = obj as Partial<PatientQRPayloadV1> & {
      basic?: Partial<PatientBasicDetails>;
    };

    if (candidate.version !== 'v1') {
      return null;
    }
    if (typeof candidate.id !== 'string' || candidate.id.trim().length === 0) {
      return null;
    }
    if (typeof candidate.timestamp !== 'string' || Number.isNaN(Date.parse(candidate.timestamp))) {
      return null;
    }

    const basic = candidate.basic;
    if (!basic || typeof basic !== 'object') {
      return null;
    }
    if (typeof basic.name !== 'string' || basic.name.trim().length === 0) {
      return null;
    }
    if (typeof basic.age !== 'number' || !Number.isFinite(basic.age) || basic.age <= 0) {
      return null;
    }
    if (typeof basic.gender !== 'string' || basic.gender.trim().length === 0) {
      return null;
    }
    if (typeof basic.bloodType !== 'string' || basic.bloodType.trim().length === 0) {
      return null;
    }

    const allergies = Array.isArray(basic.allergies)
      ? basic.allergies.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter((item) => item.length > 0)
      : [];

    return {
      version: 'v1',
      id: candidate.id.trim(),
      timestamp: candidate.timestamp,
      basic: {
        name: basic.name.trim(),
        age: Math.round(basic.age),
        gender: basic.gender.trim(),
        bloodType: basic.bloodType.trim(),
        allergies,
      },
      meta: candidate.meta,
    };
  };

  try {
    const direct = parseObject(JSON.parse(raw));
    if (direct) {
      return direct;
    }
  } catch {
    // continue
  }

  try {
    const url = new URL(raw);
    const encoded = url.searchParams.get('payload');
    if (!encoded) {
      return null;
    }
    const decoded = base64UrlDecode(encoded);
    return parseObject(JSON.parse(decoded));
  } catch {
    return null;
  }
};

export { normalizeAllergies };
