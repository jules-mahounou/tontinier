'use client';

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useLiveQuery } from 'dexie-react-hooks';
import { supabase, AUTH_STORAGE_KEY } from './supabase/client';
import { db } from './local-db';
import { lock, clearPin } from './pin';
import { wipeLocal } from './store';
import type { Profile } from './types';
import { cleanText, parsePhone, type Result } from './validation';
import { isValidEmail, passwordProblem } from './password';

/**
 * Authentification compatible hors ligne (même principe que MoMoLy).
 *
 * La première connexion exige internet. Ensuite, si le jeton a expiré et qu'il
 * n'y a pas de réseau pour le renouveler, le collecteur reste dans son carnet
 * en « mode hors ligne » (dernier utilisateur connu) : il peut continuer à
 * saisir. Le jeton est renouvelé au retour du réseau. L'accès à l'app reste
 * protégé par le code PIN.
 */

export interface AuthUser {
  id: string;
  email: string;
}

interface AuthContextType {
  user: AuthUser | null;
  /** Session Supabase valide (null en mode hors ligne) — nécessaire pour synchroniser. */
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<Result<true>>;
  /** `confirm` : un e-mail de confirmation a été envoyé (pas encore de session). */
  signUp: (input: { fullName: string; phone: string; email: string; password: string }) => Promise<Result<'confirm' | 'signed_in'>>;
  /** Toujours « ok » si l'e-mail est bien formé : ne révèle pas si un compte existe. */
  requestPasswordReset: (email: string) => Promise<Result<true>>;
  updatePassword: (password: string) => Promise<Result<true>>;
  /** Lien reçu par e-mail (confirmation, mot de passe) : ouvre la session. */
  exchangeCode: (code: string) => Promise<Result<true>>;
  /** `wipe` : efface aussi les données de ce téléphone (refusé si non sauvegardées, sauf `force`). */
  signOut: (opts?: { wipe?: boolean; force?: boolean }) => Promise<Result<true>>;
}

const LAST_USER_KEY = 'tontinier:lastUser';
// Court : l'app est hors ligne d'abord ; la session arrive ensuite en arrière-plan
const SESSION_TIMEOUT_MS = 1200;

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  profile: null,
  loading: true,
  signIn: async () => ({ ok: false, error: 'Non initialisé' }),
  signUp: async () => ({ ok: false, error: 'Non initialisé' }),
  requestPasswordReset: async () => ({ ok: false, error: 'Non initialisé' }),
  updatePassword: async () => ({ ok: false, error: 'Non initialisé' }),
  exchangeCode: async () => ({ ok: false, error: 'Non initialisé' }),
  signOut: async () => ({ ok: true, value: true }),
});

function readLastUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(LAST_USER_KEY);
    // Supabase supprime sa session si le jeton est réellement invalide : on ne réutilise pas l'identité
    if (!raw || !localStorage.getItem(AUTH_STORAGE_KEY)) return null;
    const u = JSON.parse(raw) as AuthUser;
    return typeof u?.id === 'string' && typeof u?.email === 'string' ? u : null;
  } catch {
    return null;
  }
}

function writeLastUser(user: AuthUser | null) {
  try {
    if (user) localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(LAST_USER_KEY);
  } catch {
    /* stockage indisponible */
  }
}

/** Message neutre : ne révèle pas si l'e-mail existe. */
const OFFLINE = 'Pas de connexion internet. Cette étape en a besoin.';

function isNetworkError(message: string) {
  return (typeof navigator !== 'undefined' && !navigator.onLine) || /fetch|network|retryable/i.test(message);
}

