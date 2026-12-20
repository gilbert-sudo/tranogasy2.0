import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  clearAdminSession,
  getStoredAdminSession,
  saveAdminSession,
  type AdminSession,
} from '@/lib/adminAuth';
import { setUnauthorizedListener } from '@/services/api';
import {
  type BackfillJobState,
  type BrightDataSnapshotMeta,
  type FbAnalyticsResponse,
  type FbGroupTarget,
  type FbIngestionConfig,
  type FbOverlapMatrixRow,
  fbIngestionService,
  type RunSummary,
} from '@/services/fbIngestion.service';
import ValidationQueueTab from '@/components/admin/scraper/ValidationQueueTab';
import GroupsManagerTab from '@/components/admin/scraper/GroupsManagerTab';
import OverlapMatrixTab from '@/components/admin/scraper/OverlapMatrixTab';
import PublishedOriginsTab from '@/components/admin/scraper/PublishedOriginsTab';
import { type PipelineStep } from '@/components/admin/scraper/OperationProgressCard';
import FloatingOperationHud, {
  type HudToast,
} from '@/components/admin/scraper/FloatingOperationHud';
import AdminLayout from '@/components/layout/AdminLayout';
import AdminLoginPage from '@/components/layout/AdminLoginPage';
import PageHeader from '@/components/layout/PageHeader';
import type { AdminPage } from '@/components/layout/AdminSidebar';
import DashboardPage from '@/pages/DashboardPage';
import IosSubscriptionsPage from '@/pages/IosSubscriptionsPage';
import ScraperActivityPage from '@/pages/ScraperActivityPage';
import SettingsPage from '@/pages/SettingsPage';
import UsersPage from '@/pages/UsersPage';
import { adminPaymentsService } from '@/services/payments.service';

function buildScraperPipelineSteps(
  phase: string | null | undefined,
  isSnapshotImport: boolean,
): PipelineStep[] {
  const specs = isSnapshotImport
    ? [
        { id: 'downloading_snapshot', label: 'Téléchargement Snapshot' },
        { id: 'filtering_ai_gcs', label: 'Filtrage IA & Upload GCS' },
      ]
    : [
        { id: 'triggering_brightdata', label: 'Déclenchement Bright Data' },
        { id: 'waiting_brightdata', label: 'Collecte Facebook' },
        { id: 'downloading_snapshot', label: 'Téléchargement Snapshot' },
        { id: 'filtering_ai_gcs', label: 'Filtrage IA & Upload GCS' },
      ];

  const currentIdx = specs.findIndex((s) => s.id === phase);
  const resolvedIdx = currentIdx >= 0 ? currentIdx : 0;

  return specs.map((spec, idx) => ({
    id: spec.id,
    label: spec.label,
    state: idx < resolvedIdx ? 'done' : idx === resolvedIdx ? 'active' : 'pending',
  }));
}

function getScraperEtaFallback(phase: string | null | undefined): string | null {
  switch (phase) {
    case 'triggering_brightdata':
      return 'Initialisation (quelques secondes)...';
    case 'waiting_brightdata':
      return 'Bright Data prend souvent 1–3 min (max 10 min)';
    case 'downloading_snapshot':
      return 'Récupération des posts...';
    case 'filtering_ai_gcs':
      return 'Calcul du temps restant...';
    default:
      return null;
  }
}

