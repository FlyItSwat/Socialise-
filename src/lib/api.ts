let inMemoryAuthToken: string | null = null;
let firebaseTokenProvider: (() => Promise<string | null>) | null = null;

export function setInMemoryToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function getInMemoryToken(): string | null {
  return inMemoryAuthToken;
}

export function setFirebaseTokenProvider(provider: (() => Promise<string | null>) | null) {
  firebaseTokenProvider = provider;
}

export async function apiFetch<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }

  let token = inMemoryAuthToken;
  if (!token && firebaseTokenProvider) {
    token = await firebaseTokenProvider();
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const text = await res.text();
  let parsed: any = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    throw new Error(parsed.error || `Request failed (${res.status})`);
  }

  return parsed as T;
}

export async function readAndResizeImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.82
): Promise<string> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file from camera or gallery.');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Please choose an image smaller than 12 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(outType, quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
