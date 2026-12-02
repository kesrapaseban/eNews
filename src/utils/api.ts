import { Capacitor } from '@capacitor/core';

const DEFAULT_NATIVE_SERVER_URL =
  'https://ais-pre-utkyeumy5vyqu2hbkdaxfl-860487714633.asia-southeast1.run.app';

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function getNativePlatform(): 'android' | 'ios' | 'web' {
  try {
    const p = Capacitor.getPlatform();
    if (p === 'android' || p === 'ios') return p;
    return 'web';
  } catch {
    return 'web';
  }
}

/**
 * Resolves the HTTP API base URL.
 * - On Web / PWA: returns '' so requests use same-origin ('/api/...').
 * - On Native Android APK / iOS IPA (Capacitor): uses VITE_API_BASE_URL or the deployed server URL.
 */
export function getApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (isNativeApp()) {
    return configured || DEFAULT_NATIVE_SERVER_URL;
  }
  return configured;
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${cleanPath}` : cleanPath;
}

/**
 * Resolves the WebSocket URL for real-time messaging & presence.
 * - On Native Android APK / iOS IPA: converts the HTTPS API base URL to wss://.
 * - On Web / PWA: connects to the current host using ws:// or wss://.
 */
export function getWebSocketUrl(): string {
  const base = getApiBaseUrl();
  if (base) {
    try {
      const parsed = new URL(base);
      const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${wsProto}//${parsed.host}`;
    } catch {
      // Fallback below
    }
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}
