// Catalogue de la boutique côté serveur : c'est LUI qui fixe les prix payés.
// (Les prix affichés dans l'appli sont dans src/theme.js : garde les deux identiques.)
// Montants en centimes d'euro.
export const CATALOG: Record<string, { name: string; cents: number }> = {
  'theme:jade': { name: 'Aura Jade', cents: 99 },
  'theme:spectre': { name: 'Aura Spectre', cents: 399 },
  'theme:aurore': { name: 'Aura Aurore boréale', cents: 499 },
  'decor:ocean': { name: 'Décor Océan de nuit', cents: 199 },
  'decor:aurore': { name: 'Décor Aurore boréale', cents: 299 },
  'decor:cosmos': { name: 'Décor Cosmos', cents: 399 },
  'frame:flammes': { name: 'Cadre Flammes', cents: 199 },
  'frame:eclair': { name: 'Cadre Éclair', cents: 199 },
  'frame:couronne': { name: 'Cadre Couronne royale', cents: 299 },
  'name:dore': { name: 'Pseudo Doré', cents: 99 },
  'name:neon': { name: 'Pseudo Néon', cents: 99 },
  'name:feu': { name: 'Pseudo Feu', cents: 99 },
  'banner:coucher': { name: 'Bannière Coucher de soleil', cents: 149 },
  'banner:ocean': { name: 'Bannière Océan', cents: 149 },
  'banner:galaxie': { name: 'Bannière Galaxie', cents: 149 },
  pack: { name: 'Pack Légende', cents: 999 },
  ultimate: { name: 'Aura Farmer Ultime', cents: 1499 },
};

// le boost d'un exploit (« boost:<id du post> ») : à la une 24 h, s'achète autant de fois qu'on veut
export const BOOST = { name: 'Boost 24 h', cents: 99 };
// un post en plus quand on a déjà posté ses 3 exploits des dernières 24 h (s'achète autant de fois qu'on veut)
export const EXTRA_POST = { name: 'Post en plus', cents: 150 };
export const productFor = (item: string) => (/^boost:[0-9a-f-]{36}$/.test(item) ? BOOST : item === 'post' ? EXTRA_POST : CATALOG[item]);

// Client Supabase « admin » (ignore les règles RLS) : seulement côté serveur, jamais dans l'appli.
import { createClient } from 'npm:@supabase/supabase-js@2';
export function adminClient() {
  let key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
    if (keys.default) key = keys.default;
  } catch { /* garde la clé ci-dessus */ }
  return createClient(Deno.env.get('SUPABASE_URL')!, key, { auth: { persistSession: false } });
}
