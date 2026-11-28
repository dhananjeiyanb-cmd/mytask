import React, { useState, useEffect } from 'react';
import { Cloud, CheckCircle2, ShieldCheck, Loader2, AlertCircle, Copy, Check } from 'lucide-react';
import { signInWithGoogle, signInWithGoogleAccessToken } from '../lib/firebase';
import { loadGoogleGsiScript, signInWithGsiTokenClient } from '../lib/googleAuthHelper';
import firebaseConfigData from '../../firebase-applet-config.json';

interface FirebaseAuthGateProps {
  localTaskCount: number;
  localMeetingCount: number;
}

export const FirebaseAuthGate: React.FC<FirebaseAuthGateProps> = ({
  localTaskCount,
  localMeetingCount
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

    // 1. Primary path: Google Identity Services token -> Firebase signInWithCredential
    // Works reliably on AI Studio dev/shared preview URLs without hitting Firebase Auth domain blocks,
    // and also authorizes Google Calendar & Tasks in the same sign-in.
    try {
      const gsiResult = await signInWithGsiTokenClient();
      await signInWithGoogleAccessToken(gsiResult.accessToken);
      return;
    } catch (gsiErr: any) {
      const gsiMsg = String(gsiErr?.message || '');
      // If user explicitly closed or browser blocked the popup, surface that right away
      if (
        gsiMsg.toLowerCase().includes('popup') ||
        gsiMsg.toLowerCase().includes('closed')
      ) {
        setErrorMsg(gsiMsg);
        setIsSigningIn(false);
        return;
      }
      console.warn('GIS credential sign-in fallback to Firebase popup:', gsiMsg);
    }

    // 2. Fallback path: Standard Firebase Auth signInWithPopup
    try {
      await signInWithGoogle();
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Sign-in window was closed. Click below to try again.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMsg('Please allow popups for this site so Google Sign-In can complete.');
      } else if (
        code === 'auth/unauthorized-domain' ||
        String(err?.message || '').includes('auth/unauthorized-domain')
      ) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedDomain(host);
        setErrorMsg(
          'This preview domain is not yet in your Firebase project’s Authorized Domains list.'
        );
      } else {
        setErrorMsg(err?.message || 'Failed to sign in with Google. Please try again.');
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
              Cloud-Synced with Firebase Firestore
            </p>
          </div>
        </div>

        <h2 className="text-xl font-bold text-[#1A1D2B] dark:text-slate-100 mb-2">
          Sign in to save all your data
        </h2>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
          Connect your Google account to automatically save and sync your Tasks, Daily Working logs, Meeting Notes (MoM), custom MoM header templates, and team email directory in your private Firebase database.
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
              saved on this browser. They will automatically upload to Firebase as soon as you sign in.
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
                  Add this domain in Firebase Console → <strong>Authentication → Settings → Authorized domains</strong>:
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
                  Open Firebase Authorized Domains Settings →
                </a>
              </div>
            )}
          </div>
        )}

        <button
          onClick={handleGoogleSignIn}
          disabled={isSigningIn}
          className="w-full py-3 px-4 rounded-2xl bg-[#6C47FF] hover:bg-[#5B35F5] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-3 shadow-lg shadow-[#6C47FF]/25 transition-all cursor-pointer"
        >
          {isSigningIn ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Signing in with Google...
            </>
          ) : (
            <>
              <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0">
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
              </span>
              Continue with Google
            </>
          )}
        </button>

        <div className="mt-6 pt-5 border-t border-[#ECEEF5] dark:border-slate-800 flex items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>Private per-account Firestore storage with real-time cloud backup</span>
        </div>
      </div>
    </div>
  );
};
