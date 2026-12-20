import React from 'react';
import {
  Activity,
  Building2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Home,
  Layers,
  Loader2,
  LogOut,
  Play,
  Settings,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';

export type AdminPage =
  | 'dashboard'
  | 'users'
  | 'validation'
  | 'subscriptions'
  | 'properties'
  | 'scraper'
  | 'groups'
  | 'overlap'
  | 'settings';

interface AdminSidebarProps {
  activePage: AdminPage;
  onSelectPage: (page: AdminPage) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  pendingCount: number;
  pendingIosSubscriptionsCount: number;
  activeGroupsCount: number;
  totalGroupsCount: number;
  isLive: boolean;
  runActive: boolean;
  runPercent: number | null;
  onRunNow: () => void;
  onLogout: () => void;
}

interface NavItem {
  id: AdminPage;
  label: string;
  icon: React.ReactNode;
  badge?: string | number | null;
  badgeVariant?: 'amber' | 'green' | 'slate';
  pulseDot?: boolean;
}

export default function AdminSidebar({
  activePage,
  onSelectPage,
  isOpen,
  setIsOpen,
  isCollapsed,
  onToggleCollapse,
  pendingCount,
  pendingIosSubscriptionsCount,
  activeGroupsCount,
  totalGroupsCount,
  isLive,
  runActive,
  runPercent,
  onRunNow,
  onLogout,
}: AdminSidebarProps) {
  const mainItems: NavItem[] = [
    {
      id: 'dashboard',
      label: 'Tableau de bord',
      icon: <Home size={20} />,
    },
    {
      id: 'users',
      label: 'Utilisateurs',
      icon: <Users size={20} />,
    },
    {
      id: 'validation',
      label: 'Validation',
      icon: <CheckSquare size={20} />,
      badge: pendingCount > 0 ? pendingCount : null,
      badgeVariant: 'amber',
    },
    {
      id: 'subscriptions',
      label: 'Abonnements iOS',
      icon: <Smartphone size={20} />,
      badge:
        pendingIosSubscriptionsCount > 0 ? pendingIosSubscriptionsCount : null,
      badgeVariant: 'amber',
      pulseDot: pendingIosSubscriptionsCount > 0,
    },
    {
      id: 'properties',
      label: 'Annonces publiées',
      icon: <Building2 size={20} />,
    },
  ];

  const scraperItems: NavItem[] = [
    {
      id: 'scraper',
      label: 'Activité scraper',
      icon: <Activity size={20} />,
      pulseDot: runActive || isLive,
      badge: runActive ? `${runPercent ?? 5}%` : null,
      badgeVariant: 'green',
    },
    {
      id: 'groups',
      label: 'Groupes Facebook',
      icon: <Layers size={20} />,
      badge: totalGroupsCount > 0 ? `${activeGroupsCount}/${totalGroupsCount}` : null,
      badgeVariant: 'slate',
    },
    {
      id: 'overlap',
      label: 'Analyse doublons',
      icon: <GitCompare size={20} />,
    },
  ];

  const handleNav = (page: AdminPage) => {
    onSelectPage(page);
    setIsOpen(false);
  };

  const renderNavItem = (item: NavItem) => {
    const isActive = activePage === item.id;
    const badgeClasses =
      item.badgeVariant === 'amber'
        ? 'bg-amber-500 text-white'
        : item.badgeVariant === 'green'
          ? 'bg-brand-green text-white'
          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200';

    return (
      <li key={item.id} className="w-full">
        <button
          type="button"
          onClick={() => handleNav(item.id)}
          title={isCollapsed ? item.label : undefined}
          className={`relative w-full flex items-center rounded-2xl transition-all duration-200 group overflow-hidden cursor-pointer ${
            isCollapsed
              ? 'justify-center p-3'
              : 'justify-between px-3.5 py-2.5 2xl:py-3'
          } ${
            isActive
              ? 'text-slate-900 dark:text-white font-bold bg-brand-green/12 dark:bg-brand-green/20'
              : 'text-slate-500 dark:text-slate-400 font-semibold hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
          }`}
        >
          {/* Active vertical pill indicator */}
          <div
            className={`absolute left-0 top-1/2 -translate-y-1/2 w-1.5 h-6 bg-gradient-to-b from-[#8fd12b] to-[#5d9612] rounded-r-full transition-all duration-200 ${
              isActive
                ? 'opacity-100 translate-x-0'
                : 'opacity-0 -translate-x-full'
            }`}
          />

          <div
            className={`flex items-center min-w-0 ${
              isCollapsed ? 'justify-center' : 'gap-3.5'
            }`}
          >
            <div
              className={`relative flex items-center justify-center transition-transform duration-200 shrink-0 ${
                isActive
                  ? 'text-brand-green-dark dark:text-brand-green scale-105'
                  : 'group-hover:scale-110'
              }`}
            >
              {item.icon}
              {item.pulseDot && (
                <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-green opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-brand-green border-2 border-white dark:border-slate-900" />
                </span>
              )}
            </div>

            {!isCollapsed && (
              <span className="text-[13px] 2xl:text-[14px] tracking-wide truncate">
                {item.label}
              </span>
            )}
          </div>

          {!isCollapsed && item.badge !== null && item.badge !== undefined && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${badgeClasses}`}
            >
              {item.badge}
            </span>
          )}
        </button>
      </li>
    );
  };

  return (
    <aside
      className={`fixed inset-y-0 left-0 bg-white dark:bg-slate-900 border-r border-slate-200/70 dark:border-slate-800 flex flex-col z-50 transition-all duration-300 lg:translate-x-0 ${
        isOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
      } ${
        isCollapsed
          ? 'w-72 lg:w-20 p-3 sm:p-3.5 items-center'
          : 'w-72 lg:w-64 2xl:w-72 p-5 2xl:p-6'
      }`}
    >
      {/* Brand Logo & Collapse Toggle */}
      <div
        className={`flex items-center mb-6 sm:mb-7 w-full ${
          isCollapsed
            ? 'justify-center flex-col gap-3'
            : 'justify-between px-1'
        }`}
      >
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="cursor-pointer flex items-center gap-3 min-w-0 text-left group"
          title="TranoGasy Admin"
        >
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#5d9612] via-[#7cbd1e] to-[#8fd12b] text-white flex items-center justify-center shadow-lg shadow-brand-green/25 group-hover:scale-105 transition-transform shrink-0">
            <ShieldCheck size={20} strokeWidth={2.5} />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-display font-black text-base text-slate-900 dark:text-white tracking-tight truncate">
                  TranoGasy
                </span>
                <span className="px-2 py-0.5 rounded-full bg-brand-green text-white text-[9px] font-black uppercase tracking-wider">
                  Admin
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-400 truncate">
                Gestion immobilière
              </p>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          className={`hidden lg:flex items-center justify-center w-8 h-8 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-500 hover:text-brand-green-dark dark:hover:text-brand-green transition-all cursor-pointer ${
            isCollapsed ? 'mt-1' : ''
          }`}
          title={isCollapsed ? 'Déplier le menu' : 'Réduire le menu'}
          aria-label={isCollapsed ? 'Déplier le menu' : 'Réduire le menu'}
        >
          {isCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-6 w-full">
        <nav className="w-full">
          {!isCollapsed && (
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2.5 px-3">
              Principal
            </p>
          )}
          <ul className="flex flex-col gap-1 w-full">
            {mainItems.map(renderNavItem)}
          </ul>
        </nav>

        <nav className="w-full">
          {!isCollapsed && (
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2.5 px-3">
              Collecte Facebook
            </p>
          )}
          <ul className="flex flex-col gap-1 w-full">
            {scraperItems.map(renderNavItem)}
          </ul>
        </nav>

        <div className="w-full">
          {!isCollapsed && (
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2.5 px-3">
              Système
            </p>
          )}
          <ul className="flex flex-col gap-1 w-full">
            {renderNavItem({
              id: 'settings',
              label: 'Paramètres',
              icon: <Settings size={20} />,
            })}
            <li>
              <button
                type="button"
                onClick={onLogout}
                title={isCollapsed ? 'Déconnexion' : undefined}
                className={`w-full flex items-center rounded-2xl font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer transition-all duration-200 group ${
                  isCollapsed
                    ? 'justify-center p-3'
                    : 'gap-3.5 px-3.5 py-2.5 2xl:py-3'
                }`}
              >
                <div className="transition-transform duration-200 group-hover:-translate-x-1 shrink-0">
                  <LogOut size={20} />
                </div>
                {!isCollapsed && (
                  <span className="text-[13px] 2xl:text-[14px] tracking-wide truncate">
                    Déconnexion
                  </span>
                )}
              </button>
            </li>
          </ul>
        </div>
      </div>

      {/* Bottom Quick Action Widget (Klaus-inspired) */}
      {isCollapsed ? (
        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 w-full flex justify-center shrink-0">
          <button
            type="button"
            disabled={runActive}
            onClick={onRunNow}
            className="w-11 h-11 rounded-2xl bg-gradient-to-r from-[#5d9612] to-[#7cbd1e] hover:from-[#4c7d0e] hover:to-[#68a614] text-white flex items-center justify-center shadow-lg shadow-brand-green/30 hover:scale-105 active:scale-95 transition-all disabled:opacity-60 cursor-pointer"
            title="Lancer une collecte maintenant"
          >
            {runActive ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Play size={18} />
            )}
          </button>
        </div>
      ) : (
        <div className="mt-4 relative overflow-hidden rounded-3xl bg-slate-900 dark:bg-slate-950 text-white p-4 2xl:p-5 shadow-xl shrink-0 w-full border border-slate-800">
          <div className="absolute inset-0 opacity-25 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-brand-green via-slate-900 to-slate-900 pointer-events-none" />
          <div className="absolute -bottom-10 -right-10 w-28 h-28 bg-brand-green rounded-full blur-3xl opacity-30 pointer-events-none" />

          <div className="relative z-10 flex flex-col gap-1.5">
            <div className="flex items-center justify-between mb-1">
              <div className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
                <Activity size={16} className="text-brand-green" />
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                  runActive
                    ? 'bg-brand-green text-white'
                    : isLive
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-700 text-slate-200'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full bg-white ${
                    runActive || isLive ? 'animate-pulse' : ''
                  }`}
                />
                {runActive ? 'En cours' : isLive ? 'Actif 24/7' : 'En pause'}
              </span>
            </div>
            <h3 className="font-display font-bold text-xs 2xl:text-sm">
              Collecte rapide
            </h3>
            <p className="text-[11px] text-slate-300 leading-relaxed mb-2">
              {runActive
                ? `Collecte en cours (${runPercent ?? 5}%)...`
                : 'Récupérer les dernières annonces Facebook immédiatement.'}
            </p>
            <button
              type="button"
              disabled={runActive}
              onClick={onRunNow}
              className="w-full py-2.5 bg-gradient-to-r from-[#5d9612] to-[#7cbd1e] hover:from-[#4c7d0e] hover:to-[#68a614] text-white text-xs font-bold rounded-full transition-all duration-200 shadow-lg shadow-brand-green/30 flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-60 cursor-pointer"
            >
              {runActive ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Collecte en cours
                </>
              ) : (
                <>
                  <Play size={14} /> Lancer maintenant
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
