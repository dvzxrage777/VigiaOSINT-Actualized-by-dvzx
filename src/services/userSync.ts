import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  writeBatch,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { SearchHistoryItem, ThemeId, WatchlistItem } from '../types';

function toSafeDocId(prefix: string, raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
  // Short deterministic hash suffix to avoid collisions
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(16);
  return `${prefix}_${cleaned || 'item'}_${suffix}`.slice(0, 128);
}

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function ensureUserProfile(
  user: User,
  currentTheme: ThemeId,
): Promise<ThemeId> {
  if (!user.email || !user.emailVerified) return currentTheme;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const safeName = (user.displayName || user.email.split('@')[0] || 'Analista').slice(0, 80);
      const updates: Record<string, unknown> = {};
      if (data.displayName !== safeName) updates.displayName = safeName;
      if (data.email !== user.email.slice(0, 254)) updates.email = user.email.slice(0, 254);
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = serverTimestamp();
        await updateDoc(ref, updates);
      }
      const savedTheme = data.themePreference;
      if (
        savedTheme === 'oathnet' ||
        savedTheme === 'obsidian' ||
        savedTheme === 'cobalt' ||
        savedTheme === 'light'
      ) {
        return savedTheme;
      }
      return currentTheme;
    }

    const displayName = (user.displayName || user.email.split('@')[0] || 'Analista').slice(0, 80);
    await setDoc(ref, {
      ownerId: user.uid,
      displayName,
      email: user.email.slice(0, 254),
      themePreference: currentTheme,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return currentTheme;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncGoogleProfileEmail(user: User): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const path = `users/${user.uid}`;
  try {
    await user.getIdToken(true);
    await updateDoc(doc(db, 'users', user.uid), {
      email: user.email.slice(0, 254),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserProfileData(user: User): Promise<void> {
  try {
    for (const subcollection of ['watchlist', 'history'] as const) {
      const snapshot = await getDocs(
        query(
          collection(db, 'users', user.uid, subcollection),
          where('ownerId', '==', user.uid),
        ),
      );
      for (let start = 0; start < snapshot.docs.length; start += 400) {
        const batch = writeBatch(db);
        for (const item of snapshot.docs.slice(start, start + 400)) batch.delete(item.ref);
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'users', user.uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}`);
  }
}

export async function updateUserTheme(user: User, theme: ThemeId): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  try {
    await updateDoc(doc(db, 'users', user.uid), {
      themePreference: theme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserWatchlist(uid: string): Promise<WatchlistItem[]> {
  const path = `users/${uid}/watchlist`;
  try {
    const q = query(
      collection(db, 'users', uid, 'watchlist'),
      where('ownerId', '==', uid),
      orderBy('addedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        type: data.type as WatchlistItem['type'],
        value: String(data.value || ''),
        addedAt: tsToIso(data.addedAt),
        lastCheckedAt: tsToIso(data.updatedAt),
        lastSummary: data.lastSummary ? String(data.lastSummary) : undefined,
        lastStatus: data.lastStatus as WatchlistItem['lastStatus'],
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertUserWatchlistItem(
  user: User,
  type: WatchlistItem['type'],
  value: string,
  summary?: string,
  status?: WatchlistItem['lastStatus'],
): Promise<WatchlistItem> {
  const trimmedValue = value.trim().slice(0, 254);
  const itemId = toSafeDocId(type, trimmedValue);
  const path = `users/${user.uid}/watchlist/${itemId}`;
  const ref = doc(db, 'users', user.uid, 'watchlist', itemId);

  if (!user.emailVerified) {
    return {
      id: itemId,
      type,
      value: trimmedValue,
      addedAt: new Date().toISOString(),
      lastSummary: summary,
      lastStatus: status,
    };
  }

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const payload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (summary !== undefined) payload.lastSummary = summary.slice(0, 200);
      if (status !== undefined) payload.lastStatus = status;
      await updateDoc(ref, payload);
      return {
        id: itemId,
        type,
        value: trimmedValue,
        addedAt: tsToIso(existing.data().addedAt),
        lastCheckedAt: new Date().toISOString(),
        lastSummary: summary?.slice(0, 200),
        lastStatus: status,
      };
    }

    const createPayload: Record<string, unknown> = {
      ownerId: user.uid,
      type,
      value: trimmedValue,
      addedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (summary) createPayload.lastSummary = summary.slice(0, 200);
    if (status) createPayload.lastStatus = status;
    await setDoc(ref, createPayload);

    const now = new Date().toISOString();
    return {
      id: itemId,
      type,
      value: trimmedValue,
      addedAt: now,
      lastCheckedAt: now,
      lastSummary: summary?.slice(0, 200),
      lastStatus: status,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeUserWatchlistItem(user: User, itemId: string): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}/watchlist/${itemId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'watchlist', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserHistory(uid: string): Promise<SearchHistoryItem[]> {
  const path = `users/${uid}/history`;
  try {
    const q = query(
      collection(db, 'users', uid, 'history'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        type: data.type as SearchHistoryItem['type'],
        value: String(data.value || ''),
        summary: String(data.summary || ''),
        status: data.status as SearchHistoryItem['status'],
        timestamp: tsToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addUserHistoryEntry(
  user: User,
  entry: Omit<SearchHistoryItem, 'id' | 'timestamp'>,
): Promise<SearchHistoryItem> {
  const entryId = toSafeDocId(`h_${entry.type}`, `${entry.value}_${Date.now()}`);
  const path = `users/${user.uid}/history/${entryId}`;
  const trimmedValue = entry.value.trim().slice(0, 254);
  const trimmedSummary = (entry.summary || 'Consulta realizada').slice(0, 240);

  const localResult: SearchHistoryItem = {
    id: entryId,
    type: entry.type,
    value: trimmedValue,
    summary: trimmedSummary,
    status: entry.status,
    timestamp: new Date().toISOString(),
  };

  if (!user.emailVerified) return localResult;

  try {
    await setDoc(doc(db, 'users', user.uid, 'history', entryId), {
      ownerId: user.uid,
      type: entry.type,
      value: trimmedValue,
      summary: trimmedSummary,
      status: entry.status,
      createdAt: serverTimestamp(),
    });
    return localResult;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
