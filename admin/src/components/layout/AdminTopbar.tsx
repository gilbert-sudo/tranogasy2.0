import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  ExternalLink,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Settings,
  Sun,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { getPublicSiteUrl, type AdminUser } from '@/lib/adminAuth';
import { useTheme } from '@/hooks/useTheme';
import type { AdminPage } from './AdminSidebar';

interface AdminTopbarProps {
  user: AdminUser;
  activePage: AdminPage;
  onMenuClick: () => void;
  onSelectPage: (page: AdminPage) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
  isLive: boolean;
  runActive: boolean;
  runPercent: number | null;
  statusHeadline: string | null;
  onLogout: () => void;
}

const PAGE_TITLES: Record<AdminPage, string> = {
  dashboard: 'Tableau de bord',
  users: 'Utilisateurs',
  validation: 'Validation des annonces',
  subscriptions: 'Abonnements iOS',
  properties: 'Annonces publiées',
  scraper: 'Activité du scraper',
  groups: 'Groupes Facebook',
  overlap: 'Analyse des doublons',
  settings: 'Paramètres',
};

export default function AdminTopbar({
  user,
  activePage,
  onMenuClick,
  onSelectPage,
  onRefresh,
  isRefreshing,
  isLive,
  runActive,
  runPercent,
  statusHeadline,
  onLogout,
}: AdminTopbarProps) {
  const { theme, toggleTheme } = useTheme();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const displayName = user.username || 'Administrateur';
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-40 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-xl border-b border-slate-200/60 dark:border-slate-800/70 px-4 sm:px-5 lg:px-6 2xl:px-10 py-3 min-h-[68px] flex justify-between items-center transition-colors duration-300">
      {/* Left: Mobile Menu + Live Calm Status Pill */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onMenuClick}
          className="lg:hidden shrink-0 w-10 h-10 flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:text-brand-green-dark bg-white dark:bg-slate-800 shadow-xs border border-slate-200/70 dark:border-slate-700 transition-colors cursor-pointer"
          title="Ouvrir le menu"
        >
          <Menu size={18} />
        </button>

        {/* Live Status Pill (clickable -> goes to Scraper Activity) */}
        <button
          type="button"
          onClick={() => onSelectPage('scraper')}
          className="hidden sm:inline-flex items-center gap-2.5 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs hover:border-brand-green/50 transition-all cursor-pointer max-w-md"
          title="Voir l'activité du scraper en direct"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            {(runActive || isLive) && (
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-green opacity-75" />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                runActive
                  ? 'bg-brand-green'
                  : isLive
                    ? 'bg-emerald-500'
                    : 'bg-amber-400'
              }`}
            />
          </span>
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
            {runActive
              ? `Collecte en cours (${runPercent ?? 5}%)`
              : statusHeadline || (isLive ? 'Scraper actif' : 'Scraper en pause')}
          </span>
        </button>

        <span className="sm:hidden font-display font-bold text-sm text-slate-900 dark:text-white truncate">
          {PAGE_TITLES[activePage]}
        </span>
      </div>

      {/* Right: Actions + Theme + Profile */}
      <div className="flex items-center gap-2.5 sm:gap-3">
        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          className="w-10 h-10 flex items-center justify-center rounded-full text-slate-500 dark:text-slate-300 hover:text-brand-green-dark dark:hover:text-brand-green bg-white dark:bg-slate-900 shadow-xs border border-slate-200/70 dark:border-slate-800 transition-colors cursor-pointer disabled:opacity-60"
          title="Actualiser les données"
        >
          <RefreshCw size={17} className={isRefreshing ? 'animate-spin' : ''} />
        </motion.button>

        <motion.a
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          href={getPublicSiteUrl()}
          target="_blank"
          rel="noopener noreferrer"
          className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-slate-600 dark:text-slate-200 hover:text-brand-green-dark dark:hover:text-brand-green bg-white dark:bg-slate-900 shadow-xs border border-slate-200/70 dark:border-slate-800 transition-colors"
        >
          <ExternalLink size={14} />
          <span>Site public</span>
        </motion.a>

        <motion.button
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
          type="button"
          onClick={toggleTheme}
          className="w-10 h-10 flex items-center justify-center rounded-full text-slate-500 dark:text-slate-300 hover:text-brand-green-dark dark:hover:text-brand-green bg-white dark:bg-slate-900 shadow-xs border border-slate-200/70 dark:border-slate-800 transition-colors cursor-pointer"
          title={theme === 'light' ? 'Mode sombre' : 'Mode clair'}
        >
          {theme === 'light' ? (
            <Moon size={17} strokeWidth={2.3} />
          ) : (
            <Sun size={17} strokeWidth={2.3} />
          )}
        </motion.button>

        <div className="h-7 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

        {/* Profile Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((o) => !o)}
            className="flex items-center gap-2.5 p-1 pr-2.5 rounded-full hover:bg-white dark:hover:bg-slate-900 transition-colors cursor-pointer group"
          >
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#5d9612] to-[#7cbd1e] text-white font-display font-bold text-sm flex items-center justify-center shadow-sm shrink-0">
              {initial}
            </div>
            <div className="hidden sm:block text-left">
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 leading-tight group-hover:text-brand-green-dark dark:group-hover:text-brand-green transition-colors">
                  {displayName}
                </span>
                <ChevronDown
                  size={14}
                  className={`text-slate-400 transition-transform duration-200 ${
                    dropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-brand-green-dark dark:text-brand-green">
                {user.role || 'Admin'}
              </p>
            </div>
          </button>

          <AnimatePresence>
            {dropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.16 }}
                className="absolute right-0 mt-2.5 w-60 bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-slate-200/80 dark:border-slate-800 py-2 z-50 origin-top-right"
              >
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 mb-1.5 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#5d9612] to-[#7cbd1e] text-white font-display font-bold flex items-center justify-center shrink-0">
                    {initial}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-800 dark:text-white truncate">
                      {displayName}
                    </p>
                    <p className="text-xs text-slate-400 truncate">
                      {user.email || user.phone || 'Équipe TranoGasy'}
                    </p>
                  </div>
                </div>

                <div className="px-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onSelectPage('scraper');
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-green-dark dark:hover:text-brand-green hover:bg-brand-green/10 rounded-2xl transition-colors cursor-pointer"
                  >
                    <Activity size={15} />
                    Activité du scraper
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onSelectPage('settings');
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-brand-green-dark dark:hover:text-brand-green hover:bg-brand-green/10 rounded-2xl transition-colors cursor-pointer"
                  >
                    <Settings size={15} />
                    Paramètres
                  </button>
                </div>

                <div className="my-1.5 border-t border-slate-100 dark:border-slate-800" />

                <div className="px-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onLogout();
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-2xl transition-colors cursor-pointer"
                  >
                    <LogOut size={15} />
                    Déconnexion
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
