import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { isNativeApp } from './api';

export async function initNativeShell(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    document.body.classList.add('native-app');
    await SplashScreen.hide().catch(() => {});
  } catch {
    // Ignore when plugin unavailable
  }
}

export async function syncNativeStatusBar(mode: 'news' | 'vault' | 'auth', isDark: boolean): Promise<void> {
  if (!isNativeApp()) return;
  try {
    if (mode === 'vault') {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#0b141a' }).catch(() => {});
    } else if (mode === 'auth') {
      await StatusBar.setStyle({ style: Style.Dark });
      await StatusBar.setBackgroundColor({ color: '#0f172a' }).catch(() => {});
    } else {
      await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
      await StatusBar.setBackgroundColor({ color: isDark ? '#111827' : '#1d4ed8' }).catch(() => {});
    }
  } catch {
    // Ignore on platforms where StatusBar method is unsupported
  }
}

export async function triggerNativeHaptic(style: 'light' | 'medium' | 'heavy' = 'light'): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const map: Record<'light' | 'medium' | 'heavy', ImpactStyle> = {
      light: ImpactStyle.Light,
      medium: ImpactStyle.Medium,
      heavy: ImpactStyle.Heavy,
    };
    await Haptics.impact({ style: map[style] });
  } catch {
    // Ignore
  }
}

export function registerNativeAppListeners(handlers: {
  onBackButton: () => boolean;
  onBackground: () => void;
}): () => void {
  if (!isNativeApp()) return () => {};

  const removeFns: Array<() => void> = [];

  CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = handlers.onBackButton();
    if (!handled && !canGoBack) {
      CapApp.minimizeApp().catch(() => {});
    }
  })
    .then((handle) => {
      removeFns.push(() => {
        handle.remove().catch(() => {});
      });
    })
    .catch(() => {});

  CapApp.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) {
      handlers.onBackground();
    }
  })
    .then((handle) => {
      removeFns.push(() => {
        handle.remove().catch(() => {});
      });
    })
    .catch(() => {});

  return () => {
    removeFns.forEach((fn) => fn());
  };
}
