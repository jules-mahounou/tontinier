'use client';

import { createClient } from '@supabase/supabase-js';

/**
 * Client Supabase du navigateur. Seule la clé publique « anon » est utilisée ici :
 * elle ne donne accès à RIEN sans session (voir les règles RLS). La clé
 * service_role ne doit jamais apparaître dans ce dépôt ni dans l'app.
 */

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

if (supabaseUrl && !supabaseUrl.startsWith('https://') && process.env.NODE_ENV === 'production') {
  throw new Error('NEXT_PUBLIC_SUPABASE_URL doit être une adresse https://');
}

/** Clé localStorage de la session Supabase. */
export const AUTH_STORAGE_KEY = supabaseUrl
  ? `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`
  : 'sb-local-auth-token';

export const supabase = createClient(supabaseUrl || 'http://localhost:54321', supabaseAnonKey || 'anon', {
  auth: {
    storageKey: AUTH_STORAGE_KEY,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});
