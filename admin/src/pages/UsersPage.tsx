import React, { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Eye,
  Heart,
  History,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Unlock,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { HudToast } from '@/components/admin/scraper/FloatingOperationHud';
import UserDetailDrawer from '@/components/admin/users/UserDetailDrawer';
import {
  adminUsersService,
  type AdminUserListItem,
  type AdminUserSegment,
  type AdminUserSort,
  type UserLifecycleTag,
  type UsersAnalyticsResponse,
} from '@/services/users.service';

interface UsersPageProps {
  refreshNonce: number;
  onPushToast: (
    toast: Omit<HudToast, 'id'> & { id?: string },
    autoHideMs?: number,
  ) => string;
}

function formatMga(amount: number): string {
  return `${Number(amount || 0).toLocaleString('fr-FR')} Ar`;
}

function formatShortDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatRelativeAgo(value?: string | null): string {
  if (!value) return 'Jamais';
  const diffMs = Date.now() - new Date(value).getTime();
  if (diffMs < 0) return 'À l’instant';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `Il y a ${Math.max(1, mins)} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Il y a ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Il y a ${days}j`;
  const months = Math.floor(days / 30);
  return `Il y a ${months} mois`;
}

function formatRemainingShort(value?: string | null): string | null {
  if (!value) return null;
  const diffMs = new Date(value).getTime() - Date.now();
  if (diffMs <= 0) return 'Expiré';
  const hours = Math.floor(diffMs / 3600000);
  const days = Math.floor(hours / 24);
  if (days > 0) return `${days}j ${hours % 24}h`;
  if (hours > 0) return `${hours}h`;
  return `${Math.max(1, Math.floor(diffMs / 60000))} min`;
}

function getLifecyclePill(tag: UserLifecycleTag): {
  label: string;
  className: string;
} {
  switch (tag) {
    case 'new':
      return {
        label: 'Nouveau',
        className:
          'bg-brand-green/15 text-brand-green-dark dark:text-brand-green',
      };
    case 'old_active':
      return {
        label: 'Ancien actif',
        className: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
      };
    case 'old_inactive':
      return {
        label: 'Ancien inactif',
        className:
          'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
      };
    case 'banned':
      return {
        label: 'Suspendu',
        className: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
      };
    case 'shadow':
      return {
        label: 'Shadow FB',
        className: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
      };
  }
}

export default function UsersPage({
  refreshNonce,
  onPushToast,
}: UsersPageProps) {
  const [days, setDays] = useState<number>(30);
  const [chartMode, setChartMode] = useState<'daily' | 'cumulative'>('daily');

  const [analytics, setAnalytics] = useState<UsersAnalyticsResponse | null>(
    null,
  );
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [segment, setSegment] = useState<AdminUserSegment>('all');
  const [sort, setSort] = useState<AdminUserSort>('newest');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [users, setUsers] = useState<AdminUserListItem[]>([]);
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const res = await adminUsersService.getAnalytics(days);
      setAnalytics(res);
    } catch (err) {
      setAnalyticsError(
        (err as Error).message ||
          'Impossible de charger les statistiques utilisateurs.',
      );
    } finally {
      setAnalyticsLoading(false);
    }
  }, [days]);

  const loadUsers = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) setRefreshing(true);
      else setListLoading(true);
      setListError(null);
      try {
        const res = await adminUsersService.listUsers({
          segment,
          search: debouncedSearch,
          sort,
          page,
          limit: 15,
        });
        setUsers(res.items);
        setTotalUsers(res.total);
        setTotalPages(res.totalPages);
      } catch (err) {
        setListError(
          (err as Error).message || 'Impossible de charger les utilisateurs.',
        );
      } finally {
        setListLoading(false);
        setRefreshing(false);
      }
    },
    [segment, debouncedSearch, sort, page],
  );

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics, refreshNonce]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers, refreshNonce]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadAnalytics(), loadUsers({ silent: true })]);
    setRefreshing(false);
  };

  const s = analytics?.summary;
  const dailySeries = analytics?.dailySeries ?? [];
  const ageCohorts = analytics?.ageCohorts ?? [];
  const lifecycleBreakdown = analytics?.lifecycleBreakdown ?? [];
  const subscriptionBreakdown = analytics?.subscriptionBreakdown ?? [];
  const topLocations = analytics?.topLocations ?? [];

  const totalLifecycleCount = Math.max(
    1,
    lifecycleBreakdown.reduce((acc, item) => acc + item.value, 0),
  );

  const totalSubBreakdown = Math.max(
    1,
    subscriptionBreakdown.reduce((acc, item) => acc + item.value, 0),
  );

  const totalActiveSubs =
    (s?.activeSubscriptionsCount ?? 0) + (s?.activeAssistanceCount ?? 0);

  const segmentTabs: Array<{
    id: AdminUserSegment;
    label: string;
    count?: number;
  }> = [
    { id: 'all', label: 'Tous', count: s?.totalUsers },
    { id: 'new', label: 'Nouveaux (< 30j)', count: s?.newLast30d },
    { id: 'current', label: 'Actifs (30j)', count: s?.active30d },
    { id: 'old_active', label: 'Anciens actifs', count: s?.oldUsersReturning },
    {
      id: 'old_inactive',
      label: 'Anciens inactifs',
      count: s?.oldUsersInactive,
    },
    { id: 'subscribed', label: 'Abonnés', count: totalActiveSubs },
    { id: 'banned', label: 'Suspendus', count: s?.bannedCount },
    { id: 'admins', label: 'Admins', count: s?.adminCount },
    { id: 'shadow', label: 'Shadow FB', count: s?.shadowAccountsCount },
  ];

  const maxLocationCount = Math.max(
    1,
    ...topLocations.map((loc) => loc.count || 0),
  );

  return (
    <div className="space-y-6">
      {/* Sticky Tier 2 Page Header */}
      <div className="sticky top-[68px] z-30 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-xl py-4 -mx-4 px-4 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6 2xl:-mx-10 2xl:px-10 border-b border-slate-200/60 dark:border-slate-800/60 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-brand-green text-white">
              <Sparkles size={11} />
              Communauté &amp; CRM
            </span>
            <span className="text-xs font-semibold text-slate-400">
              • Nouveaux, anciens &amp; utilisateurs actuels
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-display font-black text-slate-900 dark:text-white tracking-tight">
            Utilisateurs
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Selector Pill */}
          <div className="inline-flex items-center p-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
            {[7, 14, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  days === d
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                {d} jours
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={refreshing || analyticsLoading}
            onClick={() => void handleManualRefresh()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-800 hover:border-brand-green/50 shadow-xs transition-all cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              size={14}
              className={refreshing || analyticsLoading ? 'animate-spin' : ''}
            />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      {analyticsError && (
        <div className="px-5 py-4 rounded-3xl text-xs font-semibold flex items-center justify-between bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200 border border-rose-200 dark:border-rose-900">
          <span>{analyticsError}</span>
          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="px-4 py-1.5 rounded-full bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* 4-Column Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* KPI 1: Current / Active Users (Hero Brand Gradient) */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.04 }}
          onClick={() => {
            setSegment('current');
            setPage(1);
          }}
          className="cursor-pointer group bg-gradient-to-br from-[#4f830e] via-[#68a614] to-[#7cbd1e] rounded-3xl p-5 text-white relative overflow-hidden shadow-xl shadow-brand-green/25 hover:shadow-brand-green/40 transition-all"
        >
          <div className="absolute right-0 top-0 w-36 h-36 bg-white/15 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
          <div className="flex justify-between items-start relative z-10">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm">
                <Users size={16} />
              </div>
              <span className="text-xs font-bold opacity-95">
                Utilisateurs actuels
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-white/20 backdrop-blur-sm">
              {s?.active24h ?? 0} actif(s) 24h
            </span>
          </div>
          <div className="mt-4 mb-3 text-4xl font-display font-black tracking-tight relative z-10">
            {analyticsLoading && !s
              ? '—'
              : (s?.currentUsers ?? 0).toLocaleString('fr-FR')}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold relative z-10">
            <span className="bg-white/15 px-2.5 py-0.5 rounded-full backdrop-blur-sm">
              7j : {s?.active7d ?? 0}
            </span>
            <span className="bg-white/15 px-2.5 py-0.5 rounded-full backdrop-blur-sm">
              30j : {s?.active30d ?? 0}
            </span>
            <span className="opacity-85 ml-auto text-[10px]">
              +{s?.shadowAccountsCount ?? 0} Shadow FB
            </span>
          </div>
        </motion.div>

        {/* KPI 2: New Users */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
          onClick={() => {
            setSegment('new');
            setPage(1);
          }}
          className="cursor-pointer bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-200/70 dark:border-slate-800 hover:shadow-md hover:border-brand-green/50 transition-all"
        >
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-sm">
                <UserPlus size={17} />
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Nouveaux ({days}j)
              </span>
            </div>
            <span
              className={`inline-flex items-center gap-0.5 px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                (s?.growthPct ?? 0) >= 0
                  ? 'bg-emerald-500 text-white'
                  : 'bg-rose-500 text-white'
              }`}
            >
              {(s?.growthPct ?? 0) >= 0 ? (
                <TrendingUp size={10} />
              ) : (
                <TrendingDown size={10} />
              )}
              {(s?.growthPct ?? 0) >= 0 ? '+' : ''}
              {s?.growthPct ?? 0}%
            </span>
          </div>
          <div className="mt-4 mb-3 text-4xl font-display font-black text-slate-900 dark:text-white tracking-tight">
            {analyticsLoading && !s
              ? '—'
              : (s?.newInPeriod ?? 0).toLocaleString('fr-FR')}
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
              +{s?.newToday ?? 0} aujourd&apos;hui
            </span>
            <span>({s?.newLast7d ?? 0} sur 7j)</span>
          </div>
        </motion.div>

        {/* KPI 3: Old Users (> 30 days) */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.16 }}
          onClick={() => {
            setSegment('old_active');
            setPage(1);
          }}
          className="cursor-pointer bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-200/70 dark:border-slate-800 hover:shadow-md hover:border-sky-400/60 transition-all"
        >
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-sky-500 text-white flex items-center justify-center shadow-sm">
                <History size={17} />
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Anciens (&gt; 30j)
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-sky-500/15 text-sky-700 dark:text-sky-300">
              Rétention {s?.retentionRatePct ?? 0}%
            </span>
          </div>
          <div className="mt-4 mb-3 text-4xl font-display font-black text-slate-900 dark:text-white tracking-tight">
            {analyticsLoading && !s
              ? '—'
              : (s?.oldUsersTotal ?? 0).toLocaleString('fr-FR')}
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500 text-white">
              {s?.oldUsersReturning ?? 0} fidèles
            </span>
            <span>• {s?.oldUsersInactive ?? 0} inactifs</span>
          </div>
        </motion.div>

        {/* KPI 4: Subscriptions & Revenue */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.22 }}
          onClick={() => {
            setSegment('subscribed');
            setPage(1);
          }}
          className="cursor-pointer bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-200/70 dark:border-slate-800 hover:shadow-md hover:border-purple-400/60 transition-all"
        >
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-purple-600 text-white flex items-center justify-center shadow-sm">
                <CreditCard size={17} />
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Abonnements actifs
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-500/15 text-purple-700 dark:text-purple-300">
              {s?.payingUsersCount ?? 0} payeur(s)
            </span>
          </div>
          <div className="mt-4 mb-3 text-4xl font-display font-black text-slate-900 dark:text-white tracking-tight">
            {analyticsLoading && !s ? '—' : totalActiveSubs.toLocaleString('fr-FR')}
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            <span className="font-black text-slate-800 dark:text-slate-200">
              {formatMga(s?.totalConfirmedRevenueMga ?? 0)}
            </span>
            <span>au total</span>
          </div>
        </motion.div>
      </div>

      {/* Charts Row 1: User Growth & Activity Chart + Lifecycle Breakdown Donut */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Main Time-Series Chart */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.12 }}
          className="xl:col-span-8 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {chartMode === 'daily'
                  ? 'Inscriptions & activité quotidienne'
                  : 'Croissance cumulée des utilisateurs'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {chartMode === 'daily'
                  ? `Nouveaux inscrits, utilisateurs actifs et anciens de retour sur ${days} jours (heure de Tana)`
                  : `Évolution du nombre total de comptes réels sur les ${days} derniers jours`}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center p-1 rounded-full bg-slate-100 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setChartMode('daily')}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                    chartMode === 'daily'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Flux quotidien
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('cumulative')}
                  className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                    chartMode === 'cumulative'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Cumulé
                </button>
              </div>
            </div>
          </div>

          {chartMode === 'daily' && (
            <div className="flex flex-wrap items-center gap-4 text-xs font-bold mb-3">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-green" />
                Nouveaux inscrits
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                Actifs du jour
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                Anciens revenus
              </span>
            </div>
          )}

          <div className="h-[280px] w-full">
            {dailySeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {analyticsLoading
                  ? 'Chargement des graphiques...'
                  : 'Aucune donnée disponible pour cette période.'}
              </div>
            ) : chartMode === 'daily' ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={dailySeries}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="usrNewGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7cbd1e" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#7cbd1e" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient
                      id="usrActiveGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient
                      id="usrReturnGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e2e8f0"
                    strokeOpacity={0.5}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload;
                      return (
                        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl p-3.5 shadow-xl border border-slate-200/80 dark:border-slate-700 text-xs space-y-1.5 min-w-[190px]">
                          <p className="font-display font-bold text-slate-900 dark:text-white capitalize">
                            {pt.weekday} {pt.label}
                          </p>
                          <div className="flex justify-between gap-4 text-emerald-600 dark:text-emerald-400">
                            <span>Nouveaux inscrits</span>
                            <span className="font-black">+{pt.newUsers}</span>
                          </div>
                          <div className="flex justify-between gap-4 text-sky-600 dark:text-sky-400">
                            <span>Actifs ce jour</span>
                            <span className="font-black">{pt.activeUsers}</span>
                          </div>
                          <div className="flex justify-between gap-4 text-purple-600 dark:text-purple-400">
                            <span>Anciens revenus</span>
                            <span className="font-black">
                              {pt.returningOldUsers}
                            </span>
                          </div>
                          {pt.revenueMga > 0 && (
                            <div className="pt-1 border-t border-slate-100 dark:border-slate-800 flex justify-between gap-4 text-slate-600 dark:text-slate-300">
                              <span>Revenus ({pt.confirmedPayments})</span>
                              <span className="font-black">
                                {formatMga(pt.revenueMga)}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="activeUsers"
                    stroke="#0ea5e9"
                    strokeWidth={2.5}
                    fill="url(#usrActiveGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="newUsers"
                    stroke="#7cbd1e"
                    strokeWidth={2.5}
                    fill="url(#usrNewGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="returningOldUsers"
                    stroke="#8b5cf6"
                    strokeWidth={2}
                    strokeDasharray="4 3"
                    fill="url(#usrReturnGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={dailySeries}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="usrCumulativeGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#7cbd1e" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#7cbd1e" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e2e8f0"
                    strokeOpacity={0.5}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload;
                      return (
                        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl p-3.5 shadow-xl border border-slate-200/80 dark:border-slate-700 text-xs space-y-1.5 min-w-[180px]">
                          <p className="font-display font-bold text-slate-900 dark:text-white capitalize">
                            {pt.weekday} {pt.label}
                          </p>
                          <div className="flex justify-between gap-4 text-brand-green-dark dark:text-brand-green">
                            <span>Total cumulé</span>
                            <span className="font-black">
                              {pt.cumulativeUsers.toLocaleString('fr-FR')}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 text-slate-500 dark:text-slate-400">
                            <span>Nouveaux ce jour</span>
                            <span className="font-bold">+{pt.newUsers}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="cumulativeUsers"
                    stroke="#5d9612"
                    strokeWidth={3}
                    fill="url(#usrCumulativeGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* Lifecycle Donut Chart: New vs Old Active vs Old Inactive vs Banned */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.18 }}
          className="xl:col-span-4 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between"
        >
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Nouveaux vs Anciens
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Répartition du cycle de vie des comptes réels
            </p>
          </div>

          <div className="relative h-[195px] w-full flex items-center justify-center my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    lifecycleBreakdown.some((i) => i.value > 0)
                      ? lifecycleBreakdown
                      : [{ key: 'empty', label: 'Aucun', value: 1, color: '#e2e8f0' }]
                  }
                  cx="50%"
                  cy="50%"
                  innerRadius={56}
                  outerRadius={82}
                  paddingAngle={3}
                  dataKey="value"
                  stroke="none"
                  cornerRadius={8}
                >
                  {(lifecycleBreakdown.some((i) => i.value > 0)
                    ? lifecycleBreakdown
                    : [{ key: 'empty', color: '#e2e8f0' }]
                  ).map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown, _name: unknown, item: any) => [
                    `${Number(value || 0).toLocaleString('fr-FR')} utilisateur(s)`,
                    item?.payload?.label || '',
                  ]}
                  contentStyle={{
                    borderRadius: '14px',
                    border: '1px solid rgba(148,163,184,0.25)',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-display font-black text-slate-900 dark:text-white">
                {(s?.totalUsers ?? 0).toLocaleString('fr-FR')}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Comptes réels
              </span>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800">
            {lifecycleBreakdown.map((item) => {
              const pct = Math.round((item.value / totalLifecycleCount) * 100);
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.label}
                  </span>
                  <span className="font-black text-slate-900 dark:text-white">
                    {item.value.toLocaleString('fr-FR')}{' '}
                    <span className="text-[11px] font-semibold text-slate-400">
                      ({pct}%)
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>

      {/* Charts Row 2: Account Age Cohorts + Subscriptions & Activity Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Account Age Cohorts Grouped Bar Chart */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.2 }}
          className="xl:col-span-7 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Cohortes d&apos;ancienneté des comptes
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Comparaison entre inscrits totaux, actifs récents (30j) et abonnés par tranche d&apos;âge
              </p>
            </div>
            <div className="flex items-center gap-3.5 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                Total
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-green" />
                Actifs 30j
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                Abonnés
              </span>
            </div>
          </div>

          <div className="h-[250px] w-full">
            {ageCohorts.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Aucune cohorte disponible.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={ageCohorts}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  barGap={4}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e2e8f0"
                    strokeOpacity={0.5}
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                    tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(124, 189, 30, 0.06)', radius: 12 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload;
                      const activeRate =
                        pt.total > 0
                          ? Math.round((pt.active30d / pt.total) * 100)
                          : 0;
                      return (
                        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl p-3.5 shadow-xl border border-slate-200/80 dark:border-slate-700 text-xs space-y-1.5 min-w-[180px]">
                          <p className="font-display font-bold text-slate-900 dark:text-white">
                            Ancienneté : {pt.label}
                          </p>
                          <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-300">
                            <span>Total comptes</span>
                            <span className="font-black text-slate-900 dark:text-white">
                              {pt.total}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 text-emerald-600 dark:text-emerald-400">
                            <span>Actifs (30j)</span>
                            <span className="font-black">
                              {pt.active30d} ({activeRate}%)
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 text-purple-600 dark:text-purple-400">
                            <span>Abonnés actifs</span>
                            <span className="font-black">{pt.subscribed}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="total"
                    name="Total"
                    fill="#cbd5e1"
                    radius={[8, 8, 8, 8]}
                    maxBarSize={24}
                  />
                  <Bar
                    dataKey="active30d"
                    name="Actifs 30j"
                    fill="#7cbd1e"
                    radius={[8, 8, 8, 8]}
                    maxBarSize={24}
                  />
                  <Bar
                    dataKey="subscribed"
                    name="Abonnés"
                    fill="#8b5cf6"
                    radius={[8, 8, 8, 8]}
                    maxBarSize={24}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* Subscriptions, Engagement & Top Locations */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.26 }}
          className="xl:col-span-5 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between gap-5"
        >
          {/* Subscriptions Stacked Bar */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Abonnements &amp; Activités
              </h2>
              <span className="text-[11px] font-bold text-brand-green-dark dark:text-brand-green">
                {formatMga(s?.periodRevenueMga ?? 0)} ({days}j)
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex mb-3">
              {subscriptionBreakdown.map((item) => {
                const widthPct = (item.value / totalSubBreakdown) * 100;
                if (widthPct <= 0) return null;
                return (
                  <div
                    key={item.key}
                    style={{
                      width: `${Math.max(widthPct, 2)}%`,
                      backgroundColor: item.color,
                    }}
                    title={`${item.label}: ${item.value}`}
                    className="h-full transition-all duration-500"
                  />
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              {subscriptionBreakdown.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800/50"
                >
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-black text-slate-900 dark:text-white shrink-0">
                    {item.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Platform Activity Summary Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-brand-green/15 text-brand-green-dark dark:text-brand-green flex items-center justify-center shrink-0">
                <Building2 size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-display font-black text-slate-900 dark:text-white">
                  {(s?.totalListingsByRealUsers ?? 0).toLocaleString('fr-FR')}
                </p>
                <p className="text-[10px] font-bold text-slate-400 truncate">
                  Annonces ({s?.realUsersWithListings ?? 0} auteurs)
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <Heart size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-display font-black text-slate-900 dark:text-white">
                  {(s?.totalFavorites ?? 0).toLocaleString('fr-FR')}
                </p>
                <p className="text-[10px] font-bold text-slate-400 truncate">
                  Favoris enregistrés
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <MessageSquare size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-display font-black text-slate-900 dark:text-white">
                  {(s?.totalComments ?? 0).toLocaleString('fr-FR')}
                </p>
                <p className="text-[10px] font-bold text-slate-400 truncate">
                  Commentaires
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Bell size={15} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-display font-black text-slate-900 dark:text-white">
                  {(s?.pushEnabledCount ?? 0).toLocaleString('fr-FR')}
                </p>
                <p className="text-[10px] font-bold text-slate-400 truncate">
                  Push mobile actif
                </p>
              </div>
            </div>
          </div>

          {/* Top Locations */}
          {topLocations.length > 0 && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <MapPin size={12} />
                Principales localisations déclarées
              </p>
              <div className="space-y-1.5">
                {topLocations.slice(0, 4).map((loc) => (
                  <div key={loc.name} className="flex items-center gap-2.5 text-xs">
                    <span className="w-28 truncate font-semibold text-slate-700 dark:text-slate-300">
                      {loc.name}
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        style={{
                          width: `${Math.max(8, Math.round((loc.count / maxLocationCount) * 100))}%`,
                        }}
                        className="h-full rounded-full bg-gradient-to-r from-[#5d9612] to-[#8fd12b]"
                      />
                    </div>
                    <span className="w-8 text-right font-black text-slate-900 dark:text-white">
                      {loc.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {/* User Directory & Explorer Table */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-sm border border-slate-200/70 dark:border-slate-800 overflow-hidden">
        {/* Table Header & Controls */}
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-slate-800 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Annuaire des utilisateurs
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {totalUsers.toLocaleString('fr-FR')} utilisateur
                {totalUsers > 1 ? 's' : ''} correspondant à ce filtre — cliquez sur un profil pour voir son dossier complet
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              {/* Search Box */}
              <div className="relative">
                <Search
                  size={15}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Nom, téléphone, email, ville..."
                  className="w-full sm:w-64 pl-9 pr-4 py-2 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-green/40"
                />
              </div>

              {/* Sort Select */}
              <select
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as AdminUserSort);
                  setPage(1);
                }}
                className="px-4 py-2 rounded-full bg-slate-50 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-green/40 cursor-pointer"
              >
                <option value="newest">Inscriptions récentes</option>
                <option value="oldest">Comptes les plus anciens</option>
                <option value="last_active">Dernière connexion</option>
                <option value="most_spent">Plus gros dépensiers</option>
                <option value="most_listings">Plus d&apos;annonces</option>
              </select>
            </div>
          </div>

          {/* Segment Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {segmentTabs.map((tab) => {
              const active = segment === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSegment(tab.id);
                    setPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                        active
                          ? 'bg-white/20 dark:bg-slate-900/20'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {tab.count.toLocaleString('fr-FR')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Table Body */}
        {listError && (
          <div className="p-6 text-center text-xs font-semibold text-rose-600 dark:text-rose-400">
            {listError}
          </div>
        )}

        {listLoading ? (
          <div className="py-16 flex items-center justify-center gap-2.5 text-sm font-semibold text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-brand-green" />
            Chargement des comptes utilisateurs...
          </div>
        ) : users.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400">
            Aucun utilisateur trouvé pour ces critères.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                  <th className="py-3.5 px-5">Utilisateur</th>
                  <th className="py-3.5 px-4">Inscription &amp; Activité</th>
                  <th className="py-3.5 px-4">Abonnement</th>
                  <th className="py-3.5 px-4">Activités &amp; Dépenses</th>
                  <th className="py-3.5 px-5 text-right">Dossier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {users.map((u) => {
                  const lifecycle = getLifecyclePill(u.lifecycleTag);
                  const remainingSub = formatRemainingShort(
                    u.subscriptionExpiresAt,
                  );
                  const remainingAssist = formatRemainingShort(
                    u.assistanceExpiresAt,
                  );

                  return (
                    <tr
                      key={u._id}
                      onClick={() => setSelectedUserId(u._id)}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer group"
                    >
                      {/* User Info */}
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3 min-w-[210px]">
                          {u.avatar ? (
                            <img
                              src={u.avatar}
                              alt={u.username}
                              className="w-10 h-10 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#5d9612] to-[#7cbd1e] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                              {u.username.charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 dark:text-white truncate max-w-[160px] group-hover:text-brand-green-dark dark:group-hover:text-brand-green transition-colors">
                                {u.username}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-black ${lifecycle.className}`}
                              >
                                {lifecycle.label}
                              </span>
                              {(u.role === 'admin' ||
                                u.role === 'superadmin') && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-purple-500/15 text-purple-700 dark:text-purple-300">
                                  <Shield size={9} />
                                  {u.role}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {u.phone && (
                                <span className="inline-flex items-center gap-1">
                                  <Phone size={10} />
                                  {u.phone}
                                </span>
                              )}
                              {u.location && (
                                <span className="inline-flex items-center gap-1 truncate max-w-[120px]">
                                  <MapPin size={10} />
                                  {u.location}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Dates & Last Active */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          Inscrit le {formatShortDate(u.created_at)}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={11} />
                            {formatRelativeAgo(
                              u.lastConnectedAt || u.created_at,
                            )}
                          </span>
                          {u.hasPushTokens && (
                            <span
                              title={`${u.fcmTokenCount} appareil(s) push`}
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[9px] font-black"
                            >
                              <Bell size={9} />
                              Push
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Subscription */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          {u.subscriptionStatus === 'active' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500 text-white">
                              <Unlock size={10} />
                              {u.subscriptionPlanLabel || 'Contacts actifs'}
                              {remainingSub ? ` • ${remainingSub}` : ''}
                            </span>
                          ) : u.assistanceStatus === 'active' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-600 text-white">
                              <Smartphone size={10} />
                              {u.assistancePlanLabel || 'Assistance iOS'}
                              {remainingAssist ? ` • ${remainingAssist}` : ''}
                            </span>
                          ) : u.subscriptionStatus === 'expired' ||
                            u.assistanceStatus === 'expired' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              Expiré
                            </span>
                          ) : (
                            <span className="text-[11px] font-medium text-slate-400">
                              Gratuit
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Activity & Spending */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2.5 text-[11px] font-bold text-slate-700 dark:text-slate-300">
                          <span
                            title="Annonces publiées"
                            className="inline-flex items-center gap-1"
                          >
                            <Building2 size={12} className="text-brand-green" />
                            {u.activity.propertiesCount}
                          </span>
                          <span
                            title="Favoris"
                            className="inline-flex items-center gap-1"
                          >
                            <Heart size={12} className="text-rose-500" />
                            {u.activity.favoritesCount}
                          </span>
                          <span
                            title="Commentaires"
                            className="inline-flex items-center gap-1"
                          >
                            <MessageSquare size={12} className="text-sky-500" />
                            {u.activity.commentsCount}
                          </span>
                        </div>
                        {u.activity.totalSpentMga > 0 && (
                          <div className="text-[11px] font-black text-purple-600 dark:text-purple-400 mt-0.5">
                            {formatMga(u.activity.totalSpentMga)} (
                            {u.activity.confirmedPaymentsCount})
                          </div>
                        )}
                      </td>

                      {/* Action */}
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedUserId(u._id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 group-hover:bg-brand-green group-hover:text-white transition-colors cursor-pointer"
                        >
                          <Eye size={13} />
                          <span>Détails</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="px-5 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Page {page} sur {totalPages} ({totalUsers.toLocaleString('fr-FR')}{' '}
              résultats)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft size={14} />
                Précédent
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Suivant
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* User Detail Slide-Over Drawer */}
      <UserDetailDrawer
        userId={selectedUserId}
        onClose={() => setSelectedUserId(null)}
        onUserUpdated={() => {
          void loadUsers({ silent: true });
          void loadAnalytics();
        }}
        onPushToast={onPushToast}
      />
    </div>
  );
}
