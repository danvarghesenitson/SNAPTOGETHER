import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Cloud, LogOut, Mail, ShieldCheck, X } from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

export const AuthModal: React.FC = () => {
  const { authModalOpen, setAuthModalOpen, user, signOut, notify } = useStudio();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setLoading(true);
    setError(null);
    setMessage(null);
    try {
      if (mode === 'signup') {
        const { error: err } = await supabase.auth.signUp({ email, password });
        if (err) throw err;
        setMessage('Account created! Check your email to confirm your studio account.');
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
        notify('Welcome back to SnapTogether!', 'success');
        setAuthModalOpen(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {authModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-900/45 p-4 backdrop-blur-sm"
          onClick={() => setAuthModalOpen(false)}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-3xl bg-cream-50 p-7 shadow-strip ring-1 ring-charcoal-900/5"
          >
            <button
              onClick={() => setAuthModalOpen(false)}
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-cream-200 text-charcoal-600 transition hover:bg-cream-300"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-lavender-200 text-studio-purple">
                <Cloud className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-2xl font-semibold text-charcoal-900">
                  Studio Cloud
                </h3>
                <p className="text-xs text-charcoal-500">
                  Sync creations & favourite filters across devices
                </p>
              </div>
            </div>

            {!isSupabaseConfigured ? (
              <div className="mt-6 rounded-2xl bg-peach-100 p-4 text-sm text-charcoal-700 ring-1 ring-peach-300/60">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-peach-400" />
                  <div>
                    <p className="font-bold text-charcoal-900">Running in Local Studio Mode</p>
                    <p className="mt-1 text-xs leading-relaxed text-charcoal-600">
                      Your creations and favourite filters are already saved safely in your browser
                      with IndexedDB. To enable cloud sign-in and global remote rooms, add{' '}
                      <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px]">
                        VITE_SUPABASE_URL
                      </code>{' '}
                      and{' '}
                      <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px]">
                        VITE_SUPABASE_ANON_KEY
                      </code>{' '}
                      to your environment and run{' '}
                      <code className="rounded bg-white/80 px-1 py-0.5 font-mono text-[11px]">
                        supabase/schema.sql
                      </code>
                      .
                    </p>
                  </div>
                </div>
              </div>
            ) : user ? (
              <div className="mt-6 space-y-4">
                <div className="flex items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-charcoal-900/5">
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-charcoal-400">
                      Signed in as
                    </p>
                    <p className="truncate text-sm font-bold text-charcoal-900">{user.email}</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    signOut();
                    setAuthModalOpen(false);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-charcoal-900 py-3 text-sm font-bold text-cream-50 transition hover:bg-studio-rose"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                <div className="grid grid-cols-2 rounded-2xl bg-cream-200 p-1">
                  <button
                    type="button"
                    onClick={() => setMode('signin')}
                    className={`rounded-xl py-2 text-xs font-bold transition ${
                      mode === 'signin'
                        ? 'bg-white text-charcoal-900 shadow-sm'
                        : 'text-charcoal-500'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('signup')}
                    className={`rounded-xl py-2 text-xs font-bold transition ${
                      mode === 'signup'
                        ? 'bg-white text-charcoal-900 shadow-sm'
                        : 'text-charcoal-500'
                    }`}
                  >
                    Create Account
                  </button>
                </div>

                <div>
                  <label className="text-xs font-semibold text-charcoal-600">Email</label>
                  <div className="relative mt-1">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@studio.com"
                      className="w-full rounded-2xl border border-charcoal-900/10 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-studio-purple"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-charcoal-600">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1 w-full rounded-2xl border border-charcoal-900/10 bg-white px-4 py-3 text-sm outline-none focus:border-studio-purple"
                  />
                </div>

                {error && <p className="rounded-xl bg-blush-100 p-3 text-xs font-medium text-studio-rose">{error}</p>}
                {message && <p className="rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-700">{message}</p>}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-2xl bg-charcoal-900 py-3.5 text-sm font-bold text-cream-50 shadow-sm transition hover:bg-studio-purple disabled:opacity-60"
                >
                  {loading
                    ? 'Connecting...'
                    : mode === 'signin'
                    ? 'Sign In to Cloud'
                    : 'Create Studio Account'}
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
