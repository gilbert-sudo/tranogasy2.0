import React from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Ban,
  Loader2,
  Pause,
  Play,
  Power,
  Settings,
  X,
  Zap,
} from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import ScraperCycleCockpit from '@/components/admin/scraper/ScraperCycleCockpit';
import OperationProgressCard, {
  type PipelineStep,
} from '@/components/admin/scraper/OperationProgressCard';
import type {
  FbGroupTarget,
  FbIngestionConfig,
  RunSummary,
} from '@/services/fbIngestion.service';
import type { AdminPage } from '@/components/layout/AdminSidebar';

interface ScraperActivityPageProps {
  config: FbIngestionConfig;
  groups: FbGroupTarget[];
  runActive: boolean;
  launchingMode: 'scrape' | 'snapshot';
  isRefreshing: boolean;
  isCancellingRun: boolean;
  recoveringSnapshotId: string | null;
  autoSyncIntervalSec: number;
  runPollWarning: string | null;
  runOutcomeCard: {
    status: 'completed' | 'cancelled' | 'error';
    message: string;
    elapsedSec?: number;
  } | null;
  displayedSummary: RunSummary | null;
  pipelineSteps: PipelineStep[];
  etaFallbackLabel: string | null;
  onToggleLive: () => void;
  onRunNow: () => void;
  onCancelRun: () => void;
  onRetryRun: () => void;
  onDismissOutcome: () => void;
  onDismissLastError: () => void;
  onRefreshNow: () => void;
  onSelectSnapshotId: (id: string) => void;
  onRecoverPendingSnapshot: (id: string) => void;
  onDismissPendingSnapshot: (id: string) => void;
  onNavigate: (page: AdminPage) => void;
}

