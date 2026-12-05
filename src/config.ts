export type Config = {
  /** Adresse du projet Supabase, sans barre finale. */
  supabaseUrl: string;
  /** Clé publique (publishable) du projet : publique par conception, jamais une clé secrète. */
  supabaseKey: string;
};

type Env = {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
};

export class ConfigInvalide extends Error {}

export function lireConfig(env: Env): Config {
  const url = env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '') ?? '';
  const cle = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
  if (!/^https?:\/\/[^\s/]+$/.test(url)) {
    throw new ConfigInvalide('VITE_SUPABASE_URL manque ou n’est pas une adresse de projet.');
  }
  if (cle === '') {
    throw new ConfigInvalide('VITE_SUPABASE_PUBLISHABLE_KEY manque.');
  }
  // Une clé secrète donnerait tous les droits à quiconque ouvre la page : le site refuse de démarrer.
  if (cle.startsWith('sb_secret_') || roleDuJeton(cle) === 'service_role') {
    throw new ConfigInvalide('La clé fournie est une clé secrète : seule la clé publique est permise.');
  }
  return { supabaseUrl: url, supabaseKey: cle };
}

/** Rôle porté par une ancienne clé au format JWT, ou null. */
function roleDuJeton(cle: string): string | null {
  const morceaux = cle.split('.');
  if (morceaux.length !== 3 || !morceaux[1]) return null;
  try {
    const json: unknown = JSON.parse(atob(morceaux[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (typeof json === 'object' && json !== null && 'role' in json && typeof json.role === 'string') {
      return json.role;
    }
  } catch {
    return null;
  }
  return null;
}
