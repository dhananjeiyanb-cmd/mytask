import React, { useState, useEffect } from 'react';
import {
  Cloud,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  AlertCircle,
  Copy,
  Check,
  ArrowRight
} from 'lucide-react';
import { loadGoogleGsiScript, universalGoogleSignIn } from '../lib/googleAuthHelper';
import firebaseConfigData from '../../firebase-applet-config.json';

interface FirebaseAuthGateProps {
  localTaskCount: number;
  localMeetingCount: number;
  onContinueLocal: () => void;
}

export const FirebaseAuthGate: React.FC<FirebaseAuthGateProps> = ({
  localTaskCount,
  localMeetingCount,
  onContinueLocal
}) => {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  // Preload Google Identity Services so the OAuth popup opens immediately inside the click gesture
  useEffect(() => {
    void loadGoogleGsiScript();
  }, []);

  const handleCopyDomain = async () => {
    if (!unauthorizedDomain) return;
    try {
      await navigator.clipboard.writeText(unauthorizedDomain);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {}
  };

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMsg(null);
    setUnauthorizedDomain(null);
    try {
      await universalGoogleSignIn();
    } catch (err: any) {
      const msg = String(err?.message || 'Failed to sign in with Google. Please try again.');
      if (
        err?.code === 'auth/unauthorized-domain' ||
        msg.includes('auth/unauthorized-domain') ||
        msg.includes('origin_mismatch')
      ) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomain(host);
        setErrorMsg(
          'This preview domain needs to be authorized in your Firebase / Google Cloud project settings.'
        );
      } else {
        setErrorMsg(msg);
      }
      setIsSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F7F8FC] dark:bg-[#0B0F1A] flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-[#ECEEF5] dark:border-slate-800 rounded-3xl p-8 shadow-xl shadow-indigo-500/5">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-[#6C47FF] flex items-center justify-center text-white shadow-md shadow-[#6C47FF]/30">
            <Cloud className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#1A1D2B] dark:text-slate-100 leading-tight">
              Executive Task Portal
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Firebase Cloud Sync &amp; Google Calendar
            </p>
          </div>
        </div>

        <h2 className="text-xl font-bold text-[#1A1D2B] dark:text-slate-100 mb-2">
          Sign in with Gmail
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
          Sign in once with your Google account to save all Tasks, Daily Working logs, Meeting Notes (MoM), templates, and team emails in Firebase—and automatically connect Google Calendar &amp; Google Tasks.
        </p>

        {(localTaskCount > 0 || localMeetingCount > 0) && (
          <div className="mb-5 p-3.5 rounded-2xl bg-[#EEEBFF]/70 dark:bg-indigo-950/40 border border-[#6C47FF]/20 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#6C47FF] dark:text-indigo-400 shrink-0 mt-0.5" />
            <p className="text-xs text-[#1A1D2B] dark:text-slate-200 leading-relaxed">
              We found{' '}
              <span className="font-bold">
                {localTaskCount} task{localTaskCount === 1 ? '' : 's'}
                {localMeetingCount > 0
                  ? ` and ${localMeetingCount} meeting note${localMeetingCount === 1 ? '' : 's'}`
                  : ''}
              </span>{' '}
              saved on this browser. They will automatically upload to Firebase after sign-in.
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="mb-5 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/50 space-y-2 text-rose-700 dark:text-rose-300 text-xs">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            {unauthorizedDomain && (
              <div className="pt-1 space-y-2 text-[11px] text-slate-700 dark:text-slate-300">
                <p>
                  To enable Google Sign-In on <strong>{unauthorizedDomain}</strong> (Vercel / custom domain), copy this domain and add it in Firebase Console → <strong>Authentication → Settings → Authorized domains → Add domain</strong>:
                </p>
                <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-rose-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5">
                  <code className="flex-1 truncate font-mono text-[11px]">{unauthorizedDomain}</code>
                  <button
                    type="button"
                    onClick={handleCopyDomain}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold cursor-pointer shrink-0"
                  >
                    {copiedDomain ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <a
                  href={`https://console.firebase.google.com/project/${firebaseConfigData.projectId}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-semibold text-[#6C47FF] dark:text-indigo-400 underline"
                >
                  Open Firebase Authorized Domains ({firebaseConfigData.projectId}) →
                </a>
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={isSigningIn}
          className="w-full py-3 px-4 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 text-[#1F1F1F] dark:text-white border border-[#747775]/40 dark:border-slate-600 font-semibold text-sm flex items-center justify-center gap-3 shadow-xs transition-all cursor-pointer"
        >
          {isSigningIn ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#6C47FF]" />
              <span>Signing in with Google...</span>
            </>
          ) : (
            <>
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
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
          className="w-full mt-3 py-2.5 px-4 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <span>Continue to Workspace (Sync Firebase Later)</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>

        <div className="mt-5 pt-5 border-t border-[#ECEEF5] dark:border-slate-800 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>One-click Gmail login for Firebase sync &amp; Google Calendar</span>
        </div>
      </div>
    </div>
  );
};