export default function ScraperActivityPage({
  config,
  groups,
  runActive,
  launchingMode,
  isRefreshing,
  isCancellingRun,
  recoveringSnapshotId,
  autoSyncIntervalSec,
  runPollWarning,
  runOutcomeCard,
  displayedSummary,
  pipelineSteps,
  etaFallbackLabel,
  onToggleLive,
  onRunNow,
  onCancelRun,
  onRetryRun,
  onDismissOutcome,
  onDismissLastError,
  onRefreshNow,
  onSelectSnapshotId,
  onRecoverPendingSnapshot,
  onDismissPendingSnapshot,
  onNavigate,
}: ScraperActivityPageProps) {
  return (
    <div>
      <PageHeader
        badge={config.isLive ? 'Actif 24/7' : 'En pause'}
        subtitle="Suivi en direct"
        title="Activité du scraper"
        description="Suivez les cycles de collecte, le journal en direct et l'historique des récupérations Facebook."
        actions={
          <>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-brand-green/50 transition-colors cursor-pointer"
            >
              <Settings size={14} />
              <span>Réglages</span>
            </button>

            <button
              type="button"
              onClick={onToggleLive}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold shadow-sm transition-all cursor-pointer active:scale-95 ${
                config.isLive
                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                  : 'bg-brand-green hover:bg-brand-green-dark text-white'
              }`}
            >
              {config.isLive ? <Pause size={15} /> : <Power size={15} />}
              <span>{config.isLive ? 'Mettre en pause' : 'Activer 24/7'}</span>
            </button>

            <button
              type="button"
              disabled={runActive}
              onClick={onRunNow}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white bg-gradient-to-r from-[#5d9612] via-[#7cbd1e] to-[#68a614] hover:from-[#4c7d0e] hover:to-[#5d9612] shadow-lg shadow-brand-green/25 transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
            >
              {runActive ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <Play size={15} />
              )}
              <span>
                {runActive
                  ? `Collecte (${config.lastRunProgress?.percent ?? 5}%)`
                  : 'Lancer maintenant'}
              </span>
            </button>

            {runActive && (
              <button
                type="button"
                disabled={isCancellingRun}
                onClick={onCancelRun}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isCancellingRun ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Ban size={14} />
                )}
                <span>Annuler</span>
              </button>
            )}
          </>
        }
      />

      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="space-y-5"
      >
        {/* Active Run or Outcome Card */}
        {runActive ? (
          <OperationProgressCard
            title={
              config.lastPollStatus === 'importing_snapshot' ||
              launchingMode === 'snapshot'
                ? `Import Snapshot Bright Data${
                    config.lastSnapshotId ? ` (${config.lastSnapshotId})` : ''
                  }`
                : `Collecte Scraper Facebook${
                    config.lastSnapshotId ? ` (${config.lastSnapshotId})` : ''
                  }`
            }
            status="running"
            message={config.lastPollMessage || 'Traitement en cours...'}
            detail={config.lastRunProgress?.detail || null}
            percent={
              config.lastRunProgress?.percent ??
              (config.lastRunProgress && config.lastRunProgress.total > 0
                ? Math.round(
                    (config.lastRunProgress.current /
                      config.lastRunProgress.total) *
                      100,
                  )
                : 6)
            }
            countLabel={
              config.lastRunProgress?.unit === 'posts' &&
              config.lastRunProgress.total > 0
                ? `${config.lastRunProgress.current} / ${config.lastRunProgress.total} posts`
                : config.lastSnapshotId
                  ? `ID: ${config.lastSnapshotId}`
                  : null
            }
            startedAt={config.lastPollStartedAt}
            etaSeconds={config.lastRunProgress?.etaSeconds ?? null}
            etaFallbackLabel={etaFallbackLabel}
            steps={pipelineSteps}
            pollWarning={runPollWarning}
            isCancelling={isCancellingRun}
            onCancel={onCancelRun}
            onRefreshNow={onRefreshNow}
          />
        ) : runOutcomeCard ? (
          <OperationProgressCard
            title={
              launchingMode === 'snapshot'
                ? 'Résultat import Snapshot Bright Data'
                : 'Résultat collecte Scraper Facebook'
            }
            status={runOutcomeCard.status}
            message={runOutcomeCard.message}
            percent={runOutcomeCard.status === 'completed' ? 100 : 0}
            elapsedSec={runOutcomeCard.elapsedSec}
            onRetry={
              runOutcomeCard.status === 'error' ||
              runOutcomeCard.status === 'cancelled'
                ? onRetryRun
                : undefined
            }
            onDismiss={onDismissOutcome}
          />
        ) : null}

        {/* Last Error Banner */}
        {config.lastError && (
          <div className="p-4 rounded-3xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 flex items-start justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-start gap-2.5 min-w-0">
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <div className="min-w-0 break-words">
                <span className="font-bold">Dernière erreur : </span>
                <span>{config.lastError}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissLastError}
              title="Effacer cette alerte"
              className="p-1.5 rounded-full hover:bg-rose-100 dark:hover:bg-rose-900/40 shrink-0 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Last Run Summary Strip */}
        {displayedSummary && (
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 sm:p-5 border border-slate-200/70 dark:border-slate-800 shadow-sm flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-display font-bold text-slate-900 dark:text-white mr-1">
              Dernier bilan ({displayedSummary.snapshotId}) :
            </span>
            <span className="px-3 py-1 rounded-full bg-emerald-500 text-white font-bold">
              +{displayedSummary.candidatesCreated} créées
            </span>
            {(displayedSummary.autoApprovedCount ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-brand-green text-white font-bold">
                <Zap size={12} /> {displayedSummary.autoApprovedCount}{' '}
                auto-publiées
              </span>
            )}
            <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
              {displayedSummary.duplicateSkipped} doublons
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
              {displayedSummary.landSkipped} terrains ignorés
            </span>
            <span className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
              {displayedSummary.spamSkipped} spams
            </span>
          </div>
        )}

        {/* Live Cycle Status, Timeline & History */}
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/70 dark:border-slate-800 shadow-sm">
          <ScraperCycleCockpit
            config={config}
            groups={groups}
            runActive={runActive}
            launchingMode={launchingMode}
            isRefreshing={isRefreshing}
            recoveringSnapshotId={recoveringSnapshotId}
            autoSyncIntervalSec={autoSyncIntervalSec}
            onToggleLive={onToggleLive}
            onRunNow={onRunNow}
            onOpenGroupsTab={() => onNavigate('groups')}
            onSelectSnapshotId={onSelectSnapshotId}
            onRecoverPendingSnapshot={onRecoverPendingSnapshot}
            onDismissPendingSnapshot={onDismissPendingSnapshot}
            onRefreshNow={onRefreshNow}
          />
        </div>
      </motion.div>
    </div>
  );
}
