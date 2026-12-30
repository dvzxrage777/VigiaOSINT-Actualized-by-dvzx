import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendEmailVerification,
  deleteUser,
  reauthenticateWithPopup,
  verifyBeforeUpdateEmail,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

// CRITICAL: pass explicit firestoreDatabaseId from firebase-applet-config.json
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

export const GMAIL_SEND_SCOPES = ['https://www.googleapis.com/auth/gmail.send'];

const gmailSendProvider = new GoogleAuthProvider();
for (const scope of GMAIL_SEND_SCOPES) {
  gmailSendProvider.addScope(scope);
}
gmailSendProvider.setCustomParameters({ prompt: 'consent select_account' });

// Cached strictly in memory (never localStorage or sessionStorage)
let cachedGmailAccessToken: string | null = null;
let gmailAuthInProgress = false;

export function isGmailAuthInProgress(): boolean {
  return gmailAuthInProgress;
}

export function getCachedGmailAccessToken(): string | null {
  return cachedGmailAccessToken;
}

export function clearGmailAccessToken(): void {
  cachedGmailAccessToken = null;
}

/**
 * Requests temporary Gmail send permission without keeping the user logged in.
 * Immediately signs out of Firebase Auth so the app remains locked until the
 * user confirms the exact 6-digit verification code sent by the server.
 */
export async function authorizeGmailSend(loginHint?: string): Promise<string> {
  if (loginHint && loginHint.includes('@')) {
    gmailSendProvider.setCustomParameters({
      prompt: 'consent select_account',
      login_hint: loginHint.trim().toLowerCase(),
    });
  } else {
    gmailSendProvider.setCustomParameters({ prompt: 'consent select_account' });
  }

  gmailAuthInProgress = true;
  try {
    const result = await signInWithPopup(auth, gmailSendProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('GMAIL_TOKEN_MISSING');
    }
    cachedGmailAccessToken = credential.accessToken;
    // Immediately sign out so the user cannot bypass the 6-digit code check
    await firebaseSignOut(auth).catch(() => undefined);
    return cachedGmailAccessToken;
  } finally {
    gmailAuthInProgress = false;
  }
}

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function reauthenticateGoogleUser(user: import('firebase/auth').User): Promise<void> {
  await reauthenticateWithPopup(user, googleProvider);
}

export async function requestGoogleEmailChange(
  user: import('firebase/auth').User,
  newEmail: string,
): Promise<void> {
  await reauthenticateGoogleUser(user);
  await verifyBeforeUpdateEmail(user, newEmail);
}

export async function updateGoogleDisplayName(
  user: import('firebase/auth').User,
  displayName: string,
): Promise<void> {
  const safeName = displayName.trim().slice(0, 80);
  await updateProfile(user, { displayName: safeName });
  if (user.emailVerified) {
    await updateDoc(doc(db, 'users', user.uid), {
      displayName: safeName,
      updatedAt: serverTimestamp(),
    });
  }
}

export async function deleteFirebaseAuthUser(user: import('firebase/auth').User): Promise<void> {
  await deleteUser(user);
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(name: string, email: string, password: string) {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const trimmedName = name.trim().slice(0, 80);
  if (trimmedName) {
    await updateProfile(credential.user, { displayName: trimmedName });
  }
  await sendEmailVerification(credential.user).catch(() => undefined);
  return credential;
}

export async function signOutUser() {
  cachedGmailAccessToken = null;
  return firebaseSignOut(auth);
}

export function formatAuthErrorPt(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Janela de login fechada antes da conclusão.';
    case 'auth/cancelled-popup-request':
      return 'Solicitação de login cancelada.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já possui uma conta cadastrada. Tente entrar.';
    case 'auth/weak-password':
      return 'A senha precisa ter pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Informe um endereço de e-mail válido.';
    case 'auth/operation-not-allowed':
      return 'Login por e-mail/senha ainda não está ativado no console do Firebase. Use "Continuar com Google" ou ative o provedor E-mail/Senha em Authentication → Sign-in method no Firebase Console.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas em sequência. Aguarde alguns instantes e tente novamente.';
    case 'auth/network-request-failed':
      return 'Erro de rede ao autenticar. Verifique sua conexão.';
    default:
      return 'Não foi possível concluir a autenticação. Tente novamente.';
  }
}
