import { createClient } from '@supabase/supabase-js';
import { lireConfig } from './config';

export const config = lireConfig(import.meta.env);

export const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: {
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
