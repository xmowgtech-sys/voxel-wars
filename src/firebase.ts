import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connection to Firestore on boot
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function sanitizeUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 18);
  return cleaned.length >= 2 ? cleaned : 'Player1';
}

export function sanitizeStatInt(val: number, maxVal = 1000000): number {
  const n = Math.round(Number(val) || 0);
  return Math.max(0, Math.min(maxVal, n));
}

export interface CloudProfilePayload {
  username: string;
  email: string;
  elo: number;
  bedsBroken: number;
  finalKills: number;
  wins: number;
  losses: number;
  winStreak: number;
}

export async function signInWithGoogleAccount(): Promise<User | null> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutFirebaseAccount(): Promise<void> {
  await signOut(auth);
}

export function subscribeFirebaseAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function loadCloudUserProfile(
  uid: string,
): Promise<CloudProfilePayload | null> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return null;
  const userPath = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      username: sanitizeUsername(String(data.username || 'Player1')),
      email: auth.currentUser.email || '',
      elo: sanitizeStatInt(Number(data.elo) || 1200, 50000),
      bedsBroken: sanitizeStatInt(Number(data.bedsBroken) || 0),
      finalKills: sanitizeStatInt(Number(data.finalKills) || 0),
      wins: sanitizeStatInt(Number(data.wins) || 0),
      losses: sanitizeStatInt(Number(data.losses) || 0),
      winStreak: sanitizeStatInt(Number(data.winStreak) || 0),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

export async function saveCloudUserProfile(
  payload: CloudProfilePayload,
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !user.email) return;
  const uid = user.uid;
  const userRef = doc(db, 'users', uid);
  const privRef = doc(db, 'users', uid, 'private', 'info');

  const safeUsername = sanitizeUsername(payload.username);
  const safeElo = sanitizeStatInt(payload.elo, 50000);
  const safeBeds = sanitizeStatInt(payload.bedsBroken);
  const safeFinals = sanitizeStatInt(payload.finalKills);
  const safeWins = sanitizeStatInt(payload.wins);
  const safeLosses = sanitizeStatInt(payload.losses);
  const safeStreak = sanitizeStatInt(payload.winStreak);
  const safeEmail = user.email.slice(0, 120);

  try {
    const existingSnap = await getDoc(userRef);
    const batch = writeBatch(db);

    if (!existingSnap.exists()) {
      batch.set(userRef, {
        uid,
        username: safeUsername,
        elo: safeElo,
        bedsBroken: safeBeds,
        finalKills: safeFinals,
        wins: safeWins,
        losses: safeLosses,
        winStreak: safeStreak,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(privRef, {
        uid,
        email: safeEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        username: safeUsername,
        elo: safeElo,
        bedsBroken: safeBeds,
        finalKills: safeFinals,
        wins: safeWins,
        losses: safeLosses,
        winStreak: safeStreak,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}
