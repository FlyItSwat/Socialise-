export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2MB
export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function validateUsername(username: string): boolean {
  return /^[a-z0-9_]{3,24}$/.test(username.trim().toLowerCase());
}

export function deriveTimeSlot(time24h: string): 'morning' | 'afternoon' | 'evening' | 'night' {
  const [hourStr] = time24h.split(':');
  const hour = Number(hourStr);
  if (Number.isNaN(hour)) return 'evening';
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function validateImageDataUrl(dataUrl: string): {
  valid: boolean;
  mimeType?: string;
  base64Data?: string;
  sizeBytes?: number;
  error?: string;
} {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl.trim());
  if (!match) {
    return {
      valid: false,
      error: 'Only JPEG, PNG, and WebP images are supported.',
    };
  }
  const mimeType = match[1];
  const base64Data = match[2];
  const sizeBytes = Math.floor((base64Data.length * 3) / 4);
  if (sizeBytes === 0) {
    return { valid: false, error: 'Image file appears empty.' };
  }
  if (sizeBytes > MAX_IMAGE_BYTES) {
    return { valid: false, error: 'Image must be 2 MB or smaller.' };
  }
  return { valid: true, mimeType, base64Data, sizeBytes };
}

export function isSafeDisplayUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (url.startsWith('/src/assets/') || url.startsWith('/api/images/')) return true;
  if (url.startsWith('https://')) return true;
  return false;
}
