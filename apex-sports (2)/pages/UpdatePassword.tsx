import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle,
  Loader2,
} from 'lucide-react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

const UpdatePassword: React.FC = () => {
  const navigate = useNavigate();

  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const linkError =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');

    if (linkError) {
      setError(decodeURIComponent(linkError.replace(/\+/g, ' ')));
    }

    if (!isSupabaseConfigured) {
      setCheckingSession(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (!mounted) return;
        if (session) {
          setHasRecoverySession(true);
        }
        setCheckingSession(false);
      })
      .catch(() => {
        if (mounted) setCheckingSession(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
        setHasRecoverySession(true);
        setCheckingSession(false);
        setError(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter them.');
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;
      setSuccess(true);
      setTimeout(() => {
        navigate('/portal', { replace: true });
      }, 1500);
    } catch (err: any) {
      console.error('Update password error:', err);
      setError(
        err?.message ||
          'Unable to update password. Your reset link may have expired — request a new one from Athlete Sign In.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      {/* Minimal Monochrome Header */}
      <header className="border-b border-neutral-800 bg-black/95 backdrop-blur-md">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
          <Link
            to="/portal"
            className="inline-flex items-center gap-2 text-neutral-400 hover:text-white transition-colors text-xs font-mono uppercase tracking-widest"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sign In</span>
          </Link>
          <span className="text-xs font-mono uppercase tracking-[0.22em] text-neutral-500">
            Apex Sports
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 mb-5">
              <img
                src="/images/logo.png"
                alt="Apex Sports Logo"
                className="w-12 h-12 object-contain"
              />
            </div>
            <p className="text-[11px] font-mono uppercase tracking-[0.28em] text-neutral-400 mb-2">
              Account Security
            </p>
            <h1 className="text-3xl font-black tracking-tight text-white">
              Set New Password
            </h1>
            <p className="text-sm text-neutral-400 mt-2">
              Choose a new password for your Apex Sports athlete account.
            </p>
          </div>

          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
            {checkingSession ? (
              <div className="py-10 flex flex-col items-center gap-3 text-center">
                <Loader2 className="w-6 h-6 animate-spin text-white" />
                <p className="text-xs font-mono uppercase tracking-widest text-neutral-400">
                  Verifying Reset Link...
                </p>
              </div>
            ) : success ? (
              <div className="py-4 space-y-4 text-center">
                <CheckCircle className="w-10 h-10 text-white mx-auto" />
                <div>
                  <h2 className="text-lg font-bold text-white">Password Updated</h2>
                  <p className="text-sm text-neutral-400 mt-1">
                    Your password has been updated. Redirecting you to the Athlete Portal...
                  </p>
                </div>
                <Link
                  to="/portal"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-neutral-200 transition-colors"
                >
                  <span>Continue to Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            ) : !hasRecoverySession ? (
              <div className="space-y-4 text-center">
                {error && (
                  <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-800/70 flex items-start gap-3 text-left">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-100 leading-relaxed">{error}</p>
                  </div>
                )}
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Your password reset link is missing or has expired. Request a fresh link from the Athlete Sign In page.
                </p>
                <Link
                  to="/portal"
                  className="w-full py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm uppercase tracking-wider inline-flex items-center justify-center gap-2 hover:bg-neutral-200 transition-colors"
                >
                  <span>Return to Athlete Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-800/70 flex items-start gap-3">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <p className="text-xs text-red-100 leading-relaxed">{error}</p>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                    <Lock className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                    <input
                      id="new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min. 6 characters"
                      className="w-full bg-transparent px-3 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="pr-3.5 text-neutral-500 hover:text-white transition-colors"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirm-new-password"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                    <Lock className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                    <input
                      id="confirm-new-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="w-full bg-transparent px-3 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-neutral-200 transition-all disabled:opacity-50"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <>
                      <span>Update Password</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default UpdatePassword;
