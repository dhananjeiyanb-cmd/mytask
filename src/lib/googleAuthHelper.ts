import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged } from 'firebase/auth';
import { auth, googleProvider, upsertUserProfile } from './firebase';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/tasks'
];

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

// Kept as a no-op helper for backward compatibility with callers
export const loadGoogleGsiScript = (): Promise<void> => Promise.resolve();

/**
 * Primary Google Sign-In using Firebase Authentication with Google Workspace scopes
 * (Google Calendar + Google Tasks) in one single popup.
 */
export const universalGoogleSignIn = async (): Promise<{
  user: GoogleUserInfo;
  accessToken: string;
}> => {
  isSigningIn = true;
  try {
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
