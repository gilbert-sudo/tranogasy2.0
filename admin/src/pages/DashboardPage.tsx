import React from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CheckSquare,
  Clock,
  Gauge,
  Home,
  Layers,
  Loader2,
  Pause,
  Play,
  Smartphone,
  Sparkles,
  TrendingUp,
  Zap,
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
import type {
  FbAnalyticsResponse,
  FbIngestionConfig,
} from '@/services/fbIngestion.service';
import type { AdminPage } from '@/components/layout/AdminSidebar';

interface DashboardPageProps {
  analytics: FbAnalyticsResponse | null;
  analyticsLoading: boolean;
  days: number;
  onChangeDays: (days: number) => void;
  config: FbIngestionConfig | null;
  runActive: boolean;
  pendingIosSubscriptionsCount: number;
  onRunNow: () => void;
  onToggleLive: () => void;
  onNavigate: (page: AdminPage) => void;
}

function formatDurationHuman(seconds: number): string {
  if (!seconds || seconds <= 0) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

function formatCountdownHuman(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds <= 0) return 'imminente';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return `${h}h ${remM}min`;
  }
  return m > 0 ? `${m} min ${s > 0 ? `${s}s` : ''}`.trim() : `${s}s`;
}

export default function DashboardPage({
  analytics,
  analyticsLoading,
  days,
  onChangeDays,
  config,
  runActive,
  pendingIosSubscriptionsCount,
  onRunNow,
  onToggleLive,
  onNavigate,
}: DashboardPageProps) {
  const breakdown = analytics?.breakdown;
  const speed = analytics?.speedMetrics;
  const dailySeries = analytics?.dailySeries ?? [];
  const recentRuns = speed?.recentRuns ?? [];
  const topGroups = analytics?.topGroups ?? [];

  const totalPublished = breakdown?.totalProperties ?? 0;
  const pendingCount = breakdown?.pending ?? 0;
  const housesToday = speed?.housesToday ?? 0;
  const housesYesterday = speed?.housesYesterday ?? 0;
  const avgHousesPerDay = speed?.avgHousesPerDay ?? 0;
  const avgPostsPerMin = speed?.avgPostsPerMin ?? 0;
  const avgDurationSec = speed?.avgDurationSec ?? 0;
  const avgHousesPerRun = speed?.avgHousesPerRun ?? 0;

  const autoApproved = breakdown?.autoApproved ?? 0;
  const manualApproved = breakdown?.manualApproved ?? 0;
  const totalReviewed = autoApproved + manualApproved + (breakdown?.rejected ?? 0);
  const automationPct =
    totalReviewed > 0 ? Math.round((autoApproved / totalReviewed) * 100) : 0;

  const rentCount = breakdown?.rentCount ?? 0;
  const saleCount = breakdown?.saleCount ?? 0;
  const totalTyped = Math.max(1, rentCount + saleCount);
  const rentPct = Math.round((rentCount / totalTyped) * 100);
  const salePct = 100 - rentPct;

  const todayDelta = housesToday - housesYesterday;
  const isLive = Boolean(config?.isLive);
  const diag = config?.schedulerDiagnostics;
  const maxGroupAccepted = Math.max(
    1,
    ...topGroups.map((g) => g.uniqueAccepted || 0),
  );

  return (
    <div className="space-y-6">
      {/* Tier 2 Sticky Page Header (Klaus Standard) */}
      <div className="sticky top-[68px] z-30 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-xl py-4 -mx-4 px-4 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6 2xl:-mx-10 2xl:px-10 border-b border-slate-200/60 dark:border-slate-800/60 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-brand-green text-white">
              <Sparkles size={11} />
              Temps réel
            </span>
            <span className="text-xs font-semibold text-slate-400">
              • TranoGasy Immobilier
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-display font-black text-slate-900 dark:text-white tracking-tight">
            Tableau de bord
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period Selector Pill */}
          <div className="inline-flex items-center p-1 rounded-full bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs">
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => onChangeDays(d)}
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
            disabled={runActive}
            onClick={onRunNow}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white bg-gradient-to-r from-[#5d9612] via-[#7cbd1e] to-[#68a614] hover:from-[#4c7d0e] hover:to-[#5d9612] shadow-lg shadow-brand-green/25 hover:shadow-brand-green/40 transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            {runActive ? (
              <Loader2 size={15} className="animate-spin" />
            ) : (
              <Play size={15} />
            )}
            <span>
              {runActive
                ? `Collecte (${config?.lastRunProgress?.percent ?? 5}%)`
                : 'Lancer une collecte'}
            </span>
          </button>
        </div>
      </div>

      {/* Urgent iOS Subscriptions Alert Banner */}
      {pendingIosSubscriptionsCount > 0 && (
        <div
          onClick={() => onNavigate('subscriptions')}
          className="cursor-pointer group rounded-3xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-700/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm hover:border-amber-400 transition-all"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25">
              <Smartphone size={20} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-display font-black text-amber-950 dark:text-amber-100">
                {pendingIosSubscriptionsCount} abonnement
                {pendingIosSubscriptionsCount > 1 ? 's' : ''} iOS en attente de
                confirmation
              </p>
              <p className="text-xs font-medium text-amber-800/80 dark:text-amber-200/80">
                Des utilisateurs iPhone ont déjà payé et attendent votre
                validation pour débloquer les numéros.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-amber-500 group-hover:bg-amber-600 text-white shrink-0 self-start sm:self-center transition-colors">
            Valider maintenant
            <ArrowRight size={14} />
          </span>
        </div>
      )}

      {/* 4-Column Executive KPI Strip (Klaus-style Hero + 3 White Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: Hero Brand Gradient */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05 }}
          onClick={() => onNavigate('properties')}
          className="cursor-pointer group bg-gradient-to-br from-[#4f830e] via-[#68a614] to-[#7cbd1e] rounded-3xl p-5 text-white relative overflow-hidden shadow-xl shadow-brand-green/25 hover:shadow-brand-green/40 transition-all"
        >
          <div className="absolute right-0 top-0 w-36 h-36 bg-white/15 rounded-full blur-2xl -translate-y-1/2 translate-x-1/2 pointer-events-none" />
          <div className="flex justify-between items-start relative z-10">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm">
                <Building2 size={16} />
              </div>
              <span className="text-xs font-bold opacity-95">
                Maisons en ligne
              </span>
            </div>
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-sm group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform">
              <ArrowUpRight size={15} />
            </div>
          </div>
          <div className="mt-4 mb-3 text-4xl font-display font-black tracking-tight relative z-10">
            {analyticsLoading && !analytics
              ? '—'
              : totalPublished.toLocaleString('fr-FR')}
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold bg-white/15 w-fit px-3 py-1 rounded-full backdrop-blur-sm relative z-10">
            <TrendingUp size={12} />
            <span>
              +{speed?.publishedToday ?? 0} publiée(s) aujourd&apos;hui
            </span>
          </div>
        </motion.div>

        {/* Card 2: Houses Scraped Today */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.12 }}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-200/70 dark:border-slate-800 hover:shadow-md transition-all"
        >
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shadow-sm">
                <Home size={17} />
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Collectées aujourd&apos;hui
              </span>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              Moy. {avgHousesPerDay}/j
            </span>
          </div>
          <div className="mt-4 mb-3 text-4xl font-display font-black text-slate-900 dark:text-white tracking-tight">
            {analyticsLoading && !analytics ? '—' : housesToday}
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                todayDelta >= 0
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {todayDelta >= 0 ? `+${todayDelta}` : todayDelta} vs hier
            </span>
            <span>({speed?.housesLast7d ?? 0} sur 7j)</span>
          </div>
        </motion.div>

        {/* Card 3: Pending Validation */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.19 }}
          onClick={() => onNavigate('validation')}
          className="cursor-pointer group bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-200/70 dark:border-slate-800 hover:shadow-md hover:border-amber-300 dark:hover:border-amber-700 transition-all"
        >
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-amber-500 text-white flex items-center justify-center shadow-sm">
                <CheckSquare size={17} />
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                En attente de validation
              </span>
            </div>
            <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 group-hover:text-amber-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all">
              <ArrowUpRight size={15} />
            </div>
          </div>
          <div className="mt-4 mb-3 text-4xl font-display font-black text-slate-900 dark:text-white tracking-tight">
            {analyticsLoading && !analytics ? '—' : pendingCount}
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                pendingCount > 0
                  ? 'bg-amber-500 text-white'
                  : 'bg-emerald-500 text-white'
              }`}
            >
              {pendingCount > 0 ? 'À vérifier' : 'Tout est à jour'}
            </span>
            <span>Cliquer pour valider</span>
          </div>
        </motion.div>

        {/* Card 4: Scraper Speed */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.26 }}
          onClick={() => onNavigate('scraper')}
          className="cursor-pointer group bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm border border-slate-200/70 dark:border-slate-800 hover:shadow-md hover:border-brand-green/50 transition-all"
        >
          <div className="flex justify-between items-start">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-sky-500 text-white flex items-center justify-center shadow-sm">
                <Gauge size={17} />
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Vitesse du scraper
              </span>
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                runActive
                  ? 'bg-brand-green text-white'
                  : isLive
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {runActive ? 'En cours' : isLive ? 'Actif' : 'Pause'}
            </span>
          </div>
          <div className="mt-4 mb-3 flex items-baseline gap-1.5">
            <span className="text-4xl font-display font-black text-slate-900 dark:text-white tracking-tight">
              {analyticsLoading && !analytics ? '—' : avgPostsPerMin}
            </span>
            <span className="text-xs font-bold text-slate-400">posts / min</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <Clock size={12} className="text-slate-400" />
            <span>
              Cycle moy. {formatDurationHuman(avgDurationSec)} •{' '}
              {avgHousesPerRun} maisons/cycle
            </span>
          </div>
        </motion.div>
      </div>

      {/* Main Charts Row 1: Daily Houses Bar Chart + Automation Gauge */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Daily Houses Collected Chart */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.15 }}
          className="xl:col-span-8 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Maisons collectées par jour
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Évolution quotidienne sur les {days} derniers jours (heure de Tana)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-green" />
                Publiées
              </span>
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                En attente
              </span>
            </div>
          </div>

          <div className="h-[270px] w-full">
            {dailySeries.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {analyticsLoading
                  ? 'Chargement des statistiques...'
                  : 'Aucune donnée disponible pour cette période.'}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailySeries}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  barGap={4}
                >
                  <defs>
                    <linearGradient id="tgBarGreen" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8fd12b" />
                      <stop offset="100%" stopColor="#5d9612" />
                    </linearGradient>
                    <linearGradient id="tgBarAmber" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fbbf24" />
                      <stop offset="100%" stopColor="#f59e0b" />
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
                    cursor={{ fill: 'rgba(124, 189, 30, 0.06)', radius: 12 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload;
                      return (
                        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl p-3.5 shadow-xl border border-slate-200/80 dark:border-slate-700 text-xs space-y-1.5 min-w-[175px]">
                          <p className="font-display font-bold text-slate-900 dark:text-white capitalize">
                            {pt.weekday} {pt.label}
                          </p>
                          <div className="flex justify-between gap-4 text-slate-600 dark:text-slate-300">
                            <span>Total collectées</span>
                            <span className="font-black text-slate-900 dark:text-white">
                              {pt.scraped}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 text-emerald-600 dark:text-emerald-400">
                            <span>Publiées (IA + Admin)</span>
                            <span className="font-black">{pt.approved}</span>
                          </div>
                          <div className="flex justify-between gap-4 text-amber-600 dark:text-amber-400">
                            <span>En attente</span>
                            <span className="font-black">{pt.pending}</span>
                          </div>
                          {pt.rejected > 0 && (
                            <div className="flex justify-between gap-4 text-slate-400">
                              <span>Rejetées</span>
                              <span className="font-bold">{pt.rejected}</span>
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="approved"
                    name="Publiées"
                    fill="url(#tgBarGreen)"
                    radius={[10, 10, 10, 10]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="pending"
                    name="En attente"
                    fill="url(#tgBarAmber)"
                    radius={[10, 10, 10, 10]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* Quality & Automation Semi-Circle Gauge (Klaus Trip Progress Style) */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.22 }}
          className="xl:col-span-4 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between"
        >
          <div>
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Automatisation IA
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Part des annonces publiées automatiquement sans intervention
            </p>
          </div>

          <div className="relative h-[165px] w-full flex items-center justify-center my-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <defs>
                  <linearGradient id="tgGaugeGreen" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#5d9612" />
                    <stop offset="100%" stopColor="#8fd12b" />
                  </linearGradient>
                </defs>
                <Pie
                  data={[
                    { name: 'Auto IA', value: Math.max(1, automationPct) },
                    { name: 'Reste', value: Math.max(0, 100 - automationPct) },
                  ]}
                  cx="50%"
                  cy="85%"
                  startAngle={180}
                  endAngle={0}
                  innerRadius={62}
                  outerRadius={88}
                  paddingAngle={2}
                  dataKey="value"
                  stroke="none"
                  cornerRadius={14}
                >
                  <Cell fill="url(#tgGaugeGreen)" />
                  <Cell fill="#e2e8f0" className="dark:fill-slate-800" />
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute bottom-3 text-center">
              <div className="text-3xl font-display font-black text-slate-900 dark:text-white">
                {automationPct}%
              </div>
              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-green-dark dark:text-brand-green">
                <Zap size={11} /> Zero-Touch IA
              </div>
            </div>
          </div>

          {/* Rent vs Sale + Breakdown */}
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Auto IA
                </p>
                <p className="text-sm font-display font-black text-slate-900 dark:text-white mt-0.5">
                  {autoApproved.toLocaleString('fr-FR')}
                </p>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Admin
                </p>
                <p className="text-sm font-display font-black text-slate-900 dark:text-white mt-0.5">
                  {manualApproved.toLocaleString('fr-FR')}
                </p>
              </div>
              <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                <p className="text-[10px] font-bold uppercase text-slate-400">
                  Rejetées
                </p>
                <p className="text-sm font-display font-black text-slate-900 dark:text-white mt-0.5">
                  {(breakdown?.rejected ?? 0).toLocaleString('fr-FR')}
                </p>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] font-bold mb-1.5">
                <span className="text-slate-600 dark:text-slate-300">
                  Locations ({rentPct}%)
                </span>
                <span className="text-slate-600 dark:text-slate-300">
                  Ventes ({salePct}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                <div
                  style={{ width: `${rentPct}%` }}
                  className="h-full bg-brand-green transition-all duration-700"
                />
                <div
                  style={{ width: `${salePct}%` }}
                  className="h-full bg-sky-500 transition-all duration-700"
                />
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Main Charts Row 2: Scraper Speed Area Chart + Top Groups */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Scraper Speed & Throughput Chart */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.25 }}
          className="xl:col-span-7 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                Vitesse &amp; cadence des derniers cycles
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Posts analysés par minute et maisons trouvées lors des {recentRuns.length} derniers cycles
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('scraper')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-brand-green hover:text-white transition-colors cursor-pointer"
            >
              <span>Voir l&apos;historique</span>
              <ArrowRight size={13} />
            </button>
          </div>

          <div className="h-[240px] w-full">
            {recentRuns.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Aucun cycle récent enregistré pour le moment.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={recentRuns}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="tgSpeedSky" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="tgSpeedGreen" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#7cbd1e" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#7cbd1e" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#e2e8f0"
                    strokeOpacity={0.5}
                  />
                  <XAxis
                    dataKey="timeLabel"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                    dy={8}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94a3b8', fontSize: 11, fontWeight: 600 }}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const r = payload[0].payload;
                      return (
                        <div className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl p-3.5 shadow-xl border border-slate-200/80 dark:border-slate-700 text-xs space-y-1.5 min-w-[180px]">
                          <p className="font-display font-bold text-slate-900 dark:text-white">
                            Cycle de {r.timeLabel}
                          </p>
                          <div className="flex justify-between gap-4 text-sky-600 dark:text-sky-400">
                            <span>Vitesse</span>
                            <span className="font-black">
                              {r.postsPerMin} posts/min
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 text-emerald-600 dark:text-emerald-400">
                            <span>Maisons trouvées</span>
                            <span className="font-black">
                              +{r.candidatesCreated}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 text-slate-500">
                            <span>Durée totale</span>
                            <span className="font-bold">
                              {formatDurationHuman(r.durationSec)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-4 text-slate-500">
                            <span>Posts bruts</span>
                            <span className="font-bold">{r.totalRawRecords}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="postsPerMin"
                    name="Vitesse (posts/min)"
                    stroke="#0ea5e9"
                    strokeWidth={2.5}
                    fill="url(#tgSpeedSky)"
                  />
                  <Area
                    type="monotone"
                    dataKey="candidatesCreated"
                    name="Maisons créées"
                    stroke="#7cbd1e"
                    strokeWidth={2.5}
                    fill="url(#tgSpeedGreen)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </motion.div>

        {/* Top Performing Facebook Groups */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.3 }}
          className="xl:col-span-5 bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col justify-between"
        >
          <div>
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  Meilleurs groupes Facebook
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Groupes les plus productifs en annonces uniques
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('groups')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-brand-green hover:text-white transition-colors cursor-pointer"
              >
                <Layers size={13} />
                <span>Gérer</span>
              </button>
            </div>

            <div className="space-y-3.5">
              {topGroups.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Aucun groupe actif pour le moment.
                </p>
              ) : (
                topGroups.map((g, idx) => {
                  const pct = Math.max(
                    8,
                    Math.round((g.uniqueAccepted / maxGroupAccepted) * 100),
                  );
                  return (
                    <div key={g.groupId} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-black text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            {g.name}
                          </span>
                        </div>
                        <span className="font-display font-black text-slate-900 dark:text-white shrink-0">
                          {g.uniqueAccepted}{' '}
                          <span className="text-[10px] font-semibold text-slate-400">
                            maisons
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${pct}%` }}
                          transition={{ duration: 0.6, delay: 0.1 * idx }}
                          className={`h-full rounded-full ${
                            g.isActive
                              ? 'bg-gradient-to-r from-[#5d9612] to-[#8fd12b]'
                              : 'bg-slate-300 dark:bg-slate-600'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Calm Live Scraper Status Card (Human-Friendly Summary) */}
      {config && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.35 }}
          className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 shadow-sm border border-slate-200/70 dark:border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-md ${
                runActive
                  ? 'bg-brand-green text-white shadow-brand-green/25'
                  : isLive
                    ? 'bg-emerald-500 text-white shadow-emerald-500/25'
                    : 'bg-amber-500 text-white shadow-amber-500/25'
              }`}
            >
              {runActive ? (
                <Loader2 size={22} className="animate-spin" />
              ) : (
                <Activity size={22} />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm sm:text-base font-display font-bold text-slate-900 dark:text-white">
                  {runActive
                    ? config.lastPollMessage || 'Collecte en cours...'
                    : isLive
                      ? `Collecte automatique active — prochaine dans ${formatCountdownHuman(
                          diag?.secondsUntilNextRun,
                        )}`
                      : 'Collecte automatique en pause'}
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {diag?.activeGroupsCount ?? 0} groupes actifs • Boucle toutes les{' '}
                {config.pollIntervalMinutes} min •{' '}
                {speed?.runsLast24h ?? 0} cycle(s) sur les dernières 24h
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleLive}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                isLive
                  ? 'bg-amber-500 hover:bg-amber-600 text-white shadow-sm'
                  : 'bg-brand-green hover:bg-brand-green-dark text-white shadow-sm'
              }`}
            >
              {isLive ? <Pause size={14} /> : <Play size={14} />}
              <span>{isLive ? 'Mettre en pause' : 'Activer 24/7'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('scraper')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
            >
              <span>Activité en direct</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
