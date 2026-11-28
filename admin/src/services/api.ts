import { getStoredAdminSession } from '@/lib/adminAuth';

let unauthorizedListener: (() => void) | null = null;

export function setUnauthorizedListener(listener: (() => void) | null): void {
  unauthorizedListener = listener;
}

export function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_URL || 'http://localhost:3001/api').replace(
    /\/$/,
    '',
  );
  if (typeof window !== 'undefined') {
    try {
      const parsed = new URL(raw);
      const browserHost = window.location.hostname;
      if (
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') &&
        browserHost &&
        browserHost !== 'localhost' &&
        browserHost !== '127.0.0.1'
      ) {
        parsed.hostname = browserHost;
        return parsed.toString().replace(/\/$/, '');
      }
    } catch {
      // Keep raw URL
    }
  }
  return raw;
}

function getConfiguredAdminSecret(): string | undefined {
  const val = (import.meta.env.VITE_ADMIN_ACCESS_SECRET || '').trim();
  return val || undefined;
}

function hasHeader(headers: HeadersInit | undefined, name: string): boolean {
  if (!headers) return false;
  const target = name.toLowerCase();
  if (headers instanceof Headers) {
    return headers.has(name) || headers.has(target);
  }
  if (Array.isArray(headers)) {
    return headers.some(([k]) => String(k).toLowerCase() === target);
  }
  return Object.keys(headers).some((k) => k.toLowerCase() === target);
}

export class ApiError extends Error {
  status?: number;
  data?: unknown;

  constructor(message: string, status?: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export interface FetchOptions extends RequestInit {
  params?: Record<string, string>;
  timeoutMs?: number;
  skipAuthRedirect?: boolean;
}

export async function apiFetch<T>(
  endpoint: string,
  options: FetchOptions = {},
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const finalEndpoint =
    baseUrl.endsWith('/api') && cleanEndpoint.startsWith('/api/')
      ? cleanEndpoint.slice(4)
      : cleanEndpoint;
  let url = `${baseUrl}${finalEndpoint}`;

  const {
    params,
    timeoutMs = 30000,
    signal: externalSignal,
    headers: optionHeaders,
    skipAuthRedirect,
    ...restOptions
  } = options;

  if (params) {
    const searchParams = new URLSearchParams(params);
    url += `?${searchParams.toString()}`;
  }

  const session = getStoredAdminSession();
  const adminSecret = getConfiguredAdminSecret();
  const defaultHeaders: Record<string, string> = {};

  if (restOptions.method && restOptions.method.toUpperCase() !== 'GET') {
    defaultHeaders['Content-Type'] = 'application/json';
  }
  if (session?.authToken) {
    if (!hasHeader(optionHeaders, 'x-auth-token')) {
      defaultHeaders['x-auth-token'] = session.authToken;
    }
    if (!hasHeader(optionHeaders, 'authorization')) {
      defaultHeaders['Authorization'] = `Bearer ${session.authToken}`;
    }
  }
  if (adminSecret && !hasHeader(optionHeaders, 'x-admin-secret')) {
    defaultHeaders['x-admin-secret'] = adminSecret;
  }

  const controller = new AbortController();
  let didTimeout = false;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  if (timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, timeoutMs);
  }

  const config: RequestInit = {
    ...restOptions,
    signal: controller.signal,
    headers: {
      ...defaultHeaders,
      ...(optionHeaders as Record<string, string> | undefined),
    },
  };

  let response: Response;
  try {
    response = await fetch(url, config);
  } catch (err) {
    if (didTimeout) {
      throw new ApiError(
        `Délai d'attente dépassé (${Math.round(timeoutMs / 1000)}s) pour ${finalEndpoint}.`,
        408,
      );
    }
    if (externalSignal?.aborted) {
      throw err;
    }
    throw new ApiError(
      `Impossible de contacter le serveur API (${baseUrl}). Vérifiez que le backend est démarré et accessible.`,
      0,
    );
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }

  const data = (await response.json().catch(() => null)) as {
    message?: string;
    error?: string;
  } | null;

  if (!response.ok) {
    if (response.status === 401 && !skipAuthRedirect && session?.authToken) {
      unauthorizedListener?.();
    }
    throw new ApiError(
      data?.message || data?.error || `Erreur serveur (${response.status})`,
      response.status,
      data,
    );
  }

  return data as T;
}
