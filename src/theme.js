import { createContext, useContext } from 'react';

// Les neutres ne changent jamais. Seule la lumière de l'aura change selon le thème.
export const BASE = {
  bg: '#000000',
  surface: '#0C0C10',
  raised: '#15151B',
  line: '#24242C',
  text: '#F4F2EC',
  sub: '#B9B6C6',
  dim: '#7C7990',
  danger: '#E5484D', // uniquement pour les erreurs
};

// ─── Auras de la boutique ───────────────────────────────────────────────
// particles : l'ambiance animée sur tout l'écran · glass : teinte du verre · sky : teinte du ciel
// fx : l'animation de la lumière. none · sparkle (scintille) · flicker (vacille comme une braise)
// pulse (respire) · orbit (des éclats tournent autour) · shift (ondule entre aura et aura2)
const THEME_DEFS = [
  { id: 'or', name: 'Or pâle', desc: "L'aura d'origine.", aura: '#F6D58E', auraHot: '#FFF4DA', rgb: '246,213,142', fx: 'none', particles: 'none', glass: 0, sky: 0, price: 0 },
  { id: 'jade', name: 'Jade', desc: "Des lucioles vertes qui flottent sur toute l'appli.", aura: '#86EFC0', auraHot: '#E3FFF2', rgb: '134,239,192', fx: 'none', particles: 'fireflies', glass: 0.08, sky: 0.06, price: 0.99 },
  { id: 'spectre', name: 'Spectre', desc: "Des étincelles violettes et roses, une lumière qui change de couleur.", aura: '#C4B5FD', auraHot: '#F1EDFF', rgb: '196,181,253', rgb2: '255,154,213', fx: 'shift', particles: 'sparkles', glass: 0.1, sky: 0.1, price: 3.99 },
  { id: 'aurore', name: 'Aurore boréale', desc: "Poussière d'aurore et lumière qui ondule du vert au violet.", aura: '#7CF5C8', auraHot: '#E6FFF6', rgb: '124,245,200', rgb2: '182,156,255', fx: 'shift', particles: 'aurora', glass: 0.09, sky: 0.1, price: 4.99 },
];

// ─── Décors : le paysage animé derrière toute l'appli ──────────────────
export const DECORS = [
  { id: 'montagne', name: 'Nuit en montagne', desc: 'Étoiles, lune et étoiles filantes au-dessus des sommets.', price: 0 },
  { id: 'ocean', name: 'Océan de nuit', desc: 'La lune qui se reflète sur des vagues qui bougent.', price: 1.99 },
  { id: 'aurore', name: 'Aurore boréale', desc: "Des rubans de lumière qui ondulent dans le ciel.", price: 2.99 },
  { id: 'cosmos', name: 'Cosmos', desc: 'Nébuleuse, planète et pluie d’étoiles.', price: 3.99 },
];
export const decorById = (id) => DECORS.find((d) => d.id === id) || DECORS[0];

// ─── Cadres de photo : un anneau animé autour de la photo de profil, visible partout ─
export const FRAMES = [
  { id: null, name: 'Aucun cadre', desc: 'Ta photo, sans cadre.', price: 0 },
  { id: 'flammes', name: 'Flammes', desc: 'Un anneau de feu qui tourne et crépite autour de ta photo.', colors: ['#FF3D00', '#FFB300', '#FF6D00', '#FFD180'], glow: '#FF6D00', price: 1.99 },
  { id: 'eclair', name: 'Éclair', desc: 'Un anneau électrique bleu et violet, avec des étincelles.', colors: ['#00E5FF', '#7C4DFF', '#18FFFF', '#B388FF'], glow: '#18FFFF', price: 1.99 },
  { id: 'couronne', name: 'Couronne royale', desc: 'Un anneau d’or scintillant et une couronne au-dessus de ta photo.', colors: ['#FFE082', '#FFB300', '#FFF8E1', '#FFCA28'], glow: '#FFD54F', crown: true, price: 2.99 },
];
export const frameById = (id) => FRAMES.find((f) => f.id === id && id) || null;