export default function App() {
  const [session, setSession] = useState<AdminSession | null>(() =>
    getStoredAdminSession(),
  );
  const [authChecking, setAuthChecking] = useState<boolean>(() =>
    Boolean(getStoredAdminSession()),
  );

  const currentUser = session?.user ?? null;
  const userId = String(currentUser?._id || '');
  const isAdmin =
    Boolean(session?.authToken) &&
    (currentUser?.role === 'admin' || currentUser?.role === 'superadmin');

  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<AdminPage>('dashboard');
  const [visitedPages, setVisitedPages] = useState<Set<AdminPage>>(
    () => new Set(['dashboard']),
  );

  const [analytics, setAnalytics] = useState<FbAnalyticsResponse | null>(null);
  const [analyticsDays, setAnalyticsDays] = useState<number>(14);
  const [analyticsLoading, setAnalyticsLoading] = useState<boolean>(false);

  const [config, setConfig] = useState<FbIngestionConfig | null>(null);
  const [groups, setGroups] = useState<FbGroupTarget[]>([]);
  const [matrix, setMatrix] = useState<FbOverlapMatrixRow[]>([]);
  const [snapshots, setSnapshots] = useState<BrightDataSnapshotMeta[]>([]);
  const [snapshotInput, setSnapshotInput] = useState('sd_mwewhh3hvi9vt8yqk');
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [launchingMode, setLaunchingMode] = useState<'scrape' | 'snapshot'>(
    'scrape',
  );
  const [isCancellingRun, setIsCancellingRun] = useState(false);
  const [recoveringSnapshotId, setRecoveringSnapshotId] = useState<
    string | null
  >(null);
  const [runPollWarning, setRunPollWarning] = useState<string | null>(null);
  const [runOutcomeCard, setRunOutcomeCard] = useState<{
    status: 'completed' | 'cancelled' | 'error';
    message: string;
    elapsedSec?: number;
  } | null>(null);

  const [backfillJob, setBackfillJob] = useState<BackfillJobState | null>(null);
  const [isCancellingBackfill, setIsCancellingBackfill] = useState(false);
  const [backfillPollWarning, setBackfillPollWarning] = useState<string | null>(
    null,
  );
  const [showBackfillCard, setShowBackfillCard] = useState(false);

  const [originsRefreshNonce, setOriginsRefreshNonce] = useState(0);
  const [queueRefreshNonce, setQueueRefreshNonce] = useState(0);
  const [iosSubscriptionsRefreshNonce, setIosSubscriptionsRefreshNonce] =
    useState(0);
  const [usersRefreshNonce, setUsersRefreshNonce] = useState(0);
  const [pendingIosSubscriptionsCount, setPendingIosSubscriptionsCount] =
    useState(0);

  const [toasts, setToasts] = useState<HudToast[]>([]);
  const [lastSummary, setLastSummary] = useState<RunSummary | null>(null);
  const [syncingGroupIds, setSyncingGroupIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [syncingConfig, setSyncingConfig] = useState(false);

  const isPollingCompletionRef = useRef(false);
  const wasRunActiveRef = useRef(false);
  const hasLoadedConfigRef = useRef(false);
  const lastKnownFinishedAtRef = useRef<string | null>(null);
  const isBackfillCompletionRef = useRef(false);
  const runPollFailuresRef = useRef(0);
  const backfillPollFailuresRef = useRef(0);

  const toastIdCounterRef = useRef(0);
  const toastTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const handleLogout = useCallback((reason?: string) => {
    clearAdminSession();
    setSession(null);
    setConfig(null);
    setGroups([]);
    setMatrix([]);
    setSnapshots([]);
    setLoading(false);
    hasLoadedConfigRef.current = false;
    wasRunActiveRef.current = false;
    if (reason) {
      setLoginError(reason);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedListener(() => {
      handleLogout('Session administrateur expirée. Veuillez vous reconnecter.');
    });
    return () => setUnauthorizedListener(null);
  }, [handleLogout]);

  // Verify stored token against backend on initial mount
  useEffect(() => {
    const stored = getStoredAdminSession();
    if (!stored) {
      setAuthChecking(false);
      setLoading(false);
      return;
    }

    let active = true;
    fbIngestionService
      .adminMe({ skipAuthRedirect: true })
      .then((res) => {
        if (!active) return;
        if (
          res?.user &&
          (res.user.role === 'admin' || res.user.role === 'superadmin')
        ) {
          const refreshed: AdminSession = {
            user: res.user,
            authToken: stored.authToken,
          };
          saveAdminSession(refreshed);
          setSession(refreshed);
        } else {
          handleLogout('Session invalide.');
        }
      })
      .catch((err) => {
        if (!active) return;
        if ((err as { status?: number })?.status === 401 || (err as { status?: number })?.status === 403) {
          handleLogout('Session expirée. Veuillez vous reconnecter.');
        }
      })
      .finally(() => {
        if (active) setAuthChecking(false);
      });

    return () => {
      active = false;
    };
  }, [handleLogout]);

  const scheduleToastAutoDismiss = useCallback((id: string, ms: number) => {
    const existingTimer = toastTimersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      toastTimersRef.current.delete(id);
    }
    if (ms > 0) {
      const timer = setTimeout(() => {
        toastTimersRef.current.delete(id);
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, ms);
      toastTimersRef.current.set(id, timer);
    }
  }, []);

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (
      nextToast: Omit<HudToast, 'id'> & { id?: string },
      autoHideMs = 4500,
    ): string => {
      const id = nextToast.id || `toast_${++toastIdCounterRef.current}`;
      const fullToast: HudToast = { ...nextToast, id };
      setToasts((prev) => {
        const withoutSameId = prev.filter((t) => t.id !== id);
        return [...withoutSameId.slice(-3), fullToast];
      });
      if (fullToast.kind === 'ok' && autoHideMs > 0) {
        scheduleToastAutoDismiss(id, autoHideMs);
      } else {
        const existingTimer = toastTimersRef.current.get(id);
        if (existingTimer) {
          clearTimeout(existingTimer);
          toastTimersRef.current.delete(id);
        }
      }
      return id;
    },
    [scheduleToastAutoDismiss],
  );

  const updateToast = useCallback(
    (id: string, patch: Partial<Omit<HudToast, 'id'>>, autoHideMs = 5000) => {
      let resolvedKind: HudToast['kind'] | undefined = patch.kind;
      setToasts((prev) =>
        prev.map((t) => {
          if (t.id !== id) return t;
          const merged = { ...t, ...patch };
          resolvedKind = merged.kind;
          return merged;
        }),
      );
      if (resolvedKind === 'ok' && autoHideMs > 0) {
        scheduleToastAutoDismiss(id, autoHideMs);
      }
    },
    [scheduleToastAutoDismiss],
  );

  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const serverConfigRef = useRef<FbIngestionConfig | null>(null);
  const configSeqRef = useRef(0);
  const configFieldSeqRef = useRef<
    Partial<Record<keyof FbIngestionConfig, number>>
  >({});
  const configInFlightCountRef = useRef(0);

  const serverGroupsRef = useRef<Map<string, FbGroupTarget>>(new Map());
  const groupSeqRef = useRef(0);
  const groupFieldSeqRef = useRef<Map<string, number>>(new Map());
  const groupInFlightCountRef = useRef<Map<string, number>>(new Map());

  const runActive =
    config?.lastPollStatus === 'running' ||
    config?.lastPollStatus === 'importing_snapshot';

  const autoSyncIntervalSec = runActive
    ? 2
    : config?.isLive
      ? config.schedulerDiagnostics?.secondsUntilNextRun !== null &&
        config.schedulerDiagnostics?.secondsUntilNextRun !== undefined &&
        config.schedulerDiagnostics.secondsUntilNextRun <= 25
        ? 3
        : 10
      : 30;

  const backfillActive = backfillJob?.status === 'running';
  const displayedSummary = lastSummary || config?.lastRunSummary || null;

  const syncServerGroupsSnapshot = useCallback((grp: FbGroupTarget[]) => {
    const nextMap = new Map<string, FbGroupTarget>();
    for (const g of grp) {
      nextMap.set(g.groupId, g);
    }
    serverGroupsRef.current = nextMap;
  }, []);

  const loadAll = useCallback(
    async (opts?: { refreshSubTabs?: boolean }) => {
      if (!userId || !isAdmin) {
        setLoading(false);
        return;
      }
      setIsRefreshing(true);
      setLoadError(null);
      try {
        const [cfg, grp, mat, anl] = await Promise.all([
          fbIngestionService.getConfig(userId),
          fbIngestionService.listGroups(userId),
          fbIngestionService.getOverlapMatrix(userId),
          fbIngestionService
            .getAnalytics(userId, analyticsDays)
            .catch(() => null),
        ]);
        if (anl) setAnalytics(anl);
        serverConfigRef.current = cfg;
        hasLoadedConfigRef.current = true;
        wasRunActiveRef.current =
          cfg.lastPollStatus === 'running' ||
          cfg.lastPollStatus === 'importing_snapshot';
        lastKnownFinishedAtRef.current = cfg.lastPollFinishedAt || null;
        setConfig(cfg);
        if (cfg.lastPollStatus === 'importing_snapshot') {
          setLaunchingMode('snapshot');
        } else if (cfg.lastPollStatus === 'running') {
          setLaunchingMode('scrape');
        }
        if (cfg.lastRunSummary) {
          setLastSummary(cfg.lastRunSummary);
        }
        if (cfg.backfillJob) {
          setBackfillJob(cfg.backfillJob);
          if (
            cfg.backfillJob.status === 'running' ||
            cfg.backfillJob.phase === 'interrupted'
          ) {
            setShowBackfillCard(true);
          }
        }
        syncServerGroupsSnapshot(grp);
        setGroups(grp);
        setMatrix(mat.groups);

        if (opts?.refreshSubTabs) {
          setQueueRefreshNonce((n) => n + 1);
          setOriginsRefreshNonce((n) => n + 1);
          setIosSubscriptionsRefreshNonce((n) => n + 1);
          setUsersRefreshNonce((n) => n + 1);
        }

        adminPaymentsService
          .getPendingCount()
          .then((res) =>
            setPendingIosSubscriptionsCount(res.pendingActivationCount || 0),
          )
          .catch(() => {});

        fbIngestionService
          .listRemoteSnapshots(userId)
          .then(setSnapshots)
          .catch(() => {});
      } catch (err) {
        const msg = (err as Error).message;
        setLoadError(msg);
        pushToast({ kind: 'err', title: 'Erreur de chargement', text: msg });
      } finally {
        setLoading(false);
        setIsRefreshing(false);
      }
    },
    [userId, isAdmin, pushToast, syncServerGroupsSnapshot],
  );

  useEffect(() => {
    if (authChecking) return;
    let active = true;
    const init = async () => {
      if (!userId || !isAdmin) {
        if (active) setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [cfg, grp, mat, anl] = await Promise.all([
          fbIngestionService.getConfig(userId),
          fbIngestionService.listGroups(userId),
          fbIngestionService.getOverlapMatrix(userId),
          fbIngestionService
            .getAnalytics(userId, analyticsDays)
            .catch(() => null),
        ]);
        if (!active) return;
        if (anl) setAnalytics(anl);
        serverConfigRef.current = cfg;
        hasLoadedConfigRef.current = true;
        wasRunActiveRef.current =
          cfg.lastPollStatus === 'running' ||
          cfg.lastPollStatus === 'importing_snapshot';
        lastKnownFinishedAtRef.current = cfg.lastPollFinishedAt || null;
        setConfig(cfg);
        if (cfg.lastPollStatus === 'importing_snapshot') {
          setLaunchingMode('snapshot');
        } else if (cfg.lastPollStatus === 'running') {
          setLaunchingMode('scrape');
        }
        if (cfg.lastRunSummary) {
          setLastSummary(cfg.lastRunSummary);
        }
        if (cfg.backfillJob) {
          setBackfillJob(cfg.backfillJob);
          if (
            cfg.backfillJob.status === 'running' ||
            cfg.backfillJob.phase === 'interrupted'
          ) {
            setShowBackfillCard(true);
          }
        }
        syncServerGroupsSnapshot(grp);
        setGroups(grp);
        setMatrix(mat.groups);

        adminPaymentsService
          .getPendingCount()
          .then((res) => {
            if (active) {
              setPendingIosSubscriptionsCount(res.pendingActivationCount || 0);
            }
          })
          .catch(() => {});

        fbIngestionService
          .listRemoteSnapshots(userId)
          .then((snaps) => {
            if (active) setSnapshots(snaps);
          })
          .catch(() => {});
      } catch (err) {
        if (active) {
          const msg = (err as Error).message;
          setLoadError(msg);
          pushToast({ kind: 'err', title: 'Erreur de chargement', text: msg });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void init();
    return () => {
      active = false;
    };
  }, [authChecking, userId, isAdmin, pushToast, syncServerGroupsSnapshot]);

  const pollRunStatusNow = useCallback(async () => {
    if (!userId || !isAdmin) return;
    try {
      const cfg = await fbIngestionService.getConfig(userId);
      runPollFailuresRef.current = 0;
      setRunPollWarning(null);
      serverConfigRef.current = cfg;
      if (cfg.lastPollStatus === 'importing_snapshot') {
        setLaunchingMode('snapshot');
      } else if (cfg.lastPollStatus === 'running') {
        setLaunchingMode('scrape');
      }
      setConfig((prev) => {
        if (!prev) return cfg;
        const merged = { ...cfg };
        (
          Object.keys(configFieldSeqRef.current) as Array<
            keyof FbIngestionConfig
          >
        ).forEach((k) => {
          if (
            (configFieldSeqRef.current[k] || 0) > 0 &&
            configInFlightCountRef.current > 0
          ) {
            (merged as Record<string, unknown>)[k] = prev[k];
          }
        });
        return merged;
      });

      const wasActive = wasRunActiveRef.current;
      const stillRunning =
        cfg.lastPollStatus === 'running' ||
        cfg.lastPollStatus === 'importing_snapshot';
      wasRunActiveRef.current = stillRunning;

      if (!wasActive && stillRunning) {
        setRunOutcomeCard(null);
        const title =
          cfg.lastPollStatus === 'importing_snapshot'
            ? 'Import snapshot démarré'
            : cfg.lastRunTrigger === 'scheduled'
              ? 'Collecte automatique démarrée'
              : 'Collecte démarrée';
        pushToast(
          {
            kind: 'ok',
            title,
            text: cfg.lastPollMessage || 'Suivi en temps réel actif...',
          },
          4500,
        );
        return;
      }

      const newRemoteFinishDetected =
        !wasActive &&
        !stillRunning &&
        hasLoadedConfigRef.current &&
        Boolean(cfg.lastPollFinishedAt) &&
        cfg.lastPollFinishedAt !== lastKnownFinishedAtRef.current;

      if (
        (wasActive || newRemoteFinishDetected) &&
        !stillRunning &&
        !isPollingCompletionRef.current
      ) {
        isPollingCompletionRef.current = true;
        lastKnownFinishedAtRef.current = cfg.lastPollFinishedAt || null;
        setIsCancellingRun(false);
        if (cfg.lastRunSummary) {
          setLastSummary(cfg.lastRunSummary);
        }

        const runDurationSec =
          cfg.lastPollStartedAt && cfg.lastPollFinishedAt
            ? Math.max(
                1,
                Math.round(
                  (new Date(cfg.lastPollFinishedAt).getTime() -
                    new Date(cfg.lastPollStartedAt).getTime()) /
                    1000,
                ),
              )
            : undefined;

        if (cfg.lastPollPhase === 'cancelled') {
          const msg = cfg.lastPollMessage || 'Collecte annulée.';
          setRunOutcomeCard({
            status: 'cancelled',
            message: msg,
            elapsedSec: runDurationSec,
          });
          pushToast({ kind: 'warn', title: 'Opération annulée', text: msg });
        } else if (cfg.lastPollStatus === 'error') {
          const msg =
            cfg.lastError ||
            cfg.lastPollMessage ||
            'Erreur lors de la collecte Facebook.';
          setRunOutcomeCard({
            status: 'error',
            message: msg,
            elapsedSec: runDurationSec,
          });
          pushToast({ kind: 'err', title: 'Échec de la collecte', text: msg });
        } else if (cfg.lastRunSummary) {
          const warnCount = cfg.lastRunSummary.errors?.length || 0;
          const warnSuffix =
            warnCount > 0
              ? ` (${warnCount} avertissement(s) partiel(s) : ${cfg.lastRunSummary.errors[0]})`
              : '';
          const msg = `Collecte terminée (${cfg.lastRunSummary.snapshotId}) : +${cfg.lastRunSummary.candidatesCreated} annonce(s) ajoutée(s) à la file de validation.${warnSuffix}`;
          setRunOutcomeCard({
            status: 'completed',
            message: msg,
            elapsedSec: runDurationSec,
          });
          pushToast({
            kind: warnCount > 0 ? 'warn' : 'ok',
            title:
              warnCount > 0
                ? 'Collecte terminée (avec avertissements)'
                : 'Collecte terminée',
            text: msg,
          });
        } else {
          const msg =
            cfg.lastPollMessage ||
            'Collecte terminée. Groupes et file mis à jour.';
          setRunOutcomeCard({
            status: 'completed',
            message: msg,
            elapsedSec: runDurationSec,
          });
          pushToast({ kind: 'ok', title: 'Collecte terminée', text: msg });
        }

        await loadAll({ refreshSubTabs: true });
        isPollingCompletionRef.current = false;
      } else if (!stillRunning && cfg.lastPollFinishedAt) {
        lastKnownFinishedAtRef.current = cfg.lastPollFinishedAt;
      }
    } catch (err) {
      runPollFailuresRef.current += 1;
      if (runPollFailuresRef.current >= 2) {
        setRunPollWarning(
          `Suivi temporairement interrompu (${(err as Error).message}). Nouvelle tentative automatique...`,
        );
      }
    }
  }, [userId, isAdmin, loadAll, pushToast]);

  const hasConfig = Boolean(config);
  useEffect(() => {
    if (!userId || !isAdmin || !hasConfig) return;
    runPollFailuresRef.current = 0;

    const intervalId = setInterval(() => {
      void pollRunStatusNow();
    }, autoSyncIntervalSec * 1000);

    const iosPollId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        adminPaymentsService
          .getPendingCount()
          .then((res) =>
            setPendingIosSubscriptionsCount(res.pendingActivationCount || 0),
          )
          .catch(() => {});
      }
    }, 30000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollRunStatusNow();
        adminPaymentsService
          .getPendingCount()
          .then((res) =>
            setPendingIosSubscriptionsCount(res.pendingActivationCount || 0),
          )
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(intervalId);
      clearInterval(iosPollId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [userId, isAdmin, hasConfig, autoSyncIntervalSec, pollRunStatusNow]);

  const pollBackfillStatusNow = useCallback(async () => {
    if (!userId || !isAdmin) return;
    try {
      const job = await fbIngestionService.getBackfillStatus(userId);
      backfillPollFailuresRef.current = 0;
      setBackfillPollWarning(null);
      setBackfillJob(job);

      if (job.status !== 'running' && !isBackfillCompletionRef.current) {
        isBackfillCompletionRef.current = true;
        setIsCancellingBackfill(false);

        if (job.status === 'completed') {
          const msg =
            job.message ||
            `Migration terminée (${job.scanned} analysées) : ${job.migratedScraped} annonces FB migrées.`;
          pushToast({ kind: 'ok', title: 'Migration terminée', text: msg });
        } else if (job.status === 'cancelled') {
          const msg = job.message || 'Migration annulée.';
          pushToast({ kind: 'warn', title: 'Migration annulée', text: msg });
        } else if (job.status === 'error') {
          const msg =
            job.lastError || job.message || 'Erreur durant la migration.';
          pushToast({ kind: 'err', title: 'Erreur de migration', text: msg });
        }

        setOriginsRefreshNonce((n) => n + 1);
        isBackfillCompletionRef.current = false;
      }
    } catch (err) {
      backfillPollFailuresRef.current += 1;
      if (backfillPollFailuresRef.current >= 2) {
        setBackfillPollWarning(
          `Suivi temporairement interrompu (${(err as Error).message}). Nouvelle tentative automatique...`,
        );
      }
    }
  }, [userId, isAdmin, pushToast]);

  useEffect(() => {
    if (!userId || !isAdmin || !backfillActive) return;
    backfillPollFailuresRef.current = 0;
    isBackfillCompletionRef.current = false;

    const intervalId = setInterval(() => {
      void pollBackfillStatusNow();
    }, 1500);

    return () => clearInterval(intervalId);
  }, [userId, isAdmin, backfillActive, pollBackfillStatusNow]);

  const updateConfigPatch = useCallback(
    async (patch: Parameters<typeof fbIngestionService.updateConfig>[1]) => {
      if (!userId) return;

      const seq = ++configSeqRef.current;
      const patchKeys = Object.keys(patch) as Array<keyof FbIngestionConfig>;
      patchKeys.forEach((k) => {
        configFieldSeqRef.current[k] = seq;
      });

      setConfig((prev) => (prev ? { ...prev, ...patch } : prev));
      configInFlightCountRef.current += 1;
      setSyncingConfig(true);

      const toastTitle =
        typeof patch.isLive === 'boolean'
          ? patch.isLive
            ? 'Mode LIVE activé'
            : 'Scraper en PAUSE'
          : typeof patch.onlyActiveHours === 'boolean'
            ? patch.onlyActiveHours
              ? 'Heures actives activées'
              : 'Mode 24h/24 activé'
            : typeof patch.autoApproveEnabled === 'boolean'
              ? patch.autoApproveEnabled
                ? 'Auto-publication IA activée'
                : 'Auto-publication IA désactivée'
              : 'Configuration enregistrée';

      try {
        const updated = await fbIngestionService.updateConfig(userId, patch);
        serverConfigRef.current = updated;

        setConfig((prev) => {
          if (!prev) return updated;
          const merged = { ...updated };
          (
            Object.keys(configFieldSeqRef.current) as Array<
              keyof FbIngestionConfig
            >
          ).forEach((k) => {
            if ((configFieldSeqRef.current[k] || 0) > seq) {
              (merged as Record<string, unknown>)[k] = prev[k];
            }
          });
          return merged;
        });

        if (patch.lastError === null) return;
        const msg =
          typeof patch.isLive === 'boolean'
            ? patch.isLive
              ? 'Surveillance automatique démarrée.'
              : '0 crédit consommé en pause.'
            : typeof patch.onlyActiveHours === 'boolean'
              ? patch.onlyActiveHours
                ? `Actif de ${updated.activeHourStart}h à ${updated.activeHourEnd}h (UTC+3).`
                : 'Collecte autorisée 24h/24.'
              : 'Préférence appliquée.';

        pushToast(
          { id: 'config-sync', kind: 'ok', title: toastTitle, text: msg },
          3000,
        );
      } catch (err) {
        const msg = (err as Error).message;
        const fallback = serverConfigRef.current;
        if (fallback) {
          setConfig((prev) => {
            if (!prev) return prev;
            const reverted = { ...prev };
            patchKeys.forEach((k) => {
              if (configFieldSeqRef.current[k] === seq) {
                (reverted as Record<string, unknown>)[k] = fallback[k];
              }
            });
            return reverted;
          });
        }
        pushToast({
          id: 'config-sync',
          kind: 'err',
          title: 'Erreur configuration (annulée)',
          text: msg,
        });
      } finally {
        configInFlightCountRef.current = Math.max(
          0,
          configInFlightCountRef.current - 1,
        );
        if (configInFlightCountRef.current === 0) {
          setSyncingConfig(false);
        }
      }
    },
    [userId, pushToast],
  );

  const handleUpdateGroupOptimistic = useCallback(
    async (
      groupId: string,
      patch: {
        name?: string;
        isActive?: boolean;
        scrapeLimitPer30Min?: number;
        fbActivityNote?: string;
      },
    ) => {
      if (!userId) return;
      const seq = ++groupSeqRef.current;
      const patchKeys = Object.keys(patch) as Array<keyof typeof patch>;
      patchKeys.forEach((k) => {
        groupFieldSeqRef.current.set(`${groupId}:${String(k)}`, seq);
      });

      const currentCount = groupInFlightCountRef.current.get(groupId) || 0;
      groupInFlightCountRef.current.set(groupId, currentCount + 1);
      setSyncingGroupIds((prev) => {
        const next = new Set(prev);
        next.add(groupId);
        return next;
      });

      setGroups((prev) =>
        prev.map((g) => (g.groupId === groupId ? { ...g, ...patch } : g)),
      );
      if (
        typeof patch.isActive === 'boolean' ||
        typeof patch.name === 'string'
      ) {
        setMatrix((prev) =>
          prev.map((m) =>
            m.groupId === groupId
              ? {
                  ...m,
                  ...(typeof patch.isActive === 'boolean'
                    ? { isActive: patch.isActive }
                    : {}),
                  ...(typeof patch.name === 'string'
                    ? { name: patch.name }
                    : {}),
                }
              : m,
          ),
        );
      }

      try {
        const updated = await fbIngestionService.updateGroup(
          userId,
          groupId,
          patch,
        );
        serverGroupsRef.current.set(groupId, updated);

        setGroups((prev) =>
          prev.map((g) => {
            if (g.groupId !== groupId) return g;
            const merged = { ...updated };
            (
              [
                'name',
                'isActive',
                'scrapeLimitPer30Min',
                'fbActivityNote',
              ] as const
            ).forEach((k) => {
              if (
                (groupFieldSeqRef.current.get(`${groupId}:${k}`) || 0) > seq
              ) {
                (merged as Record<string, unknown>)[k] = g[k];
              }
            });
            return merged;
          }),
        );

        setMatrix((prev) =>
          prev.map((m) => {
            if (m.groupId !== groupId) return m;
            const activeSeq =
              groupFieldSeqRef.current.get(`${groupId}:isActive`) || 0;
            const nameSeq =
              groupFieldSeqRef.current.get(`${groupId}:name`) || 0;
            return {
              ...m,
              isActive: activeSeq > seq ? m.isActive : updated.isActive,
              name: nameSeq > seq ? m.name : updated.name,
            };
          }),
        );
      } catch (err) {
        const msg = (err as Error).message;
        const fallback = serverGroupsRef.current.get(groupId);
        if (fallback) {
          setGroups((prev) =>
            prev.map((g) => {
              if (g.groupId !== groupId) return g;
              const reverted = { ...g };
              patchKeys.forEach((k) => {
                if (
                  groupFieldSeqRef.current.get(`${groupId}:${String(k)}`) ===
                  seq
                ) {
                  (reverted as Record<string, unknown>)[k] = fallback[k];
                }
              });
              return reverted;
            }),
          );
          setMatrix((prev) =>
            prev.map((m) => {
              if (m.groupId !== groupId) return m;
              const reverted = { ...m };
              if (
                typeof patch.isActive === 'boolean' &&
                groupFieldSeqRef.current.get(`${groupId}:isActive`) === seq
              ) {
                reverted.isActive = fallback.isActive;
              }
              if (
                typeof patch.name === 'string' &&
                groupFieldSeqRef.current.get(`${groupId}:name`) === seq
              ) {
                reverted.name = fallback.name;
              }
              return reverted;
            }),
          );
        }
        pushToast({
          kind: 'err',
          title: 'Erreur mise à jour groupe (annulée)',
          text: msg,
        });
      } finally {
        const nextCount = Math.max(
          0,
          (groupInFlightCountRef.current.get(groupId) || 1) - 1,
        );
        if (nextCount === 0) {
          groupInFlightCountRef.current.delete(groupId);
          setSyncingGroupIds((prev) => {
            const next = new Set(prev);
            next.delete(groupId);
            return next;
          });
        } else {
          groupInFlightCountRef.current.set(groupId, nextCount);
        }
      }
    },
    [userId, pushToast],
  );

  const handleDeleteGroupOptimistic = useCallback(
    async (group: FbGroupTarget) => {
      if (!userId) return;
      const groupIdx = groups.findIndex((g) => g.groupId === group.groupId);
      const matrixIdx = matrix.findIndex((m) => m.groupId === group.groupId);
      const matrixSnapshot = matrixIdx >= 0 ? matrix[matrixIdx] : null;

      setGroups((prev) => prev.filter((g) => g.groupId !== group.groupId));
      setMatrix((prev) => prev.filter((m) => m.groupId !== group.groupId));

      const toastId = pushToast({
        kind: 'pending',
        title: `Suppression de « ${group.name} »...`,
      });

      try {
        await fbIngestionService.deleteGroup(userId, group.groupId);
        serverGroupsRef.current.delete(group.groupId);
        updateToast(
          toastId,
          { kind: 'ok', title: 'Groupe supprimé', text: group.name },
          3500,
        );
      } catch (err) {
        setGroups((prev) => {
          if (prev.some((g) => g.groupId === group.groupId)) return prev;
          const copy = [...prev];
          copy.splice(
            groupIdx >= 0 ? Math.min(groupIdx, copy.length) : copy.length,
            0,
            group,
          );
          return copy;
        });
        if (matrixSnapshot) {
          setMatrix((prev) => {
            if (prev.some((m) => m.groupId === group.groupId)) return prev;
            const copy = [...prev];
            copy.splice(
              matrixIdx >= 0 ? Math.min(matrixIdx, copy.length) : copy.length,
              0,
              matrixSnapshot,
            );
            return copy;
          });
        }
        updateToast(toastId, {
          kind: 'err',
          title: 'Échec suppression groupe (restauré)',
          text: (err as Error).message,
        });
      }
    },
    [userId, groups, matrix, pushToast, updateToast],
  );

  const handleGroupAdded = useCallback(
    (created: FbGroupTarget) => {
      serverGroupsRef.current.set(created.groupId, created);
      setGroups((prev) => [
        created,
        ...prev.filter((g) => g.groupId !== created.groupId),
      ]);
      setMatrix((prev) => [
        {
          groupId: created.groupId,
          name: created.name,
          isActive: created.isActive,
          totalFetched: created.totalFetched || 0,
          uniqueAccepted: created.uniqueAccepted || 0,
          approvedCount: created.approvedCount || 0,
          duplicateSkipped: created.duplicateSkipped || 0,
          landSkipped: created.landSkipped || 0,
          videoOnlySkipped: created.videoOnlySkipped || 0,
          spamSkipped: created.spamSkipped || 0,
          sharedTotal: 0,
          redundancyRate: 0,
          topOverlaps: [],
        },
        ...prev.filter((m) => m.groupId !== created.groupId),
      ]);
      pushToast(
        {
          kind: 'ok',
          title: 'Groupe ajouté',
          text: created.name,
        },
        3500,
      );
    },
    [pushToast],
  );

  const handleCandidateCountDelta = useCallback(
    (
      groupId: string,
      delta: { approvedCount?: number; rejectedCount?: number },
    ) => {
      setGroups((prev) =>
        prev.map((g) =>
          g.groupId === groupId
            ? {
                ...g,
                approvedCount: Math.max(
                  0,
                  g.approvedCount + (delta.approvedCount || 0),
                ),
                rejectedCount: Math.max(
                  0,
                  g.rejectedCount + (delta.rejectedCount || 0),
                ),
              }
            : g,
        ),
      );
      if (delta.approvedCount) {
        setMatrix((prev) =>
          prev.map((m) =>
            m.groupId === groupId
              ? {
                  ...m,
                  approvedCount: Math.max(
                    0,
                    m.approvedCount + (delta.approvedCount || 0),
                  ),
                }
              : m,
          ),
        );
      }
    },
    [],
  );

  const startOptimisticRun = useCallback(
    async (
      mode: 'scrape' | 'snapshot',
      opts?: { groupIds?: string[]; groupName?: string; snapshotId?: string },
    ) => {
      if (!userId || runActive) return;
      const prevConfig = config;
      const startedAtIso = new Date().toISOString();

      setLaunchingMode(mode);
      wasRunActiveRef.current = true;
      setRunOutcomeCard(null);
      setRunPollWarning(null);
      setConfig((prev) =>
        prev
          ? {
              ...prev,
              lastPollStatus:
                mode === 'snapshot' ? 'importing_snapshot' : 'running',
              lastPollPhase:
                mode === 'snapshot'
                  ? 'downloading_snapshot'
                  : 'triggering_brightdata',
              lastPollStartedAt: startedAtIso,
              lastPollFinishedAt: null,
              lastSnapshotId: opts?.snapshotId || prev.lastSnapshotId,
              lastPollMessage:
                mode === 'snapshot'
                  ? `Démarrage de l'import ${opts?.snapshotId || ''}...`
                  : opts?.groupName
                    ? `Démarrage collecte pour « ${opts.groupName} »...`
                    : 'Démarrage de la collecte sur le serveur...',
              lastRunProgress: {
                current: 4,
                total: 100,
                percent: 4,
                unit: 'percent',
              },
            }
          : prev,
      );

      try {
        const res =
          mode === 'snapshot'
            ? await fbIngestionService.startImportSnapshot(
                userId,
                opts?.snapshotId || '',
              )
            : await fbIngestionService.startRunNow(userId, opts?.groupIds);

        const msg =
          mode === 'snapshot'
            ? `Import du snapshot ${res.snapshotId || opts?.snapshotId} démarré en arrière-plan...`
            : opts?.groupName
              ? `Collecte démarrée pour « ${opts.groupName} ». Suivi en temps réel actif...`
              : `Collecte lancée sur ${res.groupsCount ?? 'les'} groupe(s) actif(s).`;

        pushToast(
          {
            kind: 'ok',
            title:
              mode === 'snapshot'
                ? 'Import Snapshot démarré'
                : 'Collecte démarrée',
            text: msg,
          },
          4500,
        );

        const cfg = await fbIngestionService.getConfig(userId);
        serverConfigRef.current = cfg;
        hasLoadedConfigRef.current = true;
        wasRunActiveRef.current =
          cfg.lastPollStatus === 'running' ||
          cfg.lastPollStatus === 'importing_snapshot';
        lastKnownFinishedAtRef.current = cfg.lastPollFinishedAt || null;
        setConfig(cfg);
        if (cfg.lastPollStatus === 'importing_snapshot') {
          setLaunchingMode('snapshot');
        } else if (cfg.lastPollStatus === 'running') {
          setLaunchingMode('scrape');
        }
      } catch (err) {
        wasRunActiveRef.current = Boolean(
          prevConfig &&
            (prevConfig.lastPollStatus === 'running' ||
              prevConfig.lastPollStatus === 'importing_snapshot'),
        );
        if (prevConfig) {
          setConfig(prevConfig);
        }
        const msg = (err as Error).message;
        setRunOutcomeCard({ status: 'error', message: msg });
        pushToast({
          kind: 'err',
          title:
            mode === 'snapshot'
              ? 'Échec lancement import'
              : 'Impossible de lancer le scraper',
          text: msg,
        });
      }
    },
    [userId, runActive, config, pushToast],
  );

  const handleRunActiveGroups = useCallback(
    () => startOptimisticRun('scrape'),
    [startOptimisticRun],
  );

  const handleImportSnapshot = useCallback(() => {
    if (!snapshotInput.trim()) return;
    return startOptimisticRun('snapshot', { snapshotId: snapshotInput.trim() });
  }, [snapshotInput, startOptimisticRun]);

  const handleStartSingleGroupRun = useCallback(
    (g: FbGroupTarget) =>
      startOptimisticRun('scrape', {
        groupIds: [g.groupId],
        groupName: g.name,
      }),
    [startOptimisticRun],
  );

  const handleCancelRun = useCallback(async () => {
    if (!userId || isCancellingRun) return;
    setIsCancellingRun(true);
    isPollingCompletionRef.current = true;
    try {
      const cfg = await fbIngestionService.cancelRun(userId);
      serverConfigRef.current = cfg;
      wasRunActiveRef.current = false;
      lastKnownFinishedAtRef.current = cfg.lastPollFinishedAt || null;
      setConfig(cfg);
      setRunPollWarning(null);
      const msg = 'Collecte annulée / état réinitialisé.';
      setRunOutcomeCard({ status: 'cancelled', message: msg });
      pushToast({ kind: 'warn', title: 'Opération annulée', text: msg });
    } catch (err) {
      const msg = (err as Error).message;
      pushToast({ kind: 'err', title: 'Échec annulation', text: msg });
    } finally {
      setIsCancellingRun(false);
      isPollingCompletionRef.current = false;
    }
  }, [userId, isCancellingRun, pushToast]);

  const handleRecoverPendingSnapshot = useCallback(
    async (snapshotId: string) => {
      if (!userId || recoveringSnapshotId || runActive) return;
      setRecoveringSnapshotId(snapshotId);
      try {
        const res = await fbIngestionService.recoverPendingSnapshot(
          userId,
          snapshotId,
        );
        if (res.action === 'importing') {
          setLaunchingMode('snapshot');
          wasRunActiveRef.current = true;
          setRunOutcomeCard(null);
          pushToast(
            {
              kind: 'ok',
              title: 'Récupération gratuite démarrée',
              text: res.message,
            },
            4500,
          );
        } else if (res.action === 'still_running') {
          pushToast(
            {
              kind: 'warn',
              title: 'Bright Data encore en cours',
              text: res.message,
            },
            4500,
          );
        } else {
          pushToast(
            {
              kind: 'err',
              title: 'Snapshot échoué chez Bright Data',
              text: res.message,
            },
            5000,
          );
        }
        await pollRunStatusNow();
      } catch (err) {
        pushToast({
          kind: 'err',
          title: 'Erreur vérification snapshot',
          text: (err as Error).message,
        });
      } finally {
        setRecoveringSnapshotId(null);
      }
    },
    [userId, recoveringSnapshotId, runActive, pushToast, pollRunStatusNow],
  );

  const handleDismissPendingSnapshot = useCallback(
    async (snapshotId: string) => {
      if (!userId) return;
      try {
        const cfg = await fbIngestionService.dismissPendingSnapshot(
          userId,
          snapshotId,
        );
        serverConfigRef.current = cfg;
        setConfig(cfg);
        pushToast(
          {
            kind: 'ok',
            title: 'Snapshot retiré',
            text: `${snapshotId} retiré de la file d'attente.`,
          },
          3000,
        );
      } catch (err) {
        pushToast({
          kind: 'err',
          title: 'Impossible de retirer',
          text: (err as Error).message,
        });
      }
    },
    [userId, pushToast],
  );

  const handleStartBackfill = useCallback(async () => {
    if (!userId || backfillActive) return;
    const prevJob = backfillJob;
    const startedAtIso = new Date().toISOString();

    setShowBackfillCard(true);
    setBackfillPollWarning(null);
    setBackfillJob({
      status: 'running',
      phase: 'starting',
      message: 'Démarrage de la migration en arrière-plan...',
      current: 0,
      total: 0,
      percent: 2,
      etaSeconds: null,
      scanned: 0,
      migratedScraped: 0,
      markedOrganic: 0,
      markedAdminManual: 0,
      avatarsPersisted: 0,
      errorCount: 0,
      lastError: null,
      startedAt: startedAtIso,
      finishedAt: null,
      updatedAt: startedAtIso,
    });

    try {
      const res = await fbIngestionService.startBackfillShadowOwners(userId);
      setBackfillJob(res.job);
      pushToast(
        {
          kind: 'ok',
          title: res.alreadyRunning
            ? 'Migration déjà en cours'
            : 'Migration démarrée',
          text:
            res.job.message ||
            'Analyse des annonces et upload des avatars sur GCS en arrière-plan...',
        },
        4500,
      );
    } catch (err) {
      const msg =
        (err as Error).message || 'Erreur lors du démarrage de la migration.';
      setBackfillJob({
        status: 'error',
        phase: 'error',
        message: msg,
        current: prevJob?.current ?? 0,
        total: prevJob?.total ?? 0,
        percent: prevJob?.percent ?? 0,
        etaSeconds: null,
        scanned: prevJob?.scanned ?? 0,
        migratedScraped: prevJob?.migratedScraped ?? 0,
        markedOrganic: prevJob?.markedOrganic ?? 0,
        markedAdminManual: prevJob?.markedAdminManual ?? 0,
        avatarsPersisted: prevJob?.avatarsPersisted ?? 0,
        errorCount: (prevJob?.errorCount ?? 0) + 1,
        lastError: msg,
        startedAt: prevJob?.startedAt ?? null,
        finishedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      pushToast({ kind: 'err', title: 'Erreur migration', text: msg });
    }
  }, [userId, backfillActive, backfillJob, pushToast]);

  const handleCancelBackfill = useCallback(async () => {
    if (!userId || isCancellingBackfill) return;
    setIsCancellingBackfill(true);
    try {
      const job = await fbIngestionService.cancelBackfill(userId);
      setBackfillJob(job);
      if (job.status === 'cancelled') {
        const msg = job.message || 'Migration annulée.';
        pushToast({ kind: 'warn', title: 'Migration annulée', text: msg });
      }
    } catch (err) {
      pushToast({
        kind: 'err',
        title: 'Erreur annulation',
        text: (err as Error).message,
      });
    } finally {
      setIsCancellingBackfill(false);
    }
  }, [userId, isCancellingBackfill, pushToast]);

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await fbIngestionService.adminLogin(
        loginIdentifier,
        loginPassword,
      );
      if (!res?.authToken || !res?.user?._id) {
        throw new Error('Réponse de connexion administrateur incomplète');
      }
      const nextSession: AdminSession = {
        user: res.user,
        authToken: res.authToken,
      };
      saveAdminSession(nextSession);
      setSession(nextSession);
      setLoginPassword('');
    } catch (err) {
      setLoginError(
        (err as Error).message || 'Identifiants administrateur invalides',
      );
    } finally {
      setLoginBusy(false);
    }
  };

  const selectPage = useCallback((page: AdminPage) => {
    setActivePage(page);
    setVisitedPages((prev) => {
      if (prev.has(page)) return prev;
      const next = new Set(prev);
      next.add(page);
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Reload analytics when period changes or after moderation/scrape updates
  useEffect(() => {
    if (!userId || !isAdmin || authChecking) return;
    let active = true;
    setAnalyticsLoading(true);
    fbIngestionService
      .getAnalytics(userId, analyticsDays)
      .then((res) => {
        if (active) setAnalytics(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setAnalyticsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [userId, isAdmin, authChecking, analyticsDays, queueRefreshNonce, originsRefreshNonce]);

  const handleGroupError = useCallback(
    (msg: string) => pushToast({ kind: 'err', title: 'Erreur groupe', text: msg }),
    [pushToast],
  );

  const handleOriginsError = useCallback(
    (msg: string) =>
      pushToast({ kind: 'err', title: 'Erreur Origines', text: msg }),
    [pushToast],
  );

  const handleScrollToTop = useCallback(() => {
    selectPage('scraper');
  }, [selectPage]);

  const handleFocusOriginsTab = useCallback(() => {
    selectPage('properties');
    setShowBackfillCard(true);
  }, [selectPage]);

  const handleDismissBackfillCard = useCallback(() => {
    setShowBackfillCard(false);
  }, []);

  if (authChecking) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="inline-flex items-center gap-2.5 px-5 py-3 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm text-sm font-semibold text-slate-600 dark:text-slate-300">
          <Loader2 className="w-5 h-5 animate-spin text-brand-green" />
          Vérification de la session administrateur...
        </div>
      </div>
    );
  }

  if (!currentUser || !isAdmin) {
    return (
      <AdminLoginPage
        identifier={loginIdentifier}
        password={loginPassword}
        busy={loginBusy}
        error={loginError}
        onChangeIdentifier={setLoginIdentifier}
        onChangePassword={setLoginPassword}
        onSubmit={handleAdminSignIn}
      />
    );
  }

  const activeGroupsCount = groups.filter((g) => g.isActive).length;
  const pendingCount = analytics?.breakdown?.pending ?? 0;

  return (
    <>
      <AdminLayout
        user={currentUser}
        activePage={activePage}
        onSelectPage={selectPage}
        pendingCount={pendingCount}
        pendingIosSubscriptionsCount={pendingIosSubscriptionsCount}
        activeGroupsCount={activeGroupsCount}
        totalGroupsCount={groups.length}
        isLive={Boolean(config?.isLive)}
        runActive={runActive}
        runPercent={config?.lastRunProgress?.percent ?? null}
        statusHeadline={config?.schedulerDiagnostics?.headline ?? null}
        isRefreshing={isRefreshing}
        onRefresh={() => void loadAll({ refreshSubTabs: true })}
        onRunNow={() => void handleRunActiveGroups()}
        onLogout={() => handleLogout()}
      >
        {loadError && !config && (
          <div className="mb-6 px-5 py-4 rounded-3xl text-xs font-semibold flex items-center justify-between bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200 border border-rose-200 dark:border-rose-900">
            <span>{loadError}</span>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="px-4 py-1.5 rounded-full bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
            >
              Réessayer
            </button>
          </div>
        )}

        {loading || !config ? (
          <div className="py-24 flex items-center justify-center gap-2.5 text-sm font-semibold text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-brand-green" />
            Chargement de votre espace TranoGasy...
          </div>
        ) : (
          <>
            {/* Page 1: Dashboard */}
            {activePage === 'dashboard' && (
              <DashboardPage
                analytics={analytics}
                analyticsLoading={analyticsLoading}
                days={analyticsDays}
                onChangeDays={setAnalyticsDays}
                config={config}
                runActive={runActive}
                pendingIosSubscriptionsCount={pendingIosSubscriptionsCount}
                onRunNow={() => void handleRunActiveGroups()}
                onToggleLive={() =>
                  void updateConfigPatch({ isLive: !config.isLive })
                }
                onNavigate={selectPage}
              />
            )}

            {/* Page 1b: Users Analytics & Directory */}
            {visitedPages.has('users') && (
              <div className={activePage === 'users' ? 'block' : 'hidden'}>
                <UsersPage
                  refreshNonce={usersRefreshNonce}
                  onPushToast={pushToast}
                />
              </div>
            )}

            {/* Page 2: Validation Queue */}
            {visitedPages.has('validation') && (
              <div className={activePage === 'validation' ? 'block' : 'hidden'}>
                <PageHeader
                  badge="Modération"
                  subtitle="File d'attente"
                  title="Validation des annonces"
                  description="Vérifiez, corrigez rapidement et publiez les maisons collectées qui nécessitent une attention humaine."
                />
                <ValidationQueueTab
                  userId={userId}
                  groups={groups}
                  refreshNonce={queueRefreshNonce}
                  onCandidateCountDelta={handleCandidateCountDelta}
                  onPushToast={pushToast}
                  onUpdateToast={updateToast}
                />
              </div>
            )}

            {/* Page 2b: iOS Mobile Subscriptions */}
            {visitedPages.has('subscriptions') && (
              <div
                className={activePage === 'subscriptions' ? 'block' : 'hidden'}
              >
                <IosSubscriptionsPage
                  refreshNonce={iosSubscriptionsRefreshNonce}
                  onPendingCountChange={setPendingIosSubscriptionsCount}
                  onPushToast={pushToast}
                />
              </div>
            )}

            {/* Page 3: Published Properties & Claims */}
            {visitedPages.has('properties') && (
              <div className={activePage === 'properties' ? 'block' : 'hidden'}>
                <PageHeader
                  badge="Catalogue"
                  subtitle="En ligne"
                  title="Annonces publiées"
                  description="Consultez toutes les propriétés publiées sur TranoGasy, leur origine et le suivi des réclamations propriétaires."
                />
                <PublishedOriginsTab
                  userId={userId}
                  backfillJob={backfillJob}
                  backfillPollWarning={backfillPollWarning}
                  isStartingBackfill={false}
                  isCancellingBackfill={isCancellingBackfill}
                  showBackfillCard={showBackfillCard}
                  refreshNonce={originsRefreshNonce}
                  onStartBackfill={() => void handleStartBackfill()}
                  onCancelBackfill={() => void handleCancelBackfill()}
                  onRefreshBackfillStatus={() => void pollBackfillStatusNow()}
                  onDismissBackfillCard={handleDismissBackfillCard}
                  onError={handleOriginsError}
                />
              </div>
            )}

            {/* Page 4: Live Scraper Activity */}
            {activePage === 'scraper' && (
              <ScraperActivityPage
                config={config}
                groups={groups}
                runActive={runActive}
                launchingMode={launchingMode}
                isRefreshing={isRefreshing}
                isCancellingRun={isCancellingRun}
                recoveringSnapshotId={recoveringSnapshotId}
                autoSyncIntervalSec={autoSyncIntervalSec}
                runPollWarning={runPollWarning}
                runOutcomeCard={runOutcomeCard}
                displayedSummary={displayedSummary}
                pipelineSteps={buildScraperPipelineSteps(
                  config.lastPollPhase,
                  config.lastPollStatus === 'importing_snapshot' ||
                    launchingMode === 'snapshot',
                )}
                etaFallbackLabel={getScraperEtaFallback(config.lastPollPhase)}
                onToggleLive={() =>
                  void updateConfigPatch({ isLive: !config.isLive })
                }
                onRunNow={() => void handleRunActiveGroups()}
                onCancelRun={() => void handleCancelRun()}
                onRetryRun={() =>
                  void (launchingMode === 'snapshot'
                    ? handleImportSnapshot()
                    : handleRunActiveGroups())
                }
                onDismissOutcome={() => setRunOutcomeCard(null)}
                onDismissLastError={() =>
                  void updateConfigPatch({ lastError: null })
                }
                onRefreshNow={() => void pollRunStatusNow()}
                onSelectSnapshotId={(id) => {
                  setSnapshotInput(id);
                  selectPage('settings');
                  pushToast(
                    {
                      kind: 'ok',
                      title: 'Snapshot prêt à importer',
                      text: `${id} pré-rempli dans Paramètres > Import Snapshot.`,
                    },
                    3500,
                  );
                }}
                onRecoverPendingSnapshot={(id) =>
                  void handleRecoverPendingSnapshot(id)
                }
                onDismissPendingSnapshot={(id) =>
                  void handleDismissPendingSnapshot(id)
                }
                onNavigate={selectPage}
              />
            )}

            {/* Page 5: Facebook Groups */}
            {visitedPages.has('groups') && (
              <div className={activePage === 'groups' ? 'block' : 'hidden'}>
                <PageHeader
                  badge={`${activeGroupsCount} actifs`}
                  subtitle="Sources Facebook"
                  title="Groupes Facebook"
                  description="Ajoutez, activez ou ajustez le volume de collecte pour chaque groupe immobilier surveillé."
                />
                <GroupsManagerTab
                  userId={userId}
                  groups={groups}
                  config={config}
                  isAnyRunActive={runActive}
                  syncingGroupIds={syncingGroupIds}
                  onUpdateGroup={handleUpdateGroupOptimistic}
                  onDeleteGroup={handleDeleteGroupOptimistic}
                  onGroupAdded={handleGroupAdded}
                  onStartSingleGroupRun={handleStartSingleGroupRun}
                  onCancelRun={handleCancelRun}
                  onError={handleGroupError}
                />
              </div>
            )}

            {/* Page 6: Overlap Matrix */}
            {visitedPages.has('overlap') && (
              <div className={activePage === 'overlap' ? 'block' : 'hidden'}>
                <PageHeader
                  badge="Optimisation"
                  subtitle="Qualité des sources"
                  title="Analyse des doublons"
                  description="Identifiez les groupes Facebook qui publient les mêmes annonces afin d'économiser des crédits de collecte."
                />
                <OverlapMatrixTab
                  matrix={matrix}
                  syncingGroupIds={syncingGroupIds}
                  onUpdateGroup={handleUpdateGroupOptimistic}
                />
              </div>
            )}

            {/* Page 7: Settings */}
            {activePage === 'settings' && (
              <SettingsPage
                config={config}
                syncingConfig={syncingConfig}
                runActive={runActive}
                snapshots={snapshots}
                snapshotInput={snapshotInput}
                onChangeSnapshotInput={setSnapshotInput}
                onImportSnapshot={() => void handleImportSnapshot()}
                onUpdateConfig={(patch) => void updateConfigPatch(patch)}
                onNavigate={selectPage}
              />
            )}
          </>
        )}
      </AdminLayout>

      <FloatingOperationHud
        activeRun={
          runActive && config
            ? {
                title:
                  config.lastPollStatus === 'importing_snapshot'
                    ? 'Import Snapshot Bright Data'
                    : 'Collecte Scraper Facebook',
                message: config.lastPollMessage || 'Traitement en cours...',
                percent: config.lastRunProgress?.percent ?? 6,
                startedAt: config.lastPollStartedAt,
                etaSeconds: config.lastRunProgress?.etaSeconds ?? null,
                countLabel:
                  config.lastRunProgress?.unit === 'posts' &&
                  config.lastRunProgress.total > 0
                    ? `${config.lastRunProgress.current}/${config.lastRunProgress.total} posts`
                    : null,
                isCancelling: isCancellingRun,
                onCancel: handleCancelRun,
                onScrollToTop: handleScrollToTop,
              }
            : null
        }
        activeBackfill={backfillJob}
        isCancellingBackfill={isCancellingBackfill}
        onCancelBackfill={handleCancelBackfill}
        onFocusOriginsTab={handleFocusOriginsTab}
        toasts={toasts}
        onDismissToast={dismissToast}
      />
    </>
  );
}
