import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Unlock,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import type { HudToast } from '@/components/admin/scraper/FloatingOperationHud';
import {
  adminPaymentsService,
  type IosSubscriptionFilter,
  type IosSubscriptionItem,
  type IosSubscriptionStats,
} from '@/services/payments.service';

interface IosSubscriptionsPageProps {
  refreshNonce: number;
  onPendingCountChange: (count: number) => void;
  onPushToast: (
    toast: Omit<HudToast, 'id'> & { id?: string },
    autoHideMs?: number,
  ) => string;
}

const FILTER_TABS: Array<{
  id: IosSubscriptionFilter;
  label: string;
  statKey?: keyof IosSubscriptionStats;
}> = [
  {
    id: 'pending_activation',
    label: 'En attente',
    statKey: 'pendingActivationCount',
  },
  { id: 'approved', label: 'Activés', statKey: 'approvedCount' },
  { id: 'rejected', label: 'Refusés', statKey: 'rejectedCount' },
  { id: 'unpaid', label: 'Paiement en cours', statKey: 'unpaidCount' },
  { id: 'all', label: 'Tous' },
];

function formatOperatorLabel(operator?: string, papiMethod?: string | null): string {
  const raw = String(papiMethod || operator || '').toUpperCase();
  if (raw.includes('MVOLA')) return 'MVola';
  if (raw.includes('ORANGE')) return 'Orange Money';
  if (raw.includes('AIRTEL')) return 'Airtel Money';
  if (raw.includes('CARD') || raw.includes('VISA') || raw.includes('BRED')) {
    return 'Carte bancaire';
  }
  return operator ? operator.toUpperCase() : 'Papi';
}

function formatMga(amount: number): string {
  return `${Number(amount || 0).toLocaleString('fr-FR')} Ar`;
}

