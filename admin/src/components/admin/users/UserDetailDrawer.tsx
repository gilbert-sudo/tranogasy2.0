import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Heart,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Shield,
  ShieldAlert,
  Smartphone,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import {
  adminUsersService,
  type AdminUserDetailResponse,
  type UserLifecycleTag,
} from '@/services/users.service';
import type { HudToast } from '@/components/admin/scraper/FloatingOperationHud';

interface UserDetailDrawerProps {
  userId: string | null;
  onClose: () => void;
  onUserUpdated: () => void;
  onPushToast: (
    toast: Omit<HudToast, 'id'> & { id?: string },
    autoHideMs?: number,
  ) => string;
}

type DetailTab = 'payments' | 'properties' | 'favorites' | 'comments';

function formatMga(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  return `${Number(amount).toLocaleString('fr-FR')} Ar`;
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

function getLifecycleBadge(tag: UserLifecycleTag): {
  label: string;
  className: string;
} {
  switch (tag) {
    case 'new':
      return {
        label: 'Nouveau (< 30j)',
        className:
          'bg-brand-green/15 text-brand-green-dark dark:text-brand-green border border-brand-green/30',
      };
    case 'old_active':
      return {
        label: 'Ancien actif',
        className:
          'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/30',
      };
    case 'old_inactive':
      return {
        label: 'Ancien inactif',
        className:
          'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-300/60 dark:border-slate-700',
      };
    case 'banned':
      return {
        label: 'Suspendu',
        className:
          'bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30',
      };
    case 'shadow':
      return {
        label: 'Shadow FB',
        className:
          'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30',
      };
  }
}

export default function UserDetailDrawer({
  userId,
  onClose,
  onUserUpdated,
  onPushToast,
}: UserDetailDrawerProps) {
  const [detail, setDetail] = useState<AdminUserDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('payments');

  const [showBanForm, setShowBanForm] = useState(false);
  const [banReason, setBanReason] = useState('');
  const [banBusy, setBanBusy] = useState(false);

  useEffect(() => {
    if (!userId) {
      setDetail(null);
      setError(null);
      setShowBanForm(false);
      setBanReason('');
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setActiveTab('payments');
    setShowBanForm(false);

    adminUsersService
      .getUserDetail(userId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            (err as Error).message ||
              'Impossible de charger les détails de cet utilisateur.',
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const handleCopy = (value: string, label: string) => {
    if (!value) return;
    navigator.clipboard
      ?.writeText(value)
      .then(() => {
        onPushToast(
          {
            kind: 'ok',
            title: 'Copié',
            text: `${label} copié dans le presse-papiers.`,
          },
          2000,
        );
      })
      .catch(() => {});
  };

  const handleToggleBan = async (targetBanned: boolean) => {
    if (!detail) return;
    setBanBusy(true);
    try {
      const updated = await adminUsersService.updateBanStatus(
        detail.user._id,
        targetBanned,
        targetBanned ? banReason : undefined,
      );
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              user: {
                ...prev.user,
                banned: updated.banned,
                banReason: updated.banReason,
                lifecycleTag: updated.banned ? 'banned' : prev.user.lifecycleTag,
              },
            }
          : prev,
      );
      setShowBanForm(false);
      setBanReason('');
      onUserUpdated();
      onPushToast(
        {
          kind: updated.banned ? 'warn' : 'ok',
          title: updated.banned ? 'Compte suspendu' : 'Compte réactivé',
          text: `${updated.username} a été ${updated.banned ? 'suspendu' : 'réactivé'}.`,
        },
        4000,
      );
    } catch (err) {
      onPushToast({
        kind: 'err',
        title: 'Erreur de modération',
        text: (err as Error).message,
      });
    } finally {
      setBanBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {userId && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
          />

          {/* Drawer Panel */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="relative z-10 w-full max-w-2xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200/80 dark:border-slate-800 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 bg-slate-50/70 dark:bg-slate-950/60">
              <div className="flex items-center gap-3 min-w-0">
                {detail?.user.avatar ? (
                  <img
                    src={detail.user.avatar}
                    alt={detail.user.username}
                    className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#5d9612] to-[#7cbd1e] text-white font-display font-black text-lg flex items-center justify-center shrink-0">
                    {(detail?.user.username || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="font-display font-black text-lg text-slate-900 dark:text-white truncate">
                      {detail?.user.username || 'Chargement...'}
                    </h2>
                    {detail && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                          getLifecycleBadge(detail.user.lifecycleTag).className
                        }`}
                      >
                        {getLifecycleBadge(detail.user.lifecycleTag).label}
                      </span>
                    )}
                    {detail &&
                      (detail.user.role === 'admin' ||
                        detail.user.role === 'superadmin') && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30">
                          <Shield size={10} />
                          {detail.user.role}
                        </span>
                      )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    ID : {userId}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                title="Fermer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {loading && (
                <div className="py-20 flex items-center justify-center gap-2.5 text-sm font-semibold text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin text-brand-green" />
                  Chargement du dossier utilisateur...
                </div>
              )}

              {error && !loading && (
                <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-200">
                  {error}
                </div>
              )}

              {detail && !loading && (
                <>
                  {/* Ban warning if suspended */}
                  {detail.user.banned && (
                    <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 flex items-start gap-3">
                      <ShieldAlert
                        size={18}
                        className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5"
                      />
                      <div className="text-xs">
                        <p className="font-bold text-rose-900 dark:text-rose-200">
                          Ce compte est actuellement suspendu
                        </p>
                        {detail.user.banReason && (
                          <p className="text-rose-700 dark:text-rose-300 mt-0.5">
                            Motif : {detail.user.banReason}
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Account & Contact Info Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Phone size={15} className="text-brand-green shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase text-slate-400">
                            Téléphone
                          </p>
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {detail.user.phone || 'Non renseigné'}
                          </p>
                        </div>
                      </div>
                      {detail.user.phone && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(detail.user.phone!, 'Numéro')
                          }
                          className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          title="Copier le numéro"
                        >
                          <Copy size={13} />
                        </button>
                      )}
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Mail size={15} className="text-sky-500 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold uppercase text-slate-400">
                            Email
                          </p>
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {detail.user.email || 'Non renseigné'}
                          </p>
                        </div>
                      </div>
                      {detail.user.email && (
                        <button
                          type="button"
                          onClick={() => handleCopy(detail.user.email!, 'Email')}
                          className="p-1.5 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                          title="Copier l'email"
                        >
                          <Copy size={13} />
                        </button>
                      )}
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 flex items-center gap-2.5">
                      <Calendar size={15} className="text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Inscription
                        </p>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {formatDateTime(detail.user.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 flex items-center gap-2.5">
                      <Clock size={15} className="text-amber-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Dernière connexion
                        </p>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {formatDateTime(detail.user.lastConnectedAt)}
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 flex items-center gap-2.5">
                      <MapPin size={15} className="text-rose-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          Localisation
                        </p>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {detail.user.location || 'Non renseignée'}
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800 flex items-center gap-2.5">
                      <Bell size={15} className="text-indigo-500 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase text-slate-400">
                          App / Push FCM
                        </p>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {detail.user.fcmTokenCount > 0
                            ? `${detail.user.fcmTokenCount} appareil(s) connecté(s)`
                            : 'Aucun jeton push'}
                        </p>
                      </div>
                    </div>
                  </div>

                  {detail.user.bio && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-bold text-slate-400 uppercase text-[10px] block mb-1">
                        Bio
                      </span>
                      {detail.user.bio}
                    </div>
                  )}

                  {detail.user.fbProfileUrl && (
                    <a
                      href={detail.user.fbProfileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 dark:text-sky-400 hover:underline"
                    >
                      <ExternalLink size={13} />
                      Voir le profil Facebook associé
                    </a>
                  )}

                  {/* Subscription & Assistance Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div
                      className={`p-4 rounded-2xl border ${
                        detail.user.subscriptionStatus === 'active'
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                          : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                          <Unlock size={14} className="text-brand-green" />
                          Abonnement Contacts
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            detail.user.subscriptionStatus === 'active'
                              ? 'bg-brand-green text-white'
                              : detail.user.subscriptionStatus === 'expired'
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {detail.user.subscriptionStatus === 'active'
                            ? 'Actif'
                            : detail.user.subscriptionStatus === 'expired'
                              ? 'Expiré'
                              : 'Aucun'}
                        </span>
                      </div>
                      <p className="text-sm font-display font-black text-slate-900 dark:text-white">
                        {detail.user.subscriptionPlanLabel ||
                          (detail.user.hasAllContactsUnlocked
                            ? 'Contacts débloqués'
                            : 'Accès standard')}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        {detail.user.subscriptionExpiresAt
                          ? `Expire le ${formatDateTime(detail.user.subscriptionExpiresAt)}`
                          : 'Aucune date d’expiration'}
                      </p>
                      {detail.user.subscriptionStatus === 'active' &&
                        detail.user.subscriptionExpiresAt && (
                          <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                            {formatRelativeRemaining(
                              detail.user.subscriptionExpiresAt,
                            )}
                          </p>
                        )}
                    </div>

                    <div
                      className={`p-4 rounded-2xl border ${
                        detail.user.assistanceStatus === 'active'
                          ? 'bg-purple-50/70 dark:bg-purple-950/30 border-purple-200 dark:border-purple-800'
                          : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                          <Smartphone size={14} className="text-purple-500" />
                          Assistance iOS
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            detail.user.assistanceStatus === 'active'
                              ? 'bg-purple-600 text-white'
                              : detail.user.assistanceStatus === 'expired'
                                ? 'bg-amber-500 text-white'
                                : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {detail.user.assistanceStatus === 'active'
                            ? 'Active'
                            : detail.user.assistanceStatus === 'expired'
                              ? 'Expirée'
                              : 'Aucune'}
                        </span>
                      </div>
                      <p className="text-sm font-display font-black text-slate-900 dark:text-white">
                        {detail.user.assistancePlanLabel || 'Non souscrite'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        Total dépensé :{' '}
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          {formatMga(detail.summary.totalSpentMga)}
                        </span>{' '}
                        ({detail.summary.confirmedPaymentsCount} paiement
                        {detail.summary.confirmedPaymentsCount > 1 ? 's' : ''})
                      </p>
                    </div>
                  </div>

                  {/* Activity Mini-KPIs */}
                  <div className="grid grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-center">
                      <Building2
                        size={15}
                        className="mx-auto text-brand-green mb-1"
                      />
                      <p className="text-lg font-display font-black text-slate-900 dark:text-white">
                        {detail.summary.totalPropertiesCount}
                      </p>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">
                        Annonces
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-center">
                      <Heart size={15} className="mx-auto text-rose-500 mb-1" />
                      <p className="text-lg font-display font-black text-slate-900 dark:text-white">
                        {detail.summary.totalFavoritesCount}
                      </p>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">
                        Favoris
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-center">
                      <MessageSquare
                        size={15}
                        className="mx-auto text-sky-500 mb-1"
                      />
                      <p className="text-lg font-display font-black text-slate-900 dark:text-white">
                        {detail.summary.totalCommentsCount}
                      </p>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">
                        Avis
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-center">
                      <Bell size={15} className="mx-auto text-amber-500 mb-1" />
                      <p className="text-lg font-display font-black text-slate-900 dark:text-white">
                        {detail.summary.totalNotifications}
                      </p>
                      <p className="text-[10px] font-bold text-slate-400 uppercase">
                        Notifs
                      </p>
                    </div>
                  </div>

                  {/* Tabbed Activity Feed */}
                  <div>
                    <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/70 mb-4 overflow-x-auto">
                      {(
                        [
                          {
                            id: 'payments',
                            label: `Paiements (${detail.recentPayments.length})`,
                            icon: <CreditCard size={13} />,
                          },
                          {
                            id: 'properties',
                            label: `Annonces (${detail.recentProperties.length})`,
                            icon: <Building2 size={13} />,
                          },
                          {
                            id: 'favorites',
                            label: `Favoris (${detail.recentFavorites.length})`,
                            icon: <Heart size={13} />,
                          },
                          {
                            id: 'comments',
                            label: `Commentaires (${detail.recentComments.length})`,
                            icon: <MessageSquare size={13} />,
                          },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setActiveTab(tab.id)}
                          className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                            activeTab === tab.id
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white'
                          }`}
                        >
                          {tab.icon}
                          <span>{tab.label}</span>
                        </button>
                      ))}
                    </div>

                    {activeTab === 'payments' && (
                      <div className="space-y-2.5">
                        {detail.recentPayments.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-8">
                            Aucun paiement enregistré pour cet utilisateur.
                          </p>
                        ) : (
                          detail.recentPayments.map((p) => (
                            <div
                              key={p._id}
                              className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-black text-slate-900 dark:text-white">
                                    {formatMga(p.amount)}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                                      p.status === 'confirmed'
                                        ? 'bg-emerald-500 text-white'
                                        : p.status === 'pending'
                                          ? 'bg-amber-500 text-white'
                                          : 'bg-rose-500 text-white'
                                    }`}
                                  >
                                    {p.status}
                                  </span>
                                  <span className="text-[10px] font-bold uppercase text-slate-400">
                                    {p.papiPaymentMethod || p.operator}
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-1">
                                  {p.reason} • Ref: {p.ref}
                                </p>
                              </div>
                              <span className="text-[11px] text-slate-400 shrink-0">
                                {formatDateTime(p.created_at)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {activeTab === 'properties' && (
                      <div className="space-y-2.5">
                        {detail.recentProperties.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-8">
                            Aucune annonce publiée par cet utilisateur.
                          </p>
                        ) : (
                          detail.recentProperties.map((prop) => (
                            <div
                              key={prop._id}
                              className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 flex items-center gap-3"
                            >
                              {prop.thumbnail ? (
                                <img
                                  src={prop.thumbnail}
                                  alt={prop.title}
                                  className="w-12 h-12 rounded-xl object-cover shrink-0"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-xl bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-400 shrink-0">
                                  <Building2 size={18} />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {prop.title}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {prop.type === 'sale' ? 'Vente' : 'Location'} •{' '}
                                  {formatMga(
                                    prop.type === 'sale' ? prop.price : prop.rent,
                                  )}
                                  {prop.city ? ` • ${prop.city}` : ''}
                                </p>
                              </div>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {formatDateTime(prop.created_at)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {activeTab === 'favorites' && (
                      <div className="space-y-2.5">
                        {detail.recentFavorites.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-8">
                            Aucun favori enregistré.
                          </p>
                        ) : (
                          detail.recentFavorites.map((fav) => (
                            <div
                              key={fav._id}
                              className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {fav.propertyTitle}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {fav.propertyType === 'sale'
                                    ? `Vente • ${formatMga(fav.price)}`
                                    : fav.propertyType === 'rent'
                                      ? `Location • ${formatMga(fav.rent)}`
                                      : 'Annonce'}
                                </p>
                              </div>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {formatDateTime(fav.created_at)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {activeTab === 'comments' && (
                      <div className="space-y-2.5">
                        {detail.recentComments.length === 0 ? (
                          <p className="text-xs text-slate-400 text-center py-8">
                            Aucun commentaire publié.
                          </p>
                        ) : (
                          detail.recentComments.map((c) => (
                            <div
                              key={c._id}
                              className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-800 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-slate-700 dark:text-slate-300 truncate">
                                  Sur : {c.propertyTitle}
                                </span>
                                <span className="text-slate-400 shrink-0">
                                  {formatDateTime(c.created_at)}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                {c.content}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Moderation Footer */}
            {detail && detail.user.role !== 'superadmin' && (
              <div className="px-6 py-4 border-t border-slate-200/70 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 shrink-0">
                {showBanForm ? (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={banReason}
                      onChange={(e) => setBanReason(e.target.value)}
                      placeholder="Motif de la suspension (optionnel)..."
                      className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowBanForm(false)}
                        className="px-3.5 py-1.5 rounded-full text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        disabled={banBusy}
                        onClick={() => void handleToggleBan(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-60 cursor-pointer"
                      >
                        {banBusy ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Ban size={13} />
                        )}
                        Confirmer la suspension
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Action de modération du compte
                    </span>
                    {detail.user.banned ? (
                      <button
                        type="button"
                        disabled={banBusy}
                        onClick={() => void handleToggleBan(false)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                      >
                        {banBusy ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <UserCheck size={14} />
                        )}
                        Réactiver le compte
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowBanForm(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900 hover:bg-rose-600 hover:text-white transition-colors cursor-pointer"
                      >
                        <Ban size={14} />
                        Suspendre le compte
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
