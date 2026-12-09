import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { DEMO_FLAG, DEMO_UID, doc, getDoc, isDemoMode, serverTimestamp, setDoc } from '../lib/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  startDemo: () => void;
  isDemo: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isDemo = isDemoMode();

  useEffect(() => {
    if (isDemo) {
      setUser({ uid: DEMO_UID, displayName: '体験版ユーザー', email: null } as User);
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const userPath = `users/${nextUser.uid}`;
        try {
          const userRef = doc(db, 'users', nextUser.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            const displayName = (nextUser.displayName || '教員').trim().slice(0, 120) || '教員';
            await setDoc(userRef, {
              uid: nextUser.uid,
              displayName,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (err) {
          console.error('Failed to sync user profile:', err);
          if (err instanceof Error && err.message.includes('permission')) {
            try {
              handleFirestoreError(err, OperationType.WRITE, userPath);
            } catch {
              setAuthError('ユーザープロフィールの初期化に失敗しました。');
            }
          }
        }
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [isDemo]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('ログインがキャンセルされました。');
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'このドメインはFirebase Authenticationの承認済みドメインに追加されていません。Firebaseコンソールでドメインを追加してください。'
        );
      } else {
        setAuthError('Googleログインに失敗しました。設定を確認して再度お試しください。');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const startDemo = useCallback(() => {
    localStorage.setItem(DEMO_FLAG, '1');
    window.location.reload();
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    if (isDemoMode()) {
      localStorage.removeItem(DEMO_FLAG);
      window.location.reload();
      return;
    }
    await signOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isSigningIn,
        authError,
        signInWithGoogle,
        signOutUser,
        startDemo,
        isDemo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