function formatDateTime(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRelativeRemaining(value?: string | null): string | null {
  if (!value) return null;
  const diffMs = new Date(value).getTime() - Date.now();
  if (diffMs <= 0) return 'Expiré';
  const totalHours = Math.floor(diffMs / 3600000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) return `${days}j ${hours}h restant(s)`;
  if (totalHours > 0) return `${totalHours}h restante(s)`;
  const mins = Math.max(1, Math.floor(diffMs / 60000));
  return `${mins} min restante(s)`;
}

export default function IosSubscriptionsPage({
  refreshNonce,
  onPendingCountChange,
  onPushToast,
}: IosSubscriptionsPageProps) {
  const [filter, setFilter] = useState<IosSubscriptionFilter>('pending_activation');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<IosSubscriptionItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [stats, setStats] = useState<IosSubscriptionStats>({
    pendingActivationCount: 0,
    approvedCount: 0,
    rejectedCount: 0,
    unpaidCount: 0,
    approvedTodayCount: 0,
    totalConfirmedRevenueMga: 0,
  });

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionModal, setActionModal] = useState<{
    kind: 'reject' | 'revoke';
    item: IosSubscriptionItem;
    note: string;
  } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 280);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadData = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await adminPaymentsService.listIosSubscriptions({
          filter,
          search: debouncedSearch,
          page,
          limit: 20,
        });
        setItems(res.items);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        setStats(res.stats);
        onPendingCountChange(res.stats.pendingActivationCount);
      } catch (err) {
        const msg = (err as Error).message || 'Impossible de charger les abonnements iOS.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filter, debouncedSearch, page, onPendingCountChange],
  );

  useEffect(() => {
    void loadData();
  }, [loadData, refreshNonce]);

  const handleCopy = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        onPushToast(
          { kind: 'ok', title: 'Copié', text: `${label} copié dans le presse-papiers.` },
          2200,
        );
      })
      .catch(() => {});
  };

  const handleApprove = async (item: IosSubscriptionItem) => {
    setBusyId(item._id);
    try {
      const res = await adminPaymentsService.approve(item._id);
      onPushToast(
        {
          kind: 'ok',
          title: 'Abonnement iOS activé',
          text: `${item.user?.username || item.phoneNumber || item.ref} — contacts débloqués (${res.subscriptionPlanLabel}) jusqu'au ${formatDateTime(res.subscriptionExpiresAt)}.`,
        },
        5500,
      );
      await loadData({ silent: true });
    } catch (err) {
      onPushToast({
        kind: 'err',
        title: 'Erreur lors de la validation',
        text: (err as Error).message,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmRejectOrRevoke = async () => {
    if (!actionModal) return;
    const { kind, item, note } = actionModal;
    setBusyId(item._id);
    try {
      if (kind === 'reject') {
        await adminPaymentsService.reject(item._id, { note });
        onPushToast(
          {
            kind: 'warn',
            title: 'Demande refusée',
            text: `La demande ${item.ref} a été marquée comme refusée.`,
          },
          4000,
        );
      } else {
        await adminPaymentsService.revoke(item._id, { note });
        onPushToast(
          {
            kind: 'warn',
            title: 'Accès révoqué',
            text: `L'accès aux contacts de ${item.user?.username || item.ref} a été révoqué.`,
          },
          4500,
        );
      }
      setActionModal(null);
      await loadData({ silent: true });
    } catch (err) {
      onPushToast({
        kind: 'err',
        title: kind === 'reject' ? 'Erreur de refus' : 'Erreur de révocation',
        text: (err as Error).message,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncPapi = async (item: IosSubscriptionItem) => {
    setBusyId(item._id);
    try {
      const res = await adminPaymentsService.syncWithPapi(item.ref);
      onPushToast(
        {
          kind: res.status === 'confirmed' ? 'ok' : 'warn',
          title:
            res.status === 'confirmed'
              ? 'Paiement confirmé par Papi !'
              : `Statut Papi : ${res.status}`,
          text:
            res.status === 'confirmed'
              ? `${item.ref} est maintenant prêt pour votre validation dans "En attente".`
              : `La transaction ${item.ref} est toujours au statut "${res.status}".`,
        },
        4500,
      );
      await loadData({ silent: true });
    } catch (err) {
      onPushToast({
        kind: 'err',
        title: 'Erreur synchronisation Papi',
        text: (err as Error).message,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        badge="Mobile iOS"
        subtitle="Validation manuelle"
        title="Abonnements iOS"
        description="Validez les paiements d'assistance effectués depuis l'application iOS afin de débloquer l'accès aux numéros de téléphone."
        actions={
          <button
            type="button"
            onClick={() => void loadData({ silent: true })}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-brand-green/60 shadow-xs transition-all cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              size={14}
              className={refreshing || loading ? 'animate-spin' : ''}
            />
            Actualiser
          </button>
        }
      />

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setFilter('pending_activation');
            setPage(1);
          }}
          className={`text-left rounded-3xl p-5 border transition-all cursor-pointer ${
            stats.pendingActivationCount > 0
              ? 'bg-amber-50/90 dark:bg-amber-950/25 border-amber-300/80 dark:border-amber-700/60 shadow-sm'
              : 'bg-white dark:bg-slate-900 border-slate-200/70 dark:border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              En attente de validation
            </span>
            <div
              className={`w-9 h-9 rounded-2xl flex items-center justify-center ${
                stats.pendingActivationCount > 0
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
              }`}
            >
              <Clock size={17} />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-display font-black text-slate-900 dark:text-white">
              {stats.pendingActivationCount}
            </span>
            <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
              {stats.pendingActivationCount > 0
                ? 'À activer maintenant'
                : 'Tout est à jour'}
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setFilter('approved');
            setPage(1);
          }}
          className="text-left rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 hover:border-brand-green/50 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Abonnements activés
            </span>
            <div className="w-9 h-9 rounded-2xl bg-brand-green/15 text-brand-green-dark dark:text-brand-green flex items-center justify-center">
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-display font-black text-slate-900 dark:text-white">
              {stats.approvedCount}
            </span>
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              +{stats.approvedTodayCount} aujourd&apos;hui
            </span>
          </div>
        </button>

        <div className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Revenus iOS confirmés
            </span>
            <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <CreditCard size={17} />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-display font-black text-slate-900 dark:text-white">
              {formatMga(stats.totalConfirmedRevenueMga)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setFilter('unpaid');
            setPage(1);
          }}
          className="text-left rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-all cursor-pointer"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
              Paiements Papi en cours / échoués
            </span>
            <div className="w-9 h-9 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
              <Smartphone size={17} />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-display font-black text-slate-900 dark:text-white">
              {stats.unpaidCount}
            </span>
            <span className="text-xs font-semibold text-slate-400">
              Non confirmés Papi
            </span>
          </div>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            const count = tab.statKey ? stats[tab.statKey] : null;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilter(tab.id);
                  setPage(1);
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                    : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-800'
                }`}
              >
                <span>{tab.label}</span>
                {count !== null && count !== undefined && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      tab.id === 'pending_activation' && count > 0
                        ? 'bg-amber-500 text-white'
                        : active
                          ? 'bg-white/20 dark:bg-slate-900/20'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Rechercher nom, téléphone, email, réf..."
            className="w-full pl-9 pr-4 py-2 rounded-full text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-brand-green"
          />
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="rounded-3xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-5 py-4 flex items-center justify-between text-xs font-semibold text-rose-700 dark:text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3.5 py-1.5 rounded-full bg-rose-600 text-white font-bold cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 py-16 flex items-center justify-center gap-2.5 text-sm font-semibold text-slate-500">
          <Loader2 className="w-5 h-5 animate-spin text-brand-green" />
          Chargement des abonnements iOS...
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 py-16 px-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-3">
            <Smartphone size={22} />
          </div>
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white mb-1">
            {filter === 'pending_activation'
              ? 'Aucun abonnement iOS en attente'
              : 'Aucun paiement trouvé'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {filter === 'pending_activation'
              ? "Dès qu'un utilisateur iPhone règle un forfait dans l'application mobile, sa demande apparaît ici pour validation en un clic."
              : 'Essayez un autre filtre ou une autre recherche.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isBusy = busyId === item._id;
            const user = item.user;
            const userHasActiveAccess = Boolean(
              user?.hasAllContactsUnlocked ||
                (user?.subscriptionExpiresAt &&
                  new Date(user.subscriptionExpiresAt).getTime() > Date.now()),
            );
            const remainingLabel = formatRelativeRemaining(
              user?.subscriptionExpiresAt,
            );
            const displayPhone = item.phoneNumber || user?.phone || '';

            return (
              <div
                key={item._id}
                className={`rounded-3xl bg-white dark:bg-slate-900 border p-5 transition-all ${
                  item.effectiveAdminStatus === 'pending'
                    ? 'border-amber-300/80 dark:border-amber-700/60 shadow-sm'
                    : 'border-slate-200/70 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  {/* Left: User & Payment Info */}
                  <div className="flex items-start gap-4 min-w-0 flex-1">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#5d9612] to-[#7cbd1e] text-white font-display font-bold text-base flex items-center justify-center shrink-0 shadow-xs">
                      {(user?.username || 'U').charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2">
                      {/* Header line */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                          {user?.username || 'Utilisateur inconnu'}
                        </span>

                        {/* Status pill */}
                        {item.effectiveAdminStatus === 'pending' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                            <Clock size={11} />
                            En attente de validation
                          </span>
                        )}
                        {item.effectiveAdminStatus === 'approved' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300">
                            <CheckCircle2 size={11} />
                            Activé
                          </span>
                        )}
                        {item.effectiveAdminStatus === 'rejected' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300">
                            <XCircle size={11} />
                            Refusé / Révoqué
                          </span>
                        )}
                        {item.effectiveAdminStatus === 'unpaid' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            Papi : {item.status}
                          </span>
                        )}

                        {/* Current user access pill */}
                        {userHasActiveAccess ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-brand-green/15 text-brand-green-dark dark:text-brand-green">
                            <Unlock size={11} />
                            Contacts débloqués
                            {remainingLabel ? ` (${remainingLabel})` : ''}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                            <Lock size={11} />
                            Contacts verrouillés
                          </span>
                        )}
                      </div>

                      {/* Contact & metadata line */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {displayPhone && (
                          <button
                            type="button"
                            onClick={() => handleCopy(displayPhone, 'Numéro')}
                            className="inline-flex items-center gap-1.5 hover:text-brand-green-dark dark:hover:text-brand-green font-semibold cursor-pointer"
                            title="Copier le numéro"
                          >
                            <Phone size={12} />
                            <span>{displayPhone}</span>
                            <Copy size={11} className="opacity-60" />
                          </button>
                        )}
                        {user?.email && (
                          <span className="inline-flex items-center gap-1.5">
                            <Mail size={12} />
                            <span>{user.email}</span>
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopy(item.ref, 'Référence')}
                          className="inline-flex items-center gap-1 font-mono text-[11px] px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                          title="Copier la référence"
                        >
                          {item.ref}
                          <Copy size={10} className="opacity-60" />
                        </button>
                      </div>

                      {/* Plan + Payment details */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900 dark:bg-slate-800 text-white font-bold">
                          Forfait {item.planLabel}
                        </span>
                        <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-black border border-emerald-200/70 dark:border-emerald-800/60">
                          {formatMga(item.amount)}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold">
                          {formatOperatorLabel(item.operator, item.papiPaymentMethod)}
                        </span>
                        <span className="text-slate-400">
                          Payé le {formatDateTime(item.created_at)}
                        </span>
                      </div>

                      {/* Admin audit line if already processed */}
                      {(item.adminActivatedAt || item.adminNote || item.failureReason) && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                          {item.adminActivatedAt && (
                            <span className="inline-flex items-center gap-1">
                              <UserIcon size={11} />
                              Traité le {formatDateTime(item.adminActivatedAt)}
                              {item.adminActivatedBy?.username
                                ? ` par ${item.adminActivatedBy.username}`
                                : ''}
                            </span>
                          )}
                          {item.subscriptionExpiresAt &&
                            item.effectiveAdminStatus === 'approved' && (
                              <span>
                                • Valable jusqu&apos;au{' '}
                                <strong className="text-slate-700 dark:text-slate-200">
                                  {formatDateTime(item.subscriptionExpiresAt)}
                                </strong>
                              </span>
                            )}
                          {item.adminNote && (
                            <span className="italic text-slate-600 dark:text-slate-300">
                              • Note : {item.adminNote}
                            </span>
                          )}
                          {item.failureReason && item.status !== 'confirmed' && (
                            <span className="text-rose-600 dark:text-rose-400">
                              • Papi : {item.failureReason}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 xl:justify-end">
                    {item.effectiveAdminStatus === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApprove(item)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold text-white bg-gradient-to-r from-[#5d9612] via-[#7cbd1e] to-[#68a614] hover:from-[#4c7d0e] hover:to-[#5d9612] shadow-md shadow-brand-green/25 transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <CheckCircle2 size={15} />
                          )}
                          Accepter &amp; Débloquer ({item.planLabel})
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setActionModal({ kind: 'reject', item, note: '' })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 border border-rose-200/70 dark:border-rose-800/50 transition-all cursor-pointer disabled:opacity-60"
                        >
                          <XCircle size={14} />
                          Refuser
                        </button>
                      </>
                    )}

                    {item.effectiveAdminStatus === 'approved' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setActionModal({ kind: 'revoke', item, note: '' })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-all cursor-pointer disabled:opacity-60"
                      >
                        <ShieldAlert size={14} />
                        Révoquer l&apos;accès
                      </button>
                    )}

                    {item.effectiveAdminStatus === 'rejected' &&
                      item.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleApprove(item)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-brand-green-dark dark:text-brand-green bg-brand-green/10 hover:bg-brand-green/20 transition-all cursor-pointer disabled:opacity-60"
                        >
                          {isBusy ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <CheckCircle2 size={14} />
                          )}
                          Activer finalement
                        </button>
                      )}

                    {item.effectiveAdminStatus === 'unpaid' &&
                      item.status === 'pending' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleSyncPapi(item)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer disabled:opacity-60"
                        >
                          <RefreshCw
                            size={13}
                            className={isBusy ? 'animate-spin' : ''}
                          />
                          Vérifier Papi
                        </button>
                      )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
          <span>
            Page {page} sur {totalPages} ({total} élément{total > 1 ? 's' : ''})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Précédent
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-3.5 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 disabled:opacity-40 cursor-pointer"
            >
              Suivant
            </button>
          </div>
        </div>
      )}

      {/* Reject / Revoke confirmation modal */}
      {actionModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !busyId && setActionModal(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="font-display font-black text-lg text-slate-900 dark:text-white">
                {actionModal.kind === 'reject'
                  ? 'Refuser cette demande iOS ?'
                  : "Révoquer l'accès aux contacts ?"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {actionModal.kind === 'reject'
                  ? `La demande ${actionModal.item.ref} (${actionModal.item.user?.username || actionModal.item.phoneNumber || ''}) sera classée comme refusée sans débloquer les numéros.`
                  : `L'abonnement actif de ${actionModal.item.user?.username || actionModal.item.ref} sera immédiatement désactivé.`}
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                Note interne (optionnelle)
              </label>
              <input
                type="text"
                value={actionModal.note}
                onChange={(e) =>
                  setActionModal((prev) =>
                    prev ? { ...prev, note: e.target.value } : null,
                  )
                }
                placeholder="Ex: Doublon, remboursement demandé..."
                className="w-full px-3.5 py-2.5 rounded-2xl text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-green"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setActionModal(null)}
                className="px-4 py-2 rounded-full text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => void handleConfirmRejectOrRevoke()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer disabled:opacity-60"
              >
                {busyId && <Loader2 size={13} className="animate-spin" />}
                {actionModal.kind === 'reject'
                  ? 'Confirmer le refus'
                  : 'Confirmer la révocation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
