import React from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  Clock,
  Download,
  Loader2,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import PageHeader from '@/components/layout/PageHeader';
import AsyncToggleSwitch from '@/components/admin/scraper/AsyncToggleSwitch';
import type {
  BrightDataSnapshotMeta,
  FbIngestionConfig,
} from '@/services/fbIngestion.service';
import type { AdminPage } from '@/components/layout/AdminSidebar';

export const GEMINI_MODELS = [
  {
    value: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite (Recommandé — Rapide & Quotas élevés)',
  },
  {
    value: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite (Rapide / Secours)',
  },
  { value: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash (Standard)' },
  { value: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash (Précis)' },
  {
    value: 'gemini-3-flash-preview',
    label: 'Gemini 3 Flash Preview (Quota limité)',
  },
];

interface SettingsPageProps {
  config: FbIngestionConfig;
  syncingConfig: boolean;
  runActive: boolean;
  snapshots: BrightDataSnapshotMeta[];
  snapshotInput: string;
  onChangeSnapshotInput: (val: string) => void;
  onImportSnapshot: () => void;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
  onNavigate: (page: AdminPage) => void;
}

export default function SettingsPage({
  config,
  syncingConfig,
  runActive,
  snapshots,
  snapshotInput,
  onChangeSnapshotInput,
  onImportSnapshot,
  onUpdateConfig,
  onNavigate,
}: SettingsPageProps) {
  const autoApproveEnabled = config.autoApproveEnabled ?? true;
  const allowEstimatedPrice = config.autoApproveAllowEstimatedPrice ?? true;
  const minScore = config.autoApproveMinQualityScore ?? 75;
  const smartRotationEnabled = config.smartRotationEnabled ?? false;

  return (
    <div>
      <PageHeader
        badge="Configuration"
        subtitle="Système & IA"
        title="Paramètres"
        description="Ajustez la cadence de collecte, la validation automatique par IA et les options avancées en toute simplicité."
        actions={
          syncingConfig ? (
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500">
              <Loader2 size={14} className="animate-spin text-brand-green" />
              Enregistrement...
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-500 text-white text-xs font-bold shadow-sm">
              <ShieldCheck size={14} />
              Synchronisé
            </span>
          )
        }
      />

      {/* Klaus 2-Column Atelier Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Thematic Settings Cards (8 cols) */}
        <div className="xl:col-span-8 space-y-5">
          {/* Card 01: Collection Schedule */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200/70 dark:border-slate-800 shadow-sm space-y-6"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#5d9612] to-[#7cbd1e] text-white flex items-center justify-center shadow-md shadow-brand-green/20 shrink-0">
                <Clock size={20} />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-brand-green-dark dark:text-brand-green">
                  01 / Rythme de collecte
                </span>
                <h2 className="text-lg font-display font-black text-slate-900 dark:text-white">
                  Fréquence &amp; Horaires actifs
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 ml-1">
                  Fréquence de collecte
                </label>
                <select
                  value={config.pollIntervalMinutes}
                  onChange={(e) =>
                    onUpdateConfig({
                      pollIntervalMinutes: Number(e.target.value),
                    })
                  }
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-brand-green/60 focus:ring-4 focus:ring-brand-green/10 transition-all"
                >
                  <option value={10}>Toutes les 10 minutes (Ultra-réactif)</option>
                  <option value={15}>Toutes les 15 minutes</option>
                  <option value={30}>Toutes les 30 minutes (Équilibré)</option>
                  <option value={60}>Toutes les 60 minutes (Économie)</option>
                </select>
                <p className="text-xs text-slate-400 ml-1">
                  Détermine l&apos;intervalle entre deux vérifications des groupes Facebook.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-slate-700 text-white flex items-center justify-center shrink-0">
                      <Moon size={15} />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        Mode nuit ({config.activeHourStart}h – {config.activeHourEnd}h)
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Pause automatique la nuit (heure de Tana)
                      </p>
                    </div>
                  </div>
                  <AsyncToggleSwitch
                    checked={config.onlyActiveHours}
                    size="sm"
                    label="Activer la collecte uniquement pendant les heures actives de Tana"
                    onToggle={() =>
                      onUpdateConfig({
                        onlyActiveHours: !config.onlyActiveHours,
                      })
                    }
                  />
                </div>
                <p className="text-[11px] font-medium text-slate-400">
                  Économise environ 33% de crédits en évitant de collecter la nuit.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    smartRotationEnabled
                      ? 'bg-emerald-500 text-white'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  <RefreshCw size={16} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      Rotation intelligente des groupes
                    </p>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        smartRotationEnabled
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {smartRotationEnabled ? 'Économie de crédits' : 'Pleine vitesse'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {smartRotationEnabled
                      ? 'Collecte un sous-ensemble rotatif (~5 groupes) par cycle pour économiser ~45–55% de crédits Bright Data.'
                      : 'Désactivée : collecte tous les groupes actifs à chaque cycle pour une couverture maximale.'}
                  </p>
                </div>
              </div>
              <AsyncToggleSwitch
                checked={smartRotationEnabled}
                size="sm"
                label="Activer la rotation intelligente des groupes pour économiser des crédits"
                onToggle={() =>
                  onUpdateConfig({
                    smartRotationEnabled: !smartRotationEnabled,
                  })
                }
              />
            </div>
          </motion.section>

          {/* Card 02: AI & Zero-Touch Auto-Validation */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.08 }}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200/70 dark:border-slate-800 shadow-sm space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
                  <Zap size={20} />
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                    02 / Intelligence Artificielle
                  </span>
                  <h2 className="text-lg font-display font-black text-slate-900 dark:text-white">
                    Validation Automatique IA (&laquo; Zero-Touch &raquo;)
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-black ${
                    autoApproveEnabled
                      ? 'bg-emerald-500 text-white'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {autoApproveEnabled ? 'ACTIF' : 'MANUEL'}
                </span>
                <AsyncToggleSwitch
                  checked={autoApproveEnabled}
                  size="sm"
                  label="Activer l'auto-publication IA des annonces fiables"
                  onToggle={() =>
                    onUpdateConfig({
                      autoApproveEnabled: !autoApproveEnabled,
                    })
                  }
                />
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Lorsque cette option est activée, les annonces complètes (avec téléphone, photos, Fokontany fiable et score de qualité suffisant) sont publiées directement sur le site sans attendre de validation manuelle.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 ml-1">
                  Score de qualité minimum
                </label>
                <select
                  value={minScore}
                  onChange={(e) =>
                    onUpdateConfig({
                      autoApproveMinQualityScore: Number(e.target.value),
                    })
                  }
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-brand-green/60 focus:ring-4 focus:ring-brand-green/10 transition-all"
                >
                  <option value={65}>65 / 100 — Large (plus d&apos;auto-publications)</option>
                  <option value={75}>75 / 100 — Recommandé (équilibré)</option>
                  <option value={85}>85 / 100 — Strict (très sélectif)</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 ml-1 flex items-center gap-1.5">
                  <Sparkles size={12} className="text-brand-green" /> Modèle IA Gemini
                </label>
                <select
                  value={config.geminiModel}
                  onChange={(e) =>
                    onUpdateConfig({ geminiModel: e.target.value })
                  }
                  className="w-full px-4 py-3 rounded-2xl border-2 border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-brand-green/60 focus:ring-4 focus:ring-brand-green/10 transition-all"
                >
                  {GEMINI_MODELS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">
                  Inclure les annonces avec prix estimé par l&apos;IA
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Autorise la publication automatique même si le propriétaire n&apos;a pas écrit le prix (l&apos;estimation TranoGasy sera affichée).
                </p>
              </div>
              <AsyncToggleSwitch
                checked={allowEstimatedPrice}
                size="sm"
                label="Inclure prix estimé IA"
                onToggle={() =>
                  onUpdateConfig({
                    autoApproveAllowEstimatedPrice: !allowEstimatedPrice,
                  })
                }
              />
            </div>
          </motion.section>

          {/* Card 03: Advanced Snapshot Import */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.16 }}
            className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-7 border border-slate-200/70 dark:border-slate-800 shadow-sm space-y-5"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center shadow-md shrink-0">
                <Download size={20} />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  03 / Outil avancé (Gratuit)
                </span>
                <h2 className="text-lg font-display font-black text-slate-900 dark:text-white">
                  Importer un Snapshot Bright Data
                </h2>
              </div>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              Permet de ré-importer gratuitement une collecte déjà existante sur Bright Data à partir de son identifiant (<code className="font-mono font-bold text-slate-700 dark:text-slate-300">sd_...</code>).
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={snapshotInput}
                onChange={(e) => onChangeSnapshotInput(e.target.value)}
                list="bd-snapshots-settings"
                placeholder="sd_..."
                className="flex-1 px-4 py-3 rounded-2xl border-2 border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 font-mono text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-brand-green/60 focus:ring-4 focus:ring-brand-green/10 transition-all"
              />
              <datalist id="bd-snapshots-settings">
                {snapshots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} ({s.dataset_size ?? '?'} items)
                  </option>
                ))}
              </datalist>
              <button
                type="button"
                disabled={runActive || !snapshotInput.trim()}
                onClick={onImportSnapshot}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-xs font-bold text-white bg-gradient-to-r from-[#5d9612] to-[#7cbd1e] hover:from-[#4c7d0e] hover:to-[#68a614] shadow-lg shadow-brand-green/25 transition-all active:scale-95 disabled:opacity-50 cursor-pointer shrink-0"
              >
                {runActive ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Download size={15} />
                )}
                <span>Importer ce snapshot</span>
              </button>
            </div>
          </motion.section>
        </div>

        {/* Right Column: Sticky Companion Summary Dossier (Klaus Style, 4 cols) */}
        <motion.aside
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.12 }}
          className="xl:col-span-4 xl:sticky xl:top-[164px]"
        >
          <div className="bg-white dark:bg-slate-900 rounded-3xl overflow-hidden border border-slate-200/70 dark:border-slate-800 shadow-xl shadow-slate-200/40 dark:shadow-black/30">
            {/* Banner Header */}
            <div className="bg-gradient-to-br from-[#3f6d0a] via-[#5d9612] to-[#7cbd1e] p-6 text-white relative overflow-hidden">
              <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/15 blur-2xl pointer-events-none" />
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-white/20 backdrop-blur-sm mb-3">
                <Sparkles size={11} /> Résumé actif
              </span>
              <h3 className="text-xl font-display font-black tracking-tight">
                Configuration actuelle
              </h3>
              <p className="text-xs text-white/80 mt-1">
                Toutes vos modifications sont appliquées immédiatement en temps réel.
              </p>
              <div className="mt-4 h-0.5 bg-gradient-to-r from-amber-300 via-white/50 to-transparent" />
            </div>

            {/* Summary Items */}
            <div className="p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 font-semibold">Statut général</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-black text-[10px] ${
                    config.isLive
                      ? 'bg-emerald-500 text-white'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {config.isLive ? 'ACTIF 24/7' : 'EN PAUSE'}
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 font-semibold">Fréquence</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  Toutes les {config.pollIntervalMinutes} min
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 font-semibold">Mode nuit</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {config.onlyActiveHours
                    ? `${config.activeHourStart}h – ${config.activeHourEnd}h`
                    : 'Désactivé (24h/24)'}
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 font-semibold">Rotation intelligente</span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-black text-[10px] ${
                    smartRotationEnabled
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  {smartRotationEnabled ? 'Économie (~5 grp)' : 'Pleine vitesse'}
                </span>
              </div>

              <div className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 font-semibold">Auto-publication IA</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {autoApproveEnabled ? `Actif (≥ ${minScore}/100)` : 'Manuel'}
                </span>
              </div>

              <div className="flex items-center justify-between py-2">
                <span className="text-slate-500 font-semibold">Modèle IA</span>
                <span className="font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  {config.geminiModel}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('scraper')}
                className="w-full mt-2 py-3 px-5 rounded-full font-bold text-xs text-white bg-slate-900 dark:bg-white dark:text-slate-900 hover:opacity-90 transition-all flex items-center justify-center gap-2 group cursor-pointer"
              >
                <Activity size={14} />
                <span>Voir l&apos;activité en direct</span>
                <ArrowRight
                  size={14}
                  className="group-hover:translate-x-1 transition-transform"
                />
              </button>
            </div>
          </div>
        </motion.aside>
      </div>
    </div>
  );
}
