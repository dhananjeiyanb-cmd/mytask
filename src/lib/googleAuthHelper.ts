import {
  signInWithPopup,
  signInWithCredential,
  GoogleAuthProvider,
  onAuthStateChanged
} from 'firebase/auth';
import { auth, googleProvider, upsertUserProfile } from './firebase';
import firebaseConfigData from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/tasks'
];

const GIS_SIGNIN_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
  ...WORKSPACE_SCOPES
];

const CLIENT_ID = firebaseConfigData.oAuthClientId || '';

export interface GoogleUserInfo {
  email: string;
  name?: string;
  photoURL?: string;
  uid?: string;
}

// Strict in-memory access token cache (never stored in localStorage/sessionStorage)
let inMemoryAccessToken: string | null = null;
let inMemoryUser: GoogleUserInfo | null = null;
let isSigningIn = false;

let authListeners: Array<(user: GoogleUserInfo | null, token: string | null) => void> = [];

export const notifyAuthListeners = () => {
  authListeners.forEach((listener) => {
    try {
      listener(inMemoryUser, inMemoryAccessToken);
    } catch (e) {
      console.warn('Error in auth listener:', e);
    }
  });
};

export const subscribeToGoogleAuth = (
  callback: (user: GoogleUserInfo | null, token: string | null) => void
): (() => void) => {
  authListeners.push(callback);
  try {
    callback(inMemoryUser, inMemoryAccessToken);
  } catch (e) {
    console.warn('Error in initial auth callback:', e);
  }
  return () => {
    authListeners = authListeners.filter((l) => l !== callback);
  };
};

/**
 * Preload Google Identity Services script so OAuth popup launches synchronously inside click events.
 */
export const loadGoogleGsiScript = (): Promise<void> => {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && (window as any).google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.getElementById('google-gsi-client');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      setTimeout(resolve, 400);
      return;
    }
    const script = document.createElement('script');
    script.id = 'google-gsi-client';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });
};

/**
 * Obtain a Google OAuth access token via Google Identity Services using the applet's
 * configured oAuthClientId, then exchange it with Firebase Auth via signInWithCredential.
 * This avoids Firebase Auth's /__/auth/handler popup and prevents auth/unauthorized-domain errors.
 */
const signInViaGsiAndFirebaseCredential = async (): Promise<{
  user: GoogleUserInfo;
  accessToken: string;
}> => {
  if (!CLIENT_ID) {
    throw new Error('OAuth client ID not configured.');
  }
  await loadGoogleGsiScript();

  const accessToken = await new Promise<string>((resolve, reject) => {
    if (typeof window === 'undefined' || !(window as any).google?.accounts?.oauth2) {
      reject(new Error('Google Identity Services script is still loading. Please try again.'));
      return;
    }

    try {
      const client = (window as any).google.accounts.oauth2.initTokenClient({
        client_id: CLIENT_ID,
        scope: GIS_SIGNIN_SCOPES.join(' '),
        prompt: 'select_account',
        callback: (tokenResponse: any) => {
          if (tokenResponse?.error) {
            if (
              tokenResponse.error === 'popup_blocked_by_browser' ||
              tokenResponse.error === 'popup_closed_by_user'
            ) {
              reject(
                new Error(
                  'Google Sign-In popup was closed or blocked. Please allow popups and try again.'
                )
              );
              return;
            }
            reject(
              new Error(
                tokenResponse.error_description ||
                  tokenResponse.error ||
                  'Google authorization failed.'
              )
            );
            return;
          }
          if (!tokenResponse?.access_token) {
            reject(new Error('No access token returned by Google.'));
            return;
          }
          resolve(tokenResponse.access_token);
        },
        error_callback: (err: any) => {
          if (err?.type === 'popup_failed_to_open' || err?.type === 'popup_blocked_by_browser') {
            reject(
              new Error(
                'Google Sign-In popup was blocked by your browser. Please allow popups for this site and try again.'
              )
            );
          } else if (err?.type === 'popup_closed') {
            reject(new Error('Sign-in window was closed. Click Sign in with Google to try again.'));
          } else {
            reject(new Error(err?.message || 'Google Sign-In popup could not complete.'));
          }
        }
      });

      client.requestAccessToken();
    } catch (err) {
      reject(err);
    }
  });

  // Exchange the Google OAuth access token for a verified Firebase Auth session
  const credential = GoogleAuthProvider.credential(null, accessToken);
  const fbResult = await signInWithCredential(auth, credential);

  const userInfo: GoogleUserInfo = {
    email: fbResult.user.email || '',
    name: fbResult.user.displayName || fbResult.user.email || 'Google User',
    photoURL: fbResult.user.photoURL || undefined,
    uid: fbResult.user.uid
  };

  setCachedGoogleToken(accessToken, userInfo.email, userInfo);
  await upsertUserProfile(fbResult.user).catch(() => {});

  return { user: userInfo, accessToken };
};

