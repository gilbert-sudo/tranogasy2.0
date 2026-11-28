import React, { useEffect, useState } from 'react';
import { ExternalLink, LogOut, Moon, Shield, Sun } from 'lucide-react';
import { getPublicSiteUrl, type AdminUser } from '@/lib/adminAuth';
import { getApiBaseUrl } from '@/services/api';

interface AdminHeaderProps {
  user: AdminUser | null;
  onLogout: () => void;
}

const THEME_KEY = 'tranogasy_admin_theme';

export default function AdminHeader({ user, onLogout }: AdminHeaderProps) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
      localStorage.setItem(THEME_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(THEME_KEY, 'light');
    }
  }, [isDark]);

  const apiHost = (() => {
    try {
      return new URL(getApiBaseUrl()).host;
    } catch {
      return getApiBaseUrl();
    }
  })();

  return (
    <header className="sticky top-0 z-40 backdrop-blur-md bg-white/85 dark:bg-zinc-900/85 border-b border-zinc-200/80 dark:border-zinc-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-2xl bg-brand-green/15 text-brand-green flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-sm sm:text-base tracking-tight text-zinc-900 dark:text-white truncate">
                TranoGasy Admin
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                Interne
              </span>
            </div>
            <p className="text-[11px] text-zinc-400 font-mono truncate">
              API: {apiHost}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={getPublicSiteUrl('/')}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Site public
          </a>

          <button
            type="button"
            onClick={() => setIsDark((v) => !v)}
            title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
            className="p-2 rounded-full border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user && (
            <div className="flex items-center gap-2 pl-2 border-l border-zinc-200 dark:border-zinc-800">
              <div className="hidden sm:block text-right">
                <div className="text-xs font-bold text-zinc-900 dark:text-white leading-tight">
                  {user.username || user.email || user.phone || 'Admin'}
                </div>
                <div className="text-[10px] uppercase tracking-wider font-semibold text-brand-green">
                  {user.role}
                </div>
              </div>
              <button
                type="button"
                onClick={onLogout}
                title="Se déconnecter"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-300 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Déconnexion</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
