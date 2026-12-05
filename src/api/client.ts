import { config, supabase } from '../supabase';
import { creerClientAdmin, type OptionsClient } from './admin';
import { creerClientNouvelles } from './nouvelles';

const options: OptionsClient = {
  supabaseUrl: config.supabaseUrl,
  cle: config.supabaseKey,
  jeton: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null,
};

export const clientAdmin = creerClientAdmin(options);
export const clientNouvelles = creerClientNouvelles(options);
