import React, { useState, useEffect } from 'react';
import {
  Cloud,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Mail,
  Lock,
  User as UserIcon,
  ArrowRight,
  Eye,
  EyeOff
} from 'lucide-react';
import {
  registerWithEmailPassword,
  loginWithEmailPassword,
  resetPasswordByEmail
} from '../lib/firebase';
import { loadGoogleGsiScript, universalGoogleSignIn } from '../lib/googleAuthHelper';
import firebaseConfigData from '../../firebase-applet-config.json';

interface FirebaseAuthGateProps {
  localTaskCount: number;
  localMeetingCount: number;
  onContinueLocal: () => void;
}

type AuthTab = 'LOGIN' | 'REGISTER';

export const FirebaseAuthGate: React.FC<FirebaseAuthGateProps> = ({
  localTaskCount,
  localMeetingCount,
  onContinueLocal
}) => {
  const [activeTab, setActiveTab] = useState<AuthTab>('REGISTER');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [needsEmailProviderSetup, setNeedsEmailProviderSetup] = useState(false);

  useEffect(() => {
    void loadGoogleGsiScript();
  }, []);

  const mapAuthError = (err: any): string => {
    const code = err?.code || '';
    if (code === 'auth/operation-not-allowed') {
      setNeedsEmailProviderSetup(true);
      return 'Email/Password sign-in is not turned on yet in your Firebase Console.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign In instead.';
    }
    if (code === 'auth/invalid-email') {
      return 'Please enter a valid email address.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters long.';
    }
    if (
      code === 'auth/user-not-found' ||
      code === 'auth/wrong-password' ||
      code === 'auth/invalid-credential'
    ) {
      return 'Incorrect email or password. Please check and try again.';
    }
    if (code === 'auth/too-many-requests') {
      return 'Too many attempts. Please wait a minute and try again.';
    }
    return err?.message || 'Authentication failed. Please try again.';
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsEmailProviderSetup(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (activeTab === 'REGISTER' && password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (activeTab === 'REGISTER') {
        await registerWithEmailPassword(fullName, trimmedEmail, password);
      } else {
        await loginWithEmailPassword(trimmedEmail, password);
      }
    } catch (err: any) {
      setErrorMsg(mapAuthError(err));
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg('Enter your registered email address first, then click Forgot Password.');
      return;
    }
    try {
      await resetPasswordByEmail(trimmedEmail);
      setInfoMsg(`Password reset email sent to ${trimmedEmail}. Check your inbox.`);
    } catch (err: any) {
      setErrorMsg(mapAuthError(err));
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);
    setNeedsEmailProviderSetup(false);
    try {
      await universalGoogleSignIn();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Google Sign-In failed. You can register with Email & Password above.');
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F7F8FC] dark:bg-[#0B0F1A] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl shadow-indigo-500/5">
        {/* Brand Header */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-2xl bg-[#6C47FF] flex items-center justify-center text-white shadow-md shadow-[#6C47FF]/30">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1A1D2B] dark:text-slate-100 leading-tight">
              Executive Task Portal
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Private Firebase Cloud Sync
            </p>
          </div>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F7F8FC] dark:bg-slate-800/80 border border-[#ECEEF5] dark:border-slate-700/70 mb-5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('REGISTER');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'REGISTER'
                ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-300 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('LOGIN');
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'LOGIN'
                ? 'bg-white dark:bg-slate-900 text-[#6C47FF] dark:text-indigo-300 shadow-xs'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
            }`}
          >
            Sign In
          </button>
        </div>

        {(localTaskCount > 0 || localMeetingCount > 0) && (
          <div className="mb-4 p-3 rounded-2xl bg-[#EEEBFF]/70 dark:bg-indigo-950/40 border border-[#6C47FF]/20 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#6C47FF] dark:text-indigo-400 shrink-0 mt-0.5" />
            <p className="text-[11.5px] text-[#1A1D2B] dark:text-slate-200 leading-relaxed">
              Your{' '}
              <span className="font-bold">
                {localTaskCount} task{localTaskCount === 1 ? '' : 's'}
                {localMeetingCount > 0
                  ? ` and ${localMeetingCount} meeting note${localMeetingCount === 1 ? '' : 's'}`
                  : ''}
              </span>{' '}
              will automatically upload to Firebase after sign-in.
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 space-y-2 text-rose-700 dark:text-rose-300 text-xs">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {needsEmailProviderSetup && (
              <div className="pt-1 text-[11px] text-slate-700 dark:text-slate-300 space-y-1">
                <p>
                  Enable <strong>Email/Password</strong> in Firebase Console → Authentication → Sign-in method:
                </p>
                <a
                  href={`https://console.firebase.google.com/project/${firebaseConfigData.projectId}/authentication/providers`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-semibold text-[#6C47FF] dark:text-indigo-400 underline"
                >
                  Open Firebase Sign-in Providers ({firebaseConfigData.projectId}) →
                </a>
              </div>
            )}
          </div>
        )}

        {infoMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 flex items-start gap-2 text-emerald-700 dark:text-emerald-300 text-xs">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        {/* Email & Password Form (Works on Vercel, AI Studio & all domains without OAuth domain issues) */}
        <form onSubmit={handleEmailAuthSubmit} className="space-y-3">
          {activeTab === 'REGISTER' && (
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                Full Name
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl text-[#1A1D2B] dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
              Email Address *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                autoComplete="email"
                className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl text-[#1A1D2B] dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Password *
              </label>
              {activeTab === 'LOGIN' && (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-[11px] font-semibold text-[#6C47FF] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                autoComplete={activeTab === 'REGISTER' ? 'new-password' : 'current-password'}
                className="w-full pl-10 pr-10 py-2.5 text-xs sm:text-sm bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl text-[#1A1D2B] dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {activeTab === 'REGISTER' && (
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block">
                Confirm Password *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="w-full pl-10 pr-3.5 py-2.5 text-xs sm:text-sm bg-[#F7F8FC] dark:bg-slate-800 border border-[#ECEEF5] dark:border-slate-700 rounded-xl text-[#1A1D2B] dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-[#6C47FF]"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || isGoogleLoading}
            className="w-full py-2.5 px-4 rounded-xl bg-[#6C47FF] hover:bg-[#5B35F5] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md shadow-[#6C47FF]/25 transition-all cursor-pointer mt-1"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{activeTab === 'REGISTER' ? 'Creating Account...' : 'Signing In...'}</span>
              </>
            ) : (
              <span>{activeTab === 'REGISTER' ? 'Register & Save to Firebase' : 'Sign In to Firebase'}</span>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="relative my-4 flex items-center justify-center">
          <div className="border-t border-[#ECEEF5] dark:border-slate-800 w-full" />
          <span className="bg-white dark:bg-slate-900 px-3 text-[11px] font-medium text-slate-400 shrink-0">
            or
          </span>
          <div className="border-t border-[#ECEEF5] dark:border-slate-800 w-full" />
        </div>

        {/* Optional Google Sign-In */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isSubmitting || isGoogleLoading}
          className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-[#1F1F1F] dark:text-white border border-[#747775]/40 dark:border-slate-600 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2.5 shadow-xs transition-all cursor-pointer"
        >
          {isGoogleLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#6C47FF]" />
              <span>Connecting Google...</span>
            </>
          ) : (
            <>
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                />
                <path
                  fill="#4285F4"
                  d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                />
                <path
                  fill="#FBBC05"
                  d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                />
                <path
                  fill="#34A853"
                  d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                />
              </svg>
              <span>Sign in with Google</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onContinueLocal}
          className="w-full mt-2.5 py-2 px-4 rounded-xl text-xs font-semibold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <span>Continue in Local Mode (Sync Later)</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <div className="mt-4 pt-4 border-t border-[#ECEEF5] dark:border-slate-800 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>Works on Vercel &amp; any browser — zero domain restrictions</span>
        </div>
      </div>
    </div>
  );
};