function loginError(message: string): string {
  if (isNetworkError(message)) return OFFLINE;
  if (/not confirmed/i.test(message)) return 'Confirmez d’abord votre adresse e-mail : ouvrez le lien reçu par e-mail.';
  if (/rate|too many/i.test(message)) return 'Trop de tentatives. Réessayez dans quelques minutes.';
  return 'E-mail ou mot de passe incorrect.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const profile =
    useLiveQuery(async () => (user ? ((await db.profiles.get(user.id)) ?? null) : null), [user?.id]) ?? null;

  const applySession = useCallback((s: Session | null) => {
    setSession(s);
    if (s?.user) {
      const u = { id: s.user.id, email: s.user.email ?? '' };
      setUser(u);
      writeLastUser(u);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      const sessionPromise = supabase.auth
        .getSession()
        .then(({ data }) => data.session)
        .catch(() => null);
      const timeoutMs = navigator.onLine ? SESSION_TIMEOUT_MS : 300;
      const first = await Promise.race([
        sessionPromise,
        new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), timeoutMs)),
      ]);
      if (cancelled) return;
      if (first && first !== 'timeout') applySession(first);
      else setUser(readLastUser());
      setLoading(false);
      if (first === 'timeout') {
        const late = await sessionPromise;
        if (!cancelled && late) applySession(late);
      }
    };
    void init();

    const { data: listener } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') {
        setSession(null);
        setUser(null);
        writeLastUser(null);
      } else if (s) {
        // Hors du callback Supabase pour éviter un interblocage du client auth
        setTimeout(() => applySession(s), 0);
      }
    });

    const onOnline = async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session) applySession(data.session);
    };
    window.addEventListener('online', onOnline);

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
      window.removeEventListener('online', onOnline);
    };
  }, [applySession]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<Result<true>> => {
      const e = email.trim().toLowerCase();
      if (!isValidEmail(e)) return { ok: false, error: 'E-mail invalide.' };
      if (password.length < 1 || password.length > 128) return { ok: false, error: 'Mot de passe invalide.' };
      const { data, error } = await supabase.auth.signInWithPassword({ email: e, password });
      if (error || !data.session) return { ok: false, error: loginError(error?.message ?? '') };
      // Un autre compte était utilisé sur ce téléphone : on ne mélange jamais les données
      const previous = readLastUser();
      if (previous && previous.id !== data.session.user.id) clearPin(previous.id);
      applySession(data.session);
      return { ok: true, value: true };
    },
    [applySession]
  );

  const signUp = useCallback(
    async (input: { fullName: string; phone: string; email: string; password: string }): Promise<Result<'confirm' | 'signed_in'>> => {
      const fullName = cleanText(input.fullName);
      if (fullName.length < 2 || fullName.length > 80) return { ok: false, error: 'Indiquez votre nom complet.' };
      const phone = parsePhone(input.phone);
      if (!phone.ok) return phone;
      const email = input.email.trim().toLowerCase();
      if (!isValidEmail(email)) return { ok: false, error: 'Adresse e-mail invalide.' };
      const problem = passwordProblem(input.password);
      if (problem) return { ok: false, error: `Mot de passe : ${problem}` };

      const { data, error } = await supabase.auth.signUp({
        email,
        password: input.password,
        options: {
          data: { full_name: fullName, phone: phone.value },
          emailRedirectTo: `${window.location.origin}/start`,
        },
      });
      if (error) {
        if (isNetworkError(error.message)) return { ok: false, error: OFFLINE };
        if (/rate|too many/i.test(error.message)) return { ok: false, error: 'Trop de tentatives. Réessayez dans quelques minutes.' };
        if (/password/i.test(error.message)) return { ok: false, error: 'Mot de passe trop faible ou déjà exposé dans une fuite. Choisissez-en un autre.' };
        return { ok: false, error: 'Inscription impossible pour le moment. Réessayez.' };
      }
      if (data.session) {
        applySession(data.session);
        return { ok: true, value: 'signed_in' };
      }
      // Confirmation par e-mail (ou adresse déjà inscrite : même réponse, rien n'est révélé)
      return { ok: true, value: 'confirm' };
    },
    [applySession]
  );

  const requestPasswordReset = useCallback(async (raw: string): Promise<Result<true>> => {
    const email = raw.trim().toLowerCase();
    if (!isValidEmail(email)) return { ok: false, error: 'Adresse e-mail invalide.' };
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/nouveau-mot-de-passe`,
    });
    if (error && isNetworkError(error.message)) return { ok: false, error: OFFLINE };
    if (error && /rate|too many/i.test(error.message)) return { ok: false, error: 'Trop de demandes. Réessayez dans quelques minutes.' };
    return { ok: true, value: true };
  }, []);

  const updatePassword = useCallback(async (password: string): Promise<Result<true>> => {
    const problem = passwordProblem(password);
    if (problem) return { ok: false, error: `Mot de passe : ${problem}` };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      if (isNetworkError(error.message)) return { ok: false, error: OFFLINE };
      if (/same|different/i.test(error.message)) return { ok: false, error: 'Choisissez un mot de passe différent de l’ancien.' };
      return { ok: false, error: 'Le lien a expiré. Refaites une demande de nouveau mot de passe.' };
    }
    return { ok: true, value: true };
  }, []);

  const exchangeCode = useCallback(
    async (code: string): Promise<Result<true>> => {
      if (!/^[A-Za-z0-9-]{8,128}$/.test(code)) return { ok: false, error: 'Lien invalide.' };
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error || !data.session) {
        return {
          ok: false,
          error: isNetworkError(error?.message ?? '')
            ? OFFLINE
            : 'Ce lien a expiré ou a été ouvert sur un autre téléphone. Connectez-vous avec votre mot de passe.',
        };
      }
      applySession(data.session);
      return { ok: true, value: true };
    },
    [applySession]
  );

  const signOut = useCallback(
    async ({ wipe = false, force = false }: { wipe?: boolean; force?: boolean } = {}): Promise<Result<true>> => {
      if (user && wipe) {
        const r = await wipeLocal(user.id, { force });
        if (!r.ok) return r;
        clearPin(user.id);
      } else if (user) {
        lock(user.id);
      }
      try {
        await Promise.race([
          supabase.auth.signOut({ scope: 'local' }),
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      } catch {
        /* la session locale est supprimée ci-dessous dans tous les cas */
      }
      try {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        localStorage.removeItem(`${AUTH_STORAGE_KEY}-code-verifier`);
      } catch {
        /* stockage indisponible */
      }
      writeLastUser(null);
      setUser(null);
      setSession(null);
      return { ok: true, value: true };
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{ user, session, profile, loading, signIn, signUp, requestPasswordReset, updatePassword, exchangeCode, signOut }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
