'use client';

import { createClient } from '@supabase/supabase-js';

/**
 * Client Supabase des pages publiques (reçu scanné par le client) : clé anon,
 * aucune session lue ni enregistrée. Seule la fonction get_receipt lui est ouverte.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'http://localhost:54321';
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'anon';

export const publicSupabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'tontinier-public' },
});
