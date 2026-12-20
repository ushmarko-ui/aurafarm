import { Platform } from 'react-native';
import { getLang } from './i18n';

// noms de lieux dans la langue de l'appli (serbe : en alphabet latin, sinon le nom local)
const langParam = () => (getLang() === 'sr' ? 'sr-Latn,sr,en' : getLang());

// Recherche de lieux avec OpenStreetMap (Nominatim) : gratuit, sans clé.
// Règles du service : une recherche quand on valide (pas à chaque lettre), et un nom d'appli.
// Le navigateur envoie lui-même l'adresse du site ; sur téléphone on donne un User-Agent.
const BASE = 'https://nominatim.openstreetmap.org';
const HEADERS = Platform.OS === 'web' ? {} : { 'User-Agent': 'AuraFarm/1.0 (https://aura-farm.club)' };

// « Tour Eiffel, Paris, France » plutôt que l'adresse complète
function label(r) {
  const a = r.address || {};
  const city = a.city || a.town || a.village || a.municipality || a.county || a.state;
  const parts = [r.name, city, a.country].filter(Boolean);
  return [...new Set(parts)].slice(0, 3).join(', ') || r.display_name;
}

async function get(path) {
  const res = await fetch(`${BASE}${path}&format=jsonv2&addressdetails=1&accept-language=${encodeURIComponent(langParam())}`, { headers: HEADERS });
  if (!res.ok) throw new Error('lieu');
  return res.json();
}

// renvoie [{ id, place, coords: { lat, lng } }]
export async function searchPlaces(q) {
  const rows = await get(`/search?q=${encodeURIComponent(q.trim())}&limit=6`);
  return rows.map((r) => ({ id: String(r.place_id), place: label(r), coords: { lat: Number(r.lat), lng: Number(r.lon) } }));
}

// nom de la ville à partir d'une position GPS (null si introuvable)
export async function placeName(lat, lng) {
  try {
    const r = await get(`/reverse?lat=${lat}&lon=${lng}&zoom=12`);
    if (!r || r.error) return null;
    const a = r.address || {};
    return a.city || a.town || a.village || a.municipality || a.county || a.state || null;
  } catch {
    return null;
  }
}
