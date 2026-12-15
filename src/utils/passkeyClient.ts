import { apiFetch, setInMemoryToken } from '../lib/api.ts';
import type { PasskeySummary, UserProfile } from '../types.ts';

const PASSKEY_HINTS_STORAGE_KEY = 'socialise_passkey_hints_v1';
const PASSKEY_SKIP_SESSION_PREFIX = 'socialise_passkey_skip_';

export interface SavedPasskeyHint {
  userId: number;
  email: string;
  name: string;
  username: string;
  credentialId: string;
}

export interface PasskeySupportResult {
  supported: boolean;
  reason?: string;
}

function base64UrlToUint8Array(base64Url: string): Uint8Array {
  const padded = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const bin = window.atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return window.btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function getSavedPasskeyHints(): SavedPasskeyHint[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(PASSKEY_HINTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePasskeyHint(hint: SavedPasskeyHint): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const existing = getSavedPasskeyHints().filter(
      (h) => h.credentialId !== hint.credentialId && h.userId !== hint.userId
    );
    window.localStorage.setItem(
      PASSKEY_HINTS_STORAGE_KEY,
      JSON.stringify([hint, ...existing].slice(0, 5))
    );
  } catch {
    // ignore storage errors
  }
}

export function removePasskeyHintByCredentialId(credentialId: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const next = getSavedPasskeyHints().filter((h) => h.credentialId !== credentialId);
    window.localStorage.setItem(PASSKEY_HINTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function hasSkippedPasskeyPromptThisSession(userId: number): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    return window.sessionStorage.getItem(`${PASSKEY_SKIP_SESSION_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export function markSkippedPasskeyPromptThisSession(userId: number): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(`${PASSKEY_SKIP_SESSION_PREFIX}${userId}`, '1');
  } catch {
    // ignore
  }
}

export function isValidWebAuthnHostname(hostname: string): boolean {
  const clean = hostname.trim().toLowerCase();
  if (!clean) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) return false;
  if (clean.includes(':')) return false;
  return true;
}

export async function checkPasskeySupport(): Promise<PasskeySupportResult> {
  if (
    typeof window === 'undefined' ||
    typeof navigator === 'undefined' ||
    !navigator.credentials ||
    typeof window.PublicKeyCredential !== 'function'
  ) {
    return { supported: false, reason: 'webauthn-unavailable' };
  }

  if (!window.isSecureContext) {
    return { supported: false, reason: 'insecure-context' };
  }

  if (!isValidWebAuthnHostname(window.location.hostname)) {
    return { supported: false, reason: 'ip-host-unsupported' };
  }

  try {
    const doc = document as unknown as {
      permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
      featurePolicy?: { allowsFeature?: (name: string) => boolean };
    };
    const policy = doc.permissionsPolicy || doc.featurePolicy;
    if (policy?.allowsFeature) {
      const canCreate = policy.allowsFeature('publickey-credentials-create');
      const canGet = policy.allowsFeature('publickey-credentials-get');
      if (!canCreate || !canGet) {
        return { supported: false, reason: 'permissions-policy-blocked' };
      }
    }
  } catch {
    // continue to authenticator availability check
  }

  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      const available =
        await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      if (!available) {
        return { supported: false, reason: 'no-platform-authenticator' };
      }
    }
  } catch {
    return { supported: false, reason: 'authenticator-check-failed' };
  }

  return { supported: true };
}

export function getFriendlyDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Face ID / Fingerprint';
  const ua = navigator.userAgent;
  if (/iPhone|iPad/i.test(ua)) return 'iPhone / iPad Face ID';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac Touch ID';
  if (/Android/i.test(ua)) return 'Android Biometrics';
  if (/Windows/i.test(ua)) return 'Windows Hello';
  return 'Device Passkey';
}

export async function fetchPasskeyStatus(): Promise<{
  hasPasskey: boolean;
  passkeys: PasskeySummary[];
}> {
  return apiFetch<{ hasPasskey: boolean; passkeys: PasskeySummary[] }>(
    '/api/auth/passkey/status'
  );
}

export async function registerPasskeyForCurrentUser(
  user: UserProfile,
  deviceLabel = getFriendlyDeviceLabel()
): Promise<PasskeySummary> {
  const support = await checkPasskeySupport();
  if (!support.supported) {
    throw new Error('Face ID / Fingerprint passkeys are not available on this device or browser.');
  }

  const options = await apiFetch<{
    challenge: string;
    rp: { name: string; id: string };
    user: { id: string; name: string; displayName: string };
    pubKeyCredParams: PublicKeyCredentialParameters[];
    timeout: number;
    attestation: AttestationConveyancePreference;
    authenticatorSelection: AuthenticatorSelectionCriteria;
    excludeCredentials?: Array<{ type: 'public-key'; id: string; transports?: AuthenticatorTransport[] }>;
  }>('/api/auth/passkey/register-options', {
    method: 'POST',
    body: JSON.stringify({}),
  });

  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: base64UrlToUint8Array(options.challenge) as BufferSource,
      rp: options.rp,
      user: {
        id: base64UrlToUint8Array(options.user.id) as BufferSource,
        name: options.user.name,
        displayName: options.user.displayName,
      },
      pubKeyCredParams: options.pubKeyCredParams,
      timeout: options.timeout,
      attestation: options.attestation,
      authenticatorSelection: options.authenticatorSelection,
      excludeCredentials: (options.excludeCredentials || []).map((c) => ({
        type: 'public-key',
        id: base64UrlToUint8Array(c.id) as BufferSource,
        transports: c.transports,
      })),
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Passkey creation was cancelled.');
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  const transports =
    typeof response.getTransports === 'function' ? response.getTransports() : ['internal'];

  const saved = await apiFetch<{ ok: boolean; passkey: PasskeySummary }>(
    '/api/auth/passkey/register-verify',
    {
      method: 'POST',
      body: JSON.stringify({
        clientDataJSON: bufferToBase64Url(response.clientDataJSON),
        attestationObject: bufferToBase64Url(response.attestationObject),
        transports,
        deviceLabel,
      }),
    }
  );

  savePasskeyHint({
    userId: user.id,
    email: user.email,
    name: user.name,
    username: user.username,
    credentialId: saved.passkey.credentialId,
  });

  return saved.passkey;
}

export async function loginWithPasskey(optionsInput?: {
  email?: string;
  credentialIds?: string[];
}): Promise<{ token: string; user: UserProfile }> {
  const support = await checkPasskeySupport();
  if (!support.supported) {
    throw new Error('Face ID / Fingerprint passkeys are not available on this device or browser.');
  }

  const hints = getSavedPasskeyHints();
  const credentialIds =
    optionsInput?.credentialIds && optionsInput.credentialIds.length > 0
      ? optionsInput.credentialIds
      : hints.map((h) => h.credentialId);

  const serverOpts = await apiFetch<{
    challenge: string;
    rpId: string;
    allowCredentials: Array<{ type: 'public-key'; id: string; transports?: AuthenticatorTransport[] }>;
    userVerification: UserVerificationRequirement;
    timeout: number;
  }>('/api/auth/passkey/login-options', {
    method: 'POST',
    body: JSON.stringify({
      email: optionsInput?.email || undefined,
      credentialIds,
    }),
  });

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: base64UrlToUint8Array(serverOpts.challenge) as BufferSource,
      rpId: serverOpts.rpId,
      timeout: serverOpts.timeout,
      userVerification: serverOpts.userVerification,
      allowCredentials: (serverOpts.allowCredentials || []).map((c) => ({
        type: 'public-key',
        id: base64UrlToUint8Array(c.id) as BufferSource,
        transports: c.transports,
      })),
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error('Face ID / Fingerprint sign-in was cancelled.');
  }

  const assertionResp = assertion.response as AuthenticatorAssertionResponse;
  const result = await apiFetch<{ token: string; user: UserProfile }>(
    '/api/auth/passkey/login-verify',
    {
      method: 'POST',
      body: JSON.stringify({
        credentialId: bufferToBase64Url(assertion.rawId),
        clientDataJSON: bufferToBase64Url(assertionResp.clientDataJSON),
        authenticatorData: bufferToBase64Url(assertionResp.authenticatorData),
        signature: bufferToBase64Url(assertionResp.signature),
      }),
    }
  );

  setInMemoryToken(result.token);
  savePasskeyHint({
    userId: result.user.id,
    email: result.user.email,
    name: result.user.name,
    username: result.user.username,
    credentialId: bufferToBase64Url(assertion.rawId),
  });

  return result;
}
