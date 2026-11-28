export interface AdminUser {
  _id: string;
  username?: string;
  email?: string;
  phone?: string;
  role: 'admin' | 'superadmin' | string;
  avatar?: string | null;
}

export interface AdminSession {
  user: AdminUser;
  authToken: string;
}

const STORAGE_KEY = 'tranogasy_admin_session';

export function getStoredAdminSession(): AdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (!parsed?.authToken || !parsed?.user?._id) return null;
    return {
      user: parsed.user as AdminUser,
      authToken: String(parsed.authToken),
    };
  } catch {
    return null;
  }
}

export function saveAdminSession(session: AdminSession): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearAdminSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(STORAGE_KEY);
}

export function getPublicSiteUrl(path = ''): string {
  const base = (
    import.meta.env.VITE_PUBLIC_SITE_URL || 'https://tranogasy.mg'
  ).replace(/\/$/, '');
  if (!path) return base;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${cleanPath}`;
}