// ─── Pseudos stylés : ton nom en couleur qui brille (fil, profil, commentaires) ─
export const NAME_STYLES = [
  { id: null, name: 'Pseudo normal', desc: 'Ton nom, sans effet.', price: 0 },
  { id: 'dore', name: 'Doré', desc: 'Ton nom en or, traversé par un reflet lumineux.', color: '#FFD36B', glow: '#FFB300', price: 0.99 },
  { id: 'neon', name: 'Néon', desc: 'Ton nom qui grésille comme un néon bleu.', color: '#7DF9FF', glow: '#00E5FF', price: 0.99 },
  { id: 'feu', name: 'Feu', desc: 'Ton nom qui danse comme une flamme.', color: '#FFA36B', glow: '#FF3D00', price: 0.99 },
];
export const nameStyleById = (id) => NAME_STYLES.find((n) => n.id === id && id) || null;

// ─── Bannières : le fond en haut de ta fiche profil ───────────────────
export const BANNERS = [
  { id: null, name: 'Aucune bannière', desc: 'Le fond de ta fiche reste simple.', price: 0 },
  { id: 'coucher', name: 'Coucher de soleil', desc: 'Un ciel orange et violet en haut de ton profil.', colors: ['#FF5E62', '#FF9F5A', '#9B3FD1'], glows: ['#FFE08A', '#FF4E8A'], sun: true, price: 1.49 },
  { id: 'ocean', name: 'Océan', desc: 'Des bleus profonds, comme sous la mer.', colors: ['#00D2FF', '#1E6BFF', '#1A2A8C'], glows: ['#7CF7FF', '#3B5BFF'], waves: true, price: 1.49 },
  { id: 'galaxie', name: 'Galaxie', desc: 'Une nébuleuse violette pleine d’étoiles.', colors: ['#3A1C8C', '#8E3BD6', '#FF5FD2'], glows: ['#FF6AD5', '#6A7CFF'], stars: true, price: 1.49 },
];
export const bannerById = (id) => BANNERS.find((b) => b.id === id && id) || null;

// ─── Boost : un de tes exploits à la une dans « Pour toi » pendant 24 h ─
export const BOOST = { id: 'boost', name: 'Boost 24 h', desc: 'Ton exploit passe à la une dans « Pour toi » pendant 24 heures.', price: 0.99 };

// un post de plus quand on a déjà posté ses 3 exploits des dernières 24 h
export const EXTRA_POST = { id: 'post', price: 1.5 };

// tout débloquer d'un coup
export const PACK = { id: 'legende', name: 'Pack Légende', desc: 'Toutes les auras et tous les décors, pour toujours.', price: 9.99 };

// le statut le plus haut : badge couronne sur ta photo, en tête des suggestions, à la une dans « Pour toi »
export const ULTIMATE = { id: 'ultime', name: 'Aura Farmer Ultime', desc: 'Une couronne sur ta photo, la première place dans les suggestions d’amis et tes exploits à la une dans « Pour toi ».', price: 14.99 };

// ─── Typo ──────────────────────────────────────────────────────────────
// Anton (condensée, massive, façon affiche de combat) pour les titres, les scores et les boutons.
// Unbounded reste pour le logo « aurafarm » (heavy). Police système pour le texte courant.
// Avec une police perso, pas de fontWeight : le poids est dans le nom de la police.
export const FONT = {
  display: 'Anton_400Regular',
  heavy: 'Unbounded_800ExtraBold',
  medium: 'Unbounded_500Medium',
};

export { formatPrice } from './i18n';

function makeTheme(def) {
  const C = { ...BASE, aura: def.aura, auraHot: def.auraHot };
  const auraAlpha = (a) => `rgba(${def.rgb},${a})`;
  const aura2Alpha = (a) => `rgba(${def.rgb2 || def.rgb},${a})`;
  const glow = (radius = 14, color = def.aura) => ({
    textShadowColor: color,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: radius,
  });
  return { ...def, C, auraAlpha, aura2Alpha, glow };
}

// objets créés une seule fois : les styles mis en cache par thème restent valides
export const THEMES = THEME_DEFS.map(makeTheme);
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

export const ThemeContext = createContext(THEMES[0]);

export const useTheme = () => useContext(ThemeContext);

// styles calculés une fois par thème
export function themedStyles(makeStyles) {
  const cache = new WeakMap();
  return function useThemed() {
    const t = useTheme();
    let v = cache.get(t);
    if (!v) {
      v = { ...t, st: makeStyles(t) };
      cache.set(t, v);
    }
    return v;
  };
}
