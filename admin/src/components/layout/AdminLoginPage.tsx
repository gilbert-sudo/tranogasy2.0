import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Loader2, Lock, ShieldCheck } from 'lucide-react';

interface AdminLoginPageProps {
  identifier: string;
  password: string;
  busy: boolean;
  error: string | null;
  onChangeIdentifier: (v: string) => void;
  onChangePassword: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export default function AdminLoginPage({
  identifier,
  password,
  busy,
  error,
  onChangeIdentifier,
  onChangePassword,
  onSubmit,
}: AdminLoginPageProps) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* Ambient Brand Glow */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-brand-green/15 blur-3xl" />
        <div className="absolute -bottom-32 -left-24 w-96 h-96 rounded-full bg-emerald-400/10 blur-3xl" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="relative z-10 w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl rounded-[2rem] p-8 sm:p-10 border border-slate-200/80 dark:border-slate-800 shadow-2xl shadow-slate-200/60 dark:shadow-black/40"
      >
        <div className="text-center space-y-3 mb-7">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#5d9612] via-[#7cbd1e] to-[#8fd12b] text-white flex items-center justify-center shadow-xl shadow-brand-green/30">
            <ShieldCheck size={28} strokeWidth={2.4} />
          </div>
          <div>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-brand-green text-white mb-2">
              Espace Équipe
            </span>
            <h1 className="text-2xl font-display font-black text-slate-900 dark:text-white tracking-tight">
              TranoGasy Admin
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Connectez-vous pour gérer les annonces et suivre les statistiques en temps réel.
            </p>
          </div>
        </div>

        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-5 p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-semibold text-rose-700 dark:text-rose-300"
          >
            {error}
          </motion.div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 ml-1">
              Téléphone ou Email
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => onChangeIdentifier(e.target.value)}
              placeholder="0340000001 ou admin@tranogasy.mg"
              className="w-full px-4 py-3 rounded-2xl border-2 border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-brand-green/60 focus:ring-4 focus:ring-brand-green/10 transition-all"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 ml-1">
              Mot de passe
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => onChangePassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full px-4 py-3 rounded-2xl border-2 border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950 text-sm font-medium text-slate-900 dark:text-white focus:outline-none focus:border-brand-green/60 focus:ring-4 focus:ring-brand-green/10 transition-all"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full mt-2 py-3.5 px-6 rounded-full font-bold text-sm text-white bg-gradient-to-r from-[#5d9612] via-[#7cbd1e] to-[#68a614] hover:from-[#4c7d0e] hover:to-[#5d9612] shadow-xl shadow-brand-green/25 hover:shadow-brand-green/40 transition-all duration-300 flex items-center justify-center gap-2 group active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {busy ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Lock size={16} />
            )}
            <span>Se connecter</span>
            {!busy && (
              <ArrowRight
                size={15}
                className="group-hover:translate-x-1 transition-transform"
              />
            )}
          </button>
        </form>
      </motion.div>
    </div>
  );
}
