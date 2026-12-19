import { createContext, useContext } from 'react';

// Les neutres ne changent jamais. Seule la lumière de l'aura change selon le thème.
export const BASE = {
  bg: '#000000',
  surface: '#111112',
  raised: '#1A1A1C',
  line: '#262629',
  text: '#EEECE7',
  sub: '#C6C3D6',
  dim: '#8D89A3',
  danger: '#E5484D', // uniquement pour les erreurs
};

// ─── Auras de la boutique ───────────────────────────────────────────────
// particles : l'ambiance animée sur tout l'écran · glass : teinte du verre · sky : teinte du ciel
// fx : l'animation de la lumière. none · sparkle (scintille) · flicker (vacille comme une braise)
// pulse (respire) · orbit (des éclats tournent autour) · shift (ondule entre aura et aura2)
const THEME_DEFS = [
  { id: 'or', name: 'Or pâle', desc: "L'aura d'origine.", aura: '#F6D58E', auraHot: '#FFF4DA', rgb: '246,213,142', fx: 'none', particles: 'none', glass: 0, sky: 0, price: 0 },
  { id: 'jade', name: 'Jade', desc: "Des lucioles vertes qui flottent sur toute l'appli.", aura: '#86EFC0', auraHot: '#E3FFF2', rgb: '134,239,192', fx: 'none', particles: 'fireflies', glass: 0.08, sky: 0.06, price: 0.99 },
  { id: 'givre', name: 'Givre', desc: "La neige tombe sur toute l'appli, des cristaux scintillent autour de toi.", aura: '#A9DDF5', auraHot: '#EAF8FF', rgb: '169,221,245', fx: 'sparkle', particles: 'snow', glass: 0.12, sky: 0.1, price: 1.99 },
  { id: 'braise', name: 'Braise', desc: "Des braises montent de l'écran, ta lumière vacille comme un feu.", aura: '#FF9F6B', auraHot: '#FFE6D6', rgb: '255,159,107', fx: 'flicker', particles: 'embers', glass: 0.09, sky: 0.08, price: 1.99 },
  { id: 'blanche', name: 'Lumière blanche', desc: "Une poussière de lumière qui flotte, un halo qui respire.", aura: '#F2F2F2', auraHot: '#FFFFFF', rgb: '242,242,242', fx: 'pulse', particles: 'motes', glass: 0.12, sky: 0.04, price: 2.99 },
  { id: 'comete', name: 'Comète', desc: "Des comètes traversent l'écran, des éclats tournent autour de toi.", aura: '#9BB8FF', auraHot: '#E8EEFF', rgb: '155,184,255', fx: 'orbit', particles: 'comets', glass: 0.1, sky: 0.08, price: 2.99 },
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

// tout débloquer d'un coup
export const PACK = { id: 'legende', name: 'Pack Légende', desc: 'Toutes les auras et tous les décors, pour toujours.', price: 9.99 };

// le statut le plus haut : badge couronne sur ta photo, en tête des suggestions, à la une dans « Pour toi »
export const ULTIMATE = { id: 'ultime', name: 'Aura Farmer Ultime', desc: 'Une couronne sur ta photo, la première place dans les suggestions d’amis et tes exploits à la une dans « Pour toi ».', price: 14.99 };

// ─── Typo : Unbounded pour la marque, les titres et les chiffres d'aura ─
// (police système pour le texte courant). Avec une police perso, pas de fontWeight :
// le poids est dans le nom de la police.
export const FONT = {
  display: 'Unbounded_700Bold',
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
