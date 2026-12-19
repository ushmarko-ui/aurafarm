import { getLocales } from 'expo-localization';
import { DICT } from './translations';

// L'appli est écrite en français ; les autres langues traduisent chaque phrase.
// La langue suit celle du téléphone (ou du navigateur), et peut être changée dans le Lore.
export const LANGS = [
  { id: 'fr', name: 'Français' },
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
  { id: 'de', name: 'Deutsch' },
  { id: 'it', name: 'Italiano' },
  { id: 'pt', name: 'Português' },
];

function detect() {
  try {
    for (const l of getLocales()) {
      if (LANGS.some((x) => x.id === l.languageCode)) return l.languageCode;
    }
  } catch {}
  return 'en'; // langue inconnue : l'anglais est le plus compris
}

let lang = detect();
export const getLang = () => lang;
export const setLang = (id) => { lang = id; };

// t('Encore {n} aura pour devenir {title}', { n: 12, title: 'Casse-cou' })
export function t(fr, vars) {
  let s = (lang !== 'fr' && DICT[lang] && DICT[lang][fr]) || fr;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
  return s;
}

// nombres et dates au format du pays
export const num = (n) => Number(n).toLocaleString(lang);
export const formatPrice = (p) => {
  if (p === 0) return t('Gratuit');
  try { return new Intl.NumberFormat(lang, { style: 'currency', currency: 'EUR' }).format(p); } catch { return `${p.toFixed(2)} €`; }
};
const fmt = (ms, opts) => {
  try { return new Date(ms).toLocaleDateString(lang, opts); } catch { return new Date(ms).toDateString(); }
};
export const formatDay = (ms) => fmt(ms, { day: 'numeric', month: 'short' });
export const formatDate = (ms) => fmt(ms, { day: 'numeric', month: 'long', year: 'numeric' });
export const formatMonth = (ms) => { const s = fmt(ms, { month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); };
export const dayParts = (ms) => ({ day: String(new Date(ms).getDate()), mon: fmt(ms, { month: 'short' }) });
