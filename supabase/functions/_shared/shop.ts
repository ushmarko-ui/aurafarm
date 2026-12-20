// Catalogue de la boutique côté serveur : c'est LUI qui fixe les prix payés.
// (Les prix affichés dans l'appli sont dans src/theme.js : garde les deux identiques.)
// Montants en centimes d'euro.
export const CATALOG: Record<string, { name: string; cents: number }> = {
  'theme:jade': { name: 'Aura Jade', cents: 99 },
  'theme:givre': { name: 'Aura Givre', cents: 199 },
  'theme:braise': { name: 'Aura Braise', cents: 199 },
  'theme:blanche': { name: 'Aura Lumière blanche', cents: 299 },
  'theme:comete': { name: 'Aura Comète', cents: 299 },
  'theme:spectre': { name: 'Aura Spectre', cents: 399 },
  'theme:aurore': { name: 'Aura Aurore boréale', cents: 499 },
  'decor:ocean': { name: 'Décor Océan de nuit', cents: 199 },
  'decor:aurore': { name: 'Décor Aurore boréale', cents: 299 },
  'decor:cosmos': { name: 'Décor Cosmos', cents: 399 },
  pack: { name: 'Pack Légende', cents: 999 },
  ultimate: { name: 'Aura Farmer Ultime', cents: 1499 },
};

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
