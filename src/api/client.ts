import { config, supabase } from '../supabase';
import { creerClientAdmin } from './admin';

export const clientAdmin = creerClientAdmin({
  supabaseUrl: config.supabaseUrl,
  cle: config.supabaseKey,
  jeton: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
});