/**
 * Primary Google Sign-In:
 * 1. Uses GIS Token Client (configured with this app's OAuth client ID) + Firebase signInWithCredential
 *    to bypass Firebase auth/unauthorized-domain while obtaining BOTH Firebase Auth and Workspace scopes.
 * 2. Falls back to Firebase Auth signInWithPopup if GIS fails for non-popup reasons.
 */
export const universalGoogleSignIn = async (): Promise<{
  user: GoogleUserInfo;
  accessToken: string;
}> => {
  isSigningIn = true;
  try {
    try {
      return await signInViaGsiAndFirebaseCredential();
    } catch (gsiErr: any) {
      const gsiMsg = String(gsiErr?.message || '');
      // Do not double-open a popup if the user closed it or browser blocked popups
      if (
        gsiMsg.toLowerCase().includes('popup') ||
        gsiMsg.toLowerCase().includes('closed')
      ) {
        throw gsiErr;
      }
      console.warn('GIS credential sign-in fell back to Firebase signInWithPopup:', gsiMsg);
    }

    // Fallback: standard Firebase Auth signInWithPopup
    const fbResult = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(fbResult);
    const accessToken = credential?.accessToken;

    const userInfo: GoogleUserInfo = {
      email: fbResult.user.email || '',
      name: fbResult.user.displayName || fbResult.user.email || 'Google User',
      photoURL: fbResult.user.photoURL || undefined,
      uid: fbResult.user.uid
    };

    if (accessToken) {
      setCachedGoogleToken(accessToken, userInfo.email, userInfo);
    } else {
      inMemoryUser = userInfo;
      notifyAuthListeners();
    }

    await upsertUserProfile(fbResult.user).catch(() => {});

    if (!accessToken) {
      throw new Error(
        'Signed in to Google, but Google Calendar permission was not granted. Please click Sign in with Google again and allow Calendar access.'
      );
    }

    return { user: userInfo, accessToken };
  } catch (fbErr: any) {
    if (fbErr?.code === 'auth/popup-blocked') {
      throw new Error(
        'Google Sign-In popup was blocked by your browser. Please allow popups for this site and try again.'
      );
    }
    if (fbErr?.code === 'auth/popup-closed-by-user') {
      throw new Error('Sign-in window was closed. Please click Sign in with Google to try again.');
    }
    throw fbErr;
  } finally {
    isSigningIn = false;
  }
};

export const getCachedGoogleToken = (): string | null => {
  return inMemoryAccessToken;
};

export const setCachedGoogleToken = (
  token: string | null,
  email?: string,
  fullProfile?: GoogleUserInfo
) => {
  inMemoryAccessToken = token;
  if (token) {
    inMemoryUser = fullProfile || {
      email: email || auth.currentUser?.email || '',
      name: auth.currentUser?.displayName || email || 'Google User',
      photoURL: auth.currentUser?.photoURL || undefined,
      uid: auth.currentUser?.uid
    };
  } else {
    inMemoryUser = null;
  }
  notifyAuthListeners();
};

export const getCurrentGoogleUser = (): GoogleUserInfo | null => {
  if (inMemoryUser) return inMemoryUser;
  const fbUser = auth.currentUser;
  if (fbUser) {
    return {
      email: fbUser.email || '',
      name: fbUser.displayName || fbUser.email || 'Google User',
      photoURL: fbUser.photoURL || undefined,
      uid: fbUser.uid
    };
  }
  return null;
};

export const universalGoogleSignOut = async () => {
  inMemoryAccessToken = null;
  inMemoryUser = null;
  notifyAuthListeners();
  try {
    await auth.signOut();
  } catch (e) {
    console.warn('Sign out warning:', e);
  }
};

// Keep in-memory token synced with Firebase Auth state (clears token on sign-out)
onAuthStateChanged(auth, (user) => {
  if (user) {
    inMemoryUser = {
      email: user.email || '',
      name: user.displayName || user.email || 'Google User',
      photoURL: user.photoURL || undefined,
      uid: user.uid
    };
    notifyAuthListeners();
  } else if (!isSigningIn) {
    inMemoryAccessToken = null;
    inMemoryUser = null;
    notifyAuthListeners();
  }
});
