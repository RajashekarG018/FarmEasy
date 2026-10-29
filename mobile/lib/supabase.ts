/**
 * Supabase client — READ-ONLY CONTENT ACCESS.
 *
 * Accounts/autentication have been fully removed from FarmEasy. This client
 * therefore only fetches published content:
 *   disease_info, symptom relevance is served by the ML service,
 *   cultivation_tips (home screen).
 *
 * Only the public anon key is bundled; RLS grants anon SELECT on content
 * tables (migrations 003–007) and nothing else.
 */

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL as string;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY as string;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    'Supabase environment variables are missing. Content will fall back to the bundled pack. ' +
    'Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.'
  );
}

// AsyncStorage references `window`, which breaks during SSR — the whole app
// is anonymous now, so sessions/storage are irrelevant; a no-op stub is safe.
const noopStorage = {
  getItem: async (_key: string): Promise<string | null> => null,
  setItem: async (_key: string): Promise<void> => {},
  removeItem: async (_key: string): Promise<void> => {},
};

const isSSR = typeof window === 'undefined';

export const supabase = createClient(supabaseUrl || '', supabaseAnonKey || '', {
  auth: {
    storage: isSSR ? noopStorage : noopStorage,
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});
