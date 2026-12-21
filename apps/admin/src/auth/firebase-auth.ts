import { type AuthProvider, type AuthUser, type RuntimeConfig, SignInError } from '@platform/api-client';
import { initializeApp } from 'firebase/app';
import {
  type Auth,
  browserLocalPersistence,
  confirmPasswordReset,
  connectAuthEmulator,
  getAuth,
  onIdTokenChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  verifyPasswordResetCode,
} from 'firebase/auth';

/** Admin app sign-in: email + password (TOTP MFA arrives in slice S12). The only admin file that imports Firebase. */
export interface PasswordAuthProvider extends AuthProvider {
  signInWithPassword(email: string, password: string): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
  /** The email a password-setup code belongs to; throws a SignInError when the code is used or expired (PLAN D113). */
  checkPasswordSetupCode(code: string): Promise<string>;
  /** Sets the password with that code. */
  setPassword(code: string, password: string): Promise<void>;
}

const MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'El correo o la contraseña no son correctos.',
  // Without email-enumeration protection (the emulator, older projects) Firebase names the two cases apart; say the same.
  'auth/wrong-password': 'El correo o la contraseña no son correctos.',
  'auth/user-not-found': 'El correo o la contraseña no son correctos.',
  'auth/invalid-email': 'Introduce un correo válido.',
  'auth/user-disabled': 'Tu cuenta está desactivada. Contacta al administrador.',
  'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.',
  'auth/network-request-failed': 'Sin conexión. Revisa tu internet e inténtalo de nuevo.',
  'auth/expired-action-code': 'El enlace venció. Pide a quien te invitó que te reenvíe la invitación.',
  'auth/invalid-action-code': 'Este enlace ya se usó o no es válido. Pide a quien te invitó que te reenvíe la invitación.',
  'auth/weak-password': 'La contraseña debe tener al menos 8 caracteres.',
};

const toSignInError = (e: unknown) =>
  new SignInError(MESSAGES[(e as { code?: string }).code ?? ''] ?? 'No se pudo iniciar sesión. Inténtalo de nuevo.');

export function createFirebaseAuth(config: RuntimeConfig): PasswordAuthProvider {
  const app = initializeApp({
    apiKey: config.auth.apiKey,
    authDomain: config.auth.authDomain,
    projectId: config.auth.projectId,
  });
  const auth: Auth = getAuth(app);
  auth.languageCode = 'es';
  if (config.auth.emulatorUrl) connectAuthEmulator(auth, config.auth.emulatorUrl, { disableWarnings: true });
  void setPersistence(auth, browserLocalPersistence);

  return {
    onChange(listener) {
      return onIdTokenChanged(auth, (user) =>
        listener(user ? ({ uid: user.uid, email: user.email } satisfies AuthUser) : null),
      );
    },
    async getToken() {
      await auth.authStateReady();
      return auth.currentUser ? auth.currentUser.getIdToken() : null;
    },
    signOut: () => signOut(auth),
    async signInWithPassword(email, password) {
      try {
        await signInWithEmailAndPassword(auth, email, password);
      } catch (e) {
        throw toSignInError(e);
      }
    },
    async checkPasswordSetupCode(code) {
      try {
        return await verifyPasswordResetCode(auth, code);
      } catch (e) {
        throw toSignInError(e);
      }
    },
    async setPassword(code, password) {
      try {
        await confirmPasswordReset(auth, code, password);
      } catch (e) {
        throw toSignInError(e);
      }
    },
    async sendPasswordReset(email) {
      try {
        await sendPasswordResetEmail(auth, email);
      } catch (e) {
        // An unknown email gets the same «Te enviamos un enlace…» as a known one: the answer never tells who has an account.
        if ((e as { code?: string }).code === 'auth/user-not-found') return;
        throw toSignInError(e);
      }
    },
  };
}
