import type {
  AuthStatusResponse,
  AuthUser,
  Product,
  StoreBootstrapResponse,
  WeeklyReport,
} from '../types.ts';

// Keep auth token strictly in JS memory (never in localStorage or sessionStorage)
let memoryToken: string | null = null;

export function setMemoryToken(token: string | null) {
  memoryToken = token;
}

export function getMemoryToken(): string | null {
  return memoryToken;
}

async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    let errorMessage = `Request failed (${res.status})`;
    if (contentType.includes('application/json')) {
      const payload = (await res.json().catch(() => null)) as { error?: string } | null;
      if (payload?.error) errorMessage = payload.error;
    }
    throw new Error(errorMessage);
  }
  return (await res.json()) as T;
}

export async function getAuthStatus(): Promise<AuthStatusResponse> {
  return apiFetch<AuthStatusResponse>('/api/auth/status');
}

export async function setupStorekeeper(input: {
  displayName: string;
  username: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  return apiFetch<{ user: AuthUser; token: string }>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function signInUser(input: {
  username: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  return apiFetch<{ user: AuthUser; token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchStoreData(): Promise<StoreBootstrapResponse> {
  return apiFetch<StoreBootstrapResponse>('/api/store');
}

export async function createProduct(input: {
  name: string;
  category: string;
  unit: string;
  minStock: number;
  currentQuantity: number;
}): Promise<{ product: Product }> {
  return apiFetch<{ product: Product }>('/api/products', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateProduct(
  id: string,
  input: {
    name: string;
    category: string;
    unit: string;
    minStock: number;
    currentQuantity?: number;
  },
): Promise<{ product: Product }> {
  return apiFetch<{ product: Product }>(`/api/products/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export async function deleteProduct(id: string): Promise<{ deleted: boolean }> {
  return apiFetch<{ deleted: boolean }>(`/api/products/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function submitWeeklyInventory(input: {
  notes: string;
  items: Array<{ productId: string; quantity: number }>;
}): Promise<{ report: WeeklyReport }> {
  return apiFetch<{ report: WeeklyReport }>('/api/weekly-reports', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function createStaffAccount(input: {
  displayName: string;
  username: string;
  password: string;
  role: 'admin' | 'storekeeper';
}): Promise<{ user: AuthUser & { createdAt: string } }> {
  return apiFetch<{ user: AuthUser & { createdAt: string } }>('/api/users', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function restoreBackupPayload(payload: unknown): Promise<{
  restored: boolean;
  productCount: number;
  reportCount: number;
}> {
  return apiFetch('/api/backup/restore', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function downloadAuthenticatedFile(url: string, fallbackFilename: string) {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errPayload?.error || 'Download failed');
  }
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] || fallbackFilename;
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

export async function fetchAuthenticatedText(url: string): Promise<string> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const errPayload = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(errPayload?.error || 'Request failed');
  }
  return res.text();
}
