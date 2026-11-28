export interface PairingPayload {
  syncUrl: string;
  syncKey: string;
}

export const MIN_SYNC_KEY_LENGTH = 32;

const APPS_SCRIPT_PATH_RE = /^\/macros\/(?:u\/\d+\/)?s\/[A-Za-z0-9_-]+\/exec$/;

/**
 * Validates that a sync URL points strictly to a deployed Google Apps Script Web App (/exec).
 */
export function isValidAppsScriptUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl.trim());
    if (url.protocol !== 'https:' || url.hostname !== 'script.google.com') {
      return false;
    }
    if (url.username || url.password || url.search || url.hash) {
      return false;
    }
    return APPS_SCRIPT_PATH_RE.test(url.pathname);
  } catch {
    return false;
  }
}

/**
 * Validates both the Apps Script Web App URL and minimum Secret Sync Key strength.
 */
export function validateSyncConfig(syncUrl: string, syncKey: string): { ok: boolean; error?: string } {
  const cleanUrl = syncUrl.trim();
  const cleanKey = syncKey.trim();
  if (!cleanUrl || !cleanKey) {
    return { ok: false, error: 'Enter both your Apps Script Web App URL and Secret Sync Key.' };
  }
  if (!isValidAppsScriptUrl(cleanUrl)) {
    return {
      ok: false,
      error: 'Sync URL must be an HTTPS Google Apps Script Web App URL (https://script.google.com/macros/s/.../exec).',
    };
  }
  if (cleanKey.length < MIN_SYNC_KEY_LENGTH) {
    return {
      ok: false,
      error: `Secret Sync Key must be at least ${MIN_SYNC_KEY_LENGTH} characters. Use "Generate strong key".`,
    };
  }
  return { ok: true };
}

/**
 * Encodes syncUrl + syncKey into a URL-safe base64 pairing token.
 * Note: URL hash fragments (#pair=...) stay client-side and are never sent to GitHub Pages servers.
 */
export function encodePairingCode(payload: PairingPayload): string {
  const json = JSON.stringify({ u: payload.syncUrl.trim(), k: payload.syncKey.trim() });
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePairingCode(rawInput: string): PairingPayload | null {
  try {
    let token = rawInput.trim();
    const hashIdx = token.indexOf('#pair=');
    if (hashIdx !== -1) {
      token = token.slice(hashIdx + '#pair='.length);
    }
    const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const parsed = JSON.parse(new TextDecoder().decode(bytes)) as { u?: string; k?: string };
    if (typeof parsed.u !== 'string' || typeof parsed.k !== 'string') {
      return null;
    }
    const cleanUrl = parsed.u.trim();
    const cleanKey = parsed.k.trim();
    if (!validateSyncConfig(cleanUrl, cleanKey).ok) {
      return null;
    }
    return { syncUrl: cleanUrl, syncKey: cleanKey };
  } catch {
    return null;
  }
}

export function buildPairingUrl(payload: PairingPayload): string {
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#pair=${encodePairingCode(payload)}`;
}

export function generateRandomSyncKey(): string {
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('Secure random generator (crypto.getRandomValues) is unavailable in this environment.');
  }
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
