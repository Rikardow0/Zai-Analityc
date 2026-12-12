import type { TabId } from '../types/finance';
import type {
  EvaluatedAlert,
  NotificationHistoryItem,
  NotificationSettings,
} from '../types/notifications';
import {
  createDefaultNotificationSettings,
  sanitizeNotificationSettings,
} from '../utils/notifications';

export type OsPermissionState = NotificationPermission | 'unsupported';

export interface DeviceNotificationCapabilities {
  supported: boolean;
  permission: OsPermissionState;
  platform: 'desktop' | 'android' | 'ios';
  isStandalone: boolean;
  isEmbeddedIframe: boolean;
  requiresIosHomeScreen: boolean;
  serviceWorkerReady: boolean;
}

const SETTINGS_PREFIX = 'zai_notifications_settings_v1_';
const HISTORY_PREFIX = 'zai_notifications_history_v1_';
const SENT_DEDUPE_PREFIX = 'zai_notifications_sent_v1_';
const MAX_HISTORY_ITEMS = 60;

export function detectDeviceCapabilities(): DeviceNotificationCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      permission: 'unsupported',
      platform: 'desktop',
      isStandalone: false,
      isEmbeddedIframe: false,
      requiresIosHomeScreen: false,
      serviceWorkerReady: false,
    };
  }

  const ua = navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua);
  const isAndroid = /android/.test(ua);
  const platform: 'desktop' | 'android' | 'ios' = isIOS
    ? 'ios'
    : isAndroid
    ? 'android'
    : 'desktop';

  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  let isEmbeddedIframe = false;
  try {
    isEmbeddedIframe = window.self !== window.top;
  } catch {
    isEmbeddedIframe = true;
  }

  const hasNotificationApi = 'Notification' in window;
  const requiresIosHomeScreen = isIOS && !isStandalone;
  const supported = hasNotificationApi && !requiresIosHomeScreen;

  let permission: OsPermissionState = 'unsupported';
  if (hasNotificationApi) {
    try {
      permission = Notification.permission;
    } catch {
      permission = 'default';
    }
  }

  return {
    supported,
    permission,
    platform,
    isStandalone,
    isEmbeddedIframe,
    requiresIosHomeScreen,
    serviceWorkerReady: 'serviceWorker' in navigator,
  };
}

export async function requestOsNotificationPermission(): Promise<OsPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    if (Notification.permission === 'granted') {
      return 'granted';
    }
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission || 'denied';
  }
}

export function loadNotificationSettings(profileId: string): NotificationSettings {
  try {
    const raw = localStorage.getItem(`${SETTINGS_PREFIX}${profileId}`);
    if (!raw) return createDefaultNotificationSettings();
    return sanitizeNotificationSettings(JSON.parse(raw));
  } catch {
    return createDefaultNotificationSettings();
  }
}

export function saveNotificationSettings(
  profileId: string,
  settings: NotificationSettings
): NotificationSettings {
  const sanitized = sanitizeNotificationSettings(settings);
  try {
    localStorage.setItem(`${SETTINGS_PREFIX}${profileId}`, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
  return sanitized;
}

export function loadNotificationHistory(profileId: string): NotificationHistoryItem[] {
  try {
    const raw = localStorage.getItem(`${HISTORY_PREFIX}${profileId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as NotificationHistoryItem[]).slice(0, MAX_HISTORY_ITEMS) : [];
  } catch {
    return [];
  }
}

export function saveNotificationHistory(
  profileId: string,
  items: NotificationHistoryItem[]
): NotificationHistoryItem[] {
  const trimmed = items.slice(0, MAX_HISTORY_ITEMS);
  try {
    localStorage.setItem(`${HISTORY_PREFIX}${profileId}`, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
  return trimmed;
}

export function loadSentDedupeKeys(profileId: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`${SENT_DEDUPE_PREFIX}${profileId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    if (!parsed || typeof parsed !== 'object') return {};
    const cutoff = Date.now() - 1000 * 60 * 60 * 48; // keep 48h window
    const pruned: Record<string, number> = {};
    for (const [key, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && ts >= cutoff) {
        pruned[key] = ts;
      }
    }
    return pruned;
  } catch {
    return {};
  }
}

export function markDedupeKeySent(profileId: string, dedupeKey: string): void {
  const current = loadSentDedupeKeys(profileId);
  current[dedupeKey] = Date.now();
  try {
    localStorage.setItem(`${SENT_DEDUPE_PREFIX}${profileId}`, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearSentDedupeKeys(profileId: string): void {
  try {
    localStorage.removeItem(`${SENT_DEDUPE_PREFIX}${profileId}`);
  } catch {
    // Ignore
  }
}

export interface DispatchNotificationResult {
  deliveredVia: 'os' | 'in-app';
  historyItem: NotificationHistoryItem;
}

export async function dispatchSystemNotification(
  alert: EvaluatedAlert,
  settings: NotificationSettings,
  onNavigate?: (tab: TabId) => void
): Promise<DispatchNotificationResult> {
  let deliveredVia: 'os' | 'in-app' = 'in-app';

  const canAttemptOs =
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted';

  if (canAttemptOs) {
    const baseOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
      body: alert.body,
      icon: './pwa-192x192.png',
      badge: './pwa-192x192.png',
      tag: alert.tag,
      silent: !settings.soundEnabled,
      data: { targetTab: alert.targetTab },
      renotify: true,
    };

    if (settings.vibrate) {
      baseOptions.vibrate = [180, 80, 180];
    }

    // Mobile Android & iOS PWAs require ServiceWorkerRegistration.showNotification()
    let shownViaSw = false;
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(alert.title, baseOptions);
          shownViaSw = true;
          deliveredVia = 'os';
        }
      }
    } catch {
      shownViaSw = false;
    }

    // Desktop fallback via standard Web Notification API
    if (!shownViaSw) {
      try {
        const notification = new Notification(alert.title, {
          body: alert.body,
          icon: './pwa-192x192.png',
          tag: alert.tag,
          silent: !settings.soundEnabled,
          data: { targetTab: alert.targetTab },
        });
        notification.onclick = () => {
          try {
            window.focus();
            onNavigate?.(alert.targetTab);
            notification.close();
          } catch {
            // Ignore focus restrictions
          }
        };
        deliveredVia = 'os';
      } catch {
        deliveredVia = 'in-app';
      }
    }
  }

  const historyItem: NotificationHistoryItem = {
    id: `${alert.id}-${Date.now()}`,
    title: alert.title,
    body: alert.body,
    category: alert.category,
    severity: alert.severity,
    targetTab: alert.targetTab,
    timestamp: new Date().toISOString(),
    deliveredVia,
    read: false,
  };

  return { deliveredVia, historyItem };
}
