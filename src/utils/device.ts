const DEVICE_ID_STORAGE_KEY = 'warta_hw_device_id_v1';
const DEVICE_COOKIE_NAME = 'warta_hw_did';

function getCookie(name: string): string | null {
  try {
    const match = document.cookie
      .split('; ')
      .find((row) => row.startsWith(`${name}=`));
    return match ? decodeURIComponent(match.split('=')[1]) : null;
  } catch {
    return null;
  }
}

function setCookie(name: string, value: string) {
  try {
    const maxAge = 60 * 60 * 24 * 365 * 2; // 2 years
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`;
  } catch {
    // ignore cookie errors in restricted contexts
  }
}

export function getPersistentDeviceId(): string {
  try {
    const fromLs = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    const fromCookie = getCookie(DEVICE_COOKIE_NAME);
    const existing = fromLs || fromCookie;
    if (existing) {
      if (!fromLs) localStorage.setItem(DEVICE_ID_STORAGE_KEY, existing);
      if (!fromCookie) setCookie(DEVICE_COOKIE_NAME, existing);
      return existing;
    }
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    setCookie(DEVICE_COOKIE_NAME, generated);
    return generated;
  } catch {
    return 'dev_fallback';
  }
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic FNV-1a 64-bit fallback if WebCrypto unavailable
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function getDeviceIdentity(): Promise<{
  deviceId: string;
  deviceFingerprint: string;
  deviceLabel: string;
}> {
  const deviceId = getPersistentDeviceId();
  const ua = navigator.userAgent || '';
  const lang = navigator.language || '';
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const scr =
    typeof window !== 'undefined' && window.screen
      ? `${window.screen.width}x${window.screen.height}x${window.screen.colorDepth}`
      : 'unknown';
  const cores = navigator.hardwareConcurrency || 0;
  const touch = navigator.maxTouchPoints || 0;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    navigator.platform ||
    '';

  const rawSignature = [ua, lang, tz, scr, cores, touch, platform].join('|');
  const fullHash = await sha256Hex(rawSignature);
  const deviceFingerprint = `fp_${fullHash.slice(0, 32)}`;

  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const osLabel = isIOS ? 'iPhone / iOS' : isAndroid ? 'Android' : platform || 'Desktop';
  const deviceLabel = `${osLabel} (${scr})`;

  return { deviceId, deviceFingerprint, deviceLabel };
}
