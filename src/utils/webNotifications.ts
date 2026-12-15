export type BrowserNotifPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export interface NativeNotificationPayload {
  tag: string;
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  url?: string;
}

export function getNotificationPermissionState(): BrowserNotifPermission {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export function formatOsNotificationPayload(input: {
  id: string | number;
  title: string;
  body: string;
  linkType?: string;
  linkId?: number | null;
}): NativeNotificationPayload {
  const cleanTitle = input.title.trim() || 'SOCIALISE';
  const rawBody = input.body.trim() || 'Tap to view the latest campus update.';
  const cleanBody = rawBody.length > 140 ? `${rawBody.slice(0, 137)}...` : rawBody;
  return {
    tag: `socialise-${input.id}`,
    title: cleanTitle,
    body: cleanBody,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    url: '/',
  };
}

export function shouldDispatchOsNotification(
  permission: BrowserNotifPermission,
  seenTags: Set<string>,
  tag: string
): boolean {
  if (permission !== 'granted') return false;
  if (!tag || seenTags.has(tag)) return false;
  return true;
}

export async function requestNativeNotificationPermission(): Promise<BrowserNotifPermission> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return getNotificationPermissionState();
  }
}

export async function dispatchOsNotification(
  payload: NativeNotificationPayload,
  onSelect?: () => void
): Promise<boolean> {
  if (getNotificationPermissionState() !== 'granted') return false;

  // Prefer Service Worker notification API so mobile PWAs (Android Chrome / installed homescreen) display reliably
  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 600)),
      ]);
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(payload.title, {
          body: payload.body,
          icon: payload.icon ?? '/pwa-192x192.png',
          badge: payload.badge ?? '/pwa-192x192.png',
          tag: payload.tag,
          data: { url: payload.url ?? '/' },
        });
        return true;
      }
    }
  } catch {
    // Fallback cleanly to window.Notification below (standard desktop browsers)
  }

  try {
    const notif = new Notification(payload.title, {
      body: payload.body,
      icon: payload.icon ?? '/pwa-192x192.png',
      tag: payload.tag,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus restriction
      }
      onSelect?.();
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}
