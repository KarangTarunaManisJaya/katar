import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  signOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = !getApps().length ? initializeApp(firebaseConfig as any) : getApp();
export const auth = getAuth(app);

export async function logoutGoogle(): Promise<void> {
  await signOut(auth);
}

export function getCurrentGoogleAuthUser(): FirebaseUser | null {
  return auth.currentUser;
}

export function onGoogleAuthChange(callback: (user: FirebaseUser | null) => void): () => void {
  return onAuthStateChanged(auth, callback);
}
