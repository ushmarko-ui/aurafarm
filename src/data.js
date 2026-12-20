import { t, formatDay } from './i18n';

// ─── Barème : points de base par type d'exploit ──────────────────────────
// Tout ce qui donne de l'aura : sensations, sport, combat, force, glisse, aventure, accomplissements.
// words : mots reconnus dans le texte libre (français, quelques mots anglais, et serbe après /* sr */),
// écrits sans accents. Un mot qui finit par $ doit être un mot entier.
export const CATEGORIES = [
  // ── sensations, air
  { id: 'heros', label: 'Acte héroïque', icon: 'shield-account', base: 50, words: ['sauve', 'sauvetage', 'secouriste', 'premiers secours', 'massage cardiaque', 'reanimation', 'don du sang', 'don de moelle', 'pompier', 'une vie', /* sr */ 'spasao', 'spasio', 'spasila', 'spasavanj', 'prva pomoc', 'dao krv', 'dala krv', 'vatrogas', 'reanimac'] },
  { id: 'parachute', label: 'Saut en parachute', icon: 'parachute', base: 50, words: ['parachute', 'chute libre', 'skydiv', 'wingsuit', 'base jump', 'parapente', 'saut en tandem', /* sr */ 'padobran', 'slobodni pad', 'paraglajd'] },
  { id: 'elastique', label: "Saut à l'élastique", icon: 'jump-rope', base: 45, words: ['elastique', 'bungee', /* sr */ 'bandzi'] },
  { id: 'aviation', label: "Pilotage d'avion", icon: 'airplane', base: 45, words: ['pilote d avion', 'pilotage avion', 'licence de pilote', 'ppl$', 'ulm$', 'planeur', 'vol solo', 'voltige', 'helicoptere', 'brevet de pilote', /* sr */ 'pilotirao', 'pilotirala', 'pilotska', 'helikopter', 'letenj'] },
  { id: 'endurance', label: 'Marathon, trail, triathlon', icon: 'run-fast', base: 45, words: ['marathon', 'ultra trail', 'ultratrail', 'trail$', 'triathlon', 'ironman', '100 km', '42 km', /* sr */ 'maraton', 'polumaraton', 'triatlon', 'ultramaraton'] },
  // ── mécanique
  { id: 'moto', label: 'Figure en moto', icon: 'motorbike', base: 40, words: ['moto', 'wheeling', 'wheelie', 'stoppie', 'enduro', 'supermotard', 'quad$', 'cabrage', 'burn', /* sr */ 'motor$', 'motorom', 'motoru$', 'zadnji tocak'] },
  { id: 'circuit', label: 'Pilotage sur circuit', icon: 'flag-checkered', base: 40, words: ['circuit', 'track day', 'trackday', 'karting', 'kart$', 'rallye', 'drift', 'nurburgring', 'nordschleife', 'tour de piste', 'course auto', 'stage de pilotage', /* sr */ 'trkack', 'trka$', 'trke$', 'reli$'] },
  // ── combat, force, compétition
  { id: 'combat', label: 'Combat gagné', icon: 'boxing-glove', base: 40, words: ['boxe', 'combat', 'mma$', 'ko$', 'k.o', 'judo', 'karate', 'lutte', 'jjb$', 'jiu', 'muay', 'kickboxing', 'kick boxing', 'sparring', 'ring$', 'adversaire', 'taekwondo', 'escrime', /* sr */ 'boks', 'borba', 'borbu', 'nokaut', 'dzudo', 'rvanj', 'kik boks', 'protivnik'] },
  { id: 'victoire', label: 'Victoire en compétition', icon: 'trophy-outline', base: 40, words: ['champion', 'medaille', 'podium', 'tournoi', 'finale', 'competition', 'victoire', 'gagne', '1er$', 'premiere place', 'coupe de', 'selectionne', /* sr */ 'sampion', 'medalj', 'turnir', 'takmicenj', 'pobed', 'prvo mesto', 'pehar'] },
  { id: 'sommet', label: 'Sommet +3000 m', icon: 'image-filter-hdr', base: 40, words: ['sommet', 'alpinisme', 'mont blanc', 'glacier', 'ascension', 'crampon', '4000 m', '3000 m', 'kilimandjaro', 'everest', /* sr */ 'vrh$', 'vrhu$', 'alpiniz', 'glecer', 'uspon', 'derez'] },
  { id: 'falaise', label: 'Saut de falaise', icon: 'diving', base: 40, words: ['saut de falaise', 'cliff', 'plongeon', 'saut de 10', 'saut de 15', 'saut de 20', /* sr */ 'litic', 'skok u more', 'skok u vodu'] },
  { id: 'force', label: 'Record en muscu', icon: 'weight-lifter', base: 35, words: ['muscu', 'developpe couche', 'squat', 'souleve de terre', 'deadlift', 'bench', 'pr$', 'record', 'kg$', 'haltero', 'powerlifting', 'traction', 'muscle up', 'pompes', 'street workout', 'crossfit', 'strongman', /* sr */ 'teretan', 'cucanj', 'mrtvo dizanj', 'zgib', 'sklek', 'rekord', 'tegov'] },
  { id: 'transfo', label: 'Transformation physique', icon: 'arm-flex', base: 35, words: ['transformation', 'seche$', 'prise de masse', 'kilos en moins', 'perdu 1', 'perdu 2', 'perdu 3', 'perdu 4', 'perdu 5', 'perdu 6', 'perdu 7', 'perdu 8', 'perdu 9', 'abdos', /* sr */ 'transformacij', 'smrsa', 'kila manje', 'skinuo', 'skinula', 'trbusnjac'] },
  // ── eau, air libre
  { id: 'plongee', label: 'Plongée', icon: 'diving-scuba', base: 35, words: ['plongee', 'plonge', 'epave', 'apnee', 'scuba', 'requin', /* sr */ 'ronjenj', 'ronio', 'ronila', 'olupin', 'ajkul'] },
  { id: 'eauvive', label: 'Eaux vives', icon: 'kayaking', base: 35, words: ['rafting', 'kayak', 'canyoning', 'hydrospeed', 'canoe', 'riviere', 'rapide$', /* sr */ 'kajak', 'kanu$', 'reka$', 'rekom$', 'kanjoning'] },
  { id: 'speleo', label: 'Spéléo', icon: 'flashlight', base: 35, words: ['speleo', 'grotte', 'gouffre', /* sr */ 'pecin', 'jama$', 'speleolog'] },
  { id: 'velo', label: 'Exploit à vélo', icon: 'bike', base: 35, words: ['velo', 'cyclisme', 'col du', 'col de', 'tourmalet', 'ventoux', 'alpe d huez', '200 km', 'vtt', 'bikepacking', /* sr */ 'bicikl'] },
  { id: 'natation', label: 'Exploit en natation', icon: 'swim', base: 35, words: ['natation', 'nage', 'eau libre', 'crawl', 'traversee a la', /* sr */ 'plivan', 'plivao', 'plivala', 'prepliva'] },
  { id: 'escalade', label: 'Escalade', icon: 'carabiner', base: 30, words: ['escalade', 'grimpe', 'via ferrata', 'falaise', 'bloc$', 'voie$', /* sr */ 'penjanj', 'penjao', 'penjala', 'stena$', 'ferat'] },
  { id: 'glisse', label: 'Figure en skate, BMX, parkour', icon: 'skateboard', base: 30, words: ['skate', 'kickflip', 'ollie', 'bmx', 'trottinette', 'roller', 'snowboard', 'backflip', 'frontflip', 'salto', 'parkour', 'rampe', /* sr */ 'skejt', 'trotinet', 'rolera', 'parkur', 'snoubord'] },
  { id: 'ski', label: 'Ski hors-piste', icon: 'ski', base: 30, words: ['ski', 'hors piste', 'freeride', 'poudreuse', /* sr */ 'van staze', 'frirajd'] },
  { id: 'voile', label: 'Voile et mer', icon: 'sail-boat', base: 30, words: ['voile$', 'voilier', 'regate', 'catamaran', 'transat', 'traversee en', /* sr */ 'jedrenj', 'regat'] },
  { id: 'froid', label: 'Défi du froid', icon: 'snowflake', base: 30, words: ['bain glace', 'bain froid', 'eau glacee', 'ice bath', 'wim hof', 'baignade en hiver', 'bain de minuit', /* sr */ 'ledena voda', 'ledenoj vodi', 'kupanje zimi', 'bogojavljensk', 'casni krst'] },
  { id: 'survie', label: 'Survie en nature', icon: 'campfire', base: 30, words: ['survie', 'feu sans', 'cabane', 'nuit en foret', 'koh lanta', /* sr */ 'prezivljavanj', 'noc u sumi', 'vatra bez'] },
  { id: 'sportco', label: 'Action de match', icon: 'soccer', base: 30, words: ['but$', 'buts$', 'triple$', 'hat trick', 'coup franc', 'dunk', 'panier', 'essai$', 'lucarne', 'retourne', 'ace$', 'smash', 'home run', 'match', /* sr */ 'gol$', 'golova', 'het trik', 'zakucavanj', 'utakmic', 'penal'] },
  { id: 'solo', label: 'Voyage en solo', icon: 'airplane-takeoff', base: 30, words: ['voyage', 'solo$', 'road trip', 'roadtrip', 'sac a dos', 'aller simple', 'tour du monde', /* sr */ 'putovanj', 'oko sveta', 'ranac'] },
  { id: 'peur', label: 'Peur vaincue', icon: 'emoticon-cool-outline', base: 30, words: ['phobie', 'ma peur', 'peur du', 'peur de', 'vertige', /* sr */ 'fobij', 'strah od', 'svoj strah'] },
  { id: 'scene', label: 'Sur scène', icon: 'microphone-variant', base: 30, words: ['concert', 'scene$', 'sur scene', 'chante', 'spectacle', 'stand up', 'standup', 'open mic', 'dj set', 'festival', 'theatre', /* sr */ 'koncert', 'na bini', 'nastup', 'pevao', 'pevala', 'predstav', 'pozorist'] },
  { id: 'business', label: 'Business', icon: 'cash-multiple', base: 30, words: ['chiffre d affaires', 'premier client', 'levee de fonds', 'startup', 'ma boite', 'mon entreprise', 'rentable', 'million', '10k$', '100k$', 'auto entrepreneur', /* sr */ 'prvi klijent', 'moja firma', 'svoju firmu', 'startap', 'milion'] },
  { id: 'accompli', label: 'Accomplissement perso', icon: 'medal-outline', base: 25, words: ['diplome', 'examen', 'permis', 'concours', 'bac$', 'master$', 'these$', 'soutenance', 'promotion', 'embauche', 'cdi$', 'objectif', /* sr */ 'diplomira', 'ispit', 'vozack', 'polozio', 'polozila', 'unapredjen'] },
  { id: 'creation', label: 'Création', icon: 'palette-outline', base: 25, words: ['tableau', 'dessin', 'tatouage', 'album', 'single$', 'clip$', 'court metrage', 'film$', 'livre$', 'roman', 'publie', 'expo$', 'sculpture', 'morceau', /* sr */ 'slika$', 'crtez', 'tetovaz', 'knjig', 'pesm', 'izlozb'] },
  { id: 'danse', label: 'Danse', icon: 'human-female-dance', base: 25, words: ['danse', 'breakdance', 'battle$', 'choregraphie', /* sr */ 'ples', 'koreografij'] },
  { id: 'gaming', label: 'Exploit gaming', icon: 'gamepad-variant-outline', base: 25, words: ['esport', 'speedrun', 'ranked', 'grandmaster', 'challenger', 'elo$', 'top 1$', 'world record', 'tournoi en ligne'] },
  { id: 'bienfait', label: 'Bonne action', icon: 'hand-heart', base: 25, words: ['benevol', 'maraude', 'association', 'humanitaire', 'collecte', 'dons$', /* sr */ 'volontir', 'humanitar', 'donacij', 'pomogao', 'pomogla'] },
  { id: 'surf', label: 'Surf', icon: 'waves', base: 25, words: ['surf', 'vague', 'kite', 'bodyboard', 'wakeboard', /* sr */ 'talas', 'kajt'] },
  { id: 'bivouac', label: 'Bivouac', icon: 'tent', base: 20, words: ['bivouac', 'tente$', 'belle etoile', 'camping', /* sr */ 'kampovanj', 'sator', 'pod zvezdama'] },
  { id: 'autre', label: 'Autre exploit', icon: 'star-shooting-outline', base: 20, words: [] },
  { id: 'rando', label: 'Randonnée', icon: 'hiking', base: 10, words: ['randonnee', 'rando', 'trek', 'gr20', 'gr ', 'sentier', /* sr */ 'planinar', 'pesacenj', 'treking'] },
];
export const catById = (id) => CATEGORIES.find((c) => c.id === id);

// ─── Titres débloqués selon l'aura totale ──────────────────────────────
export const TITLES = [
  { min: 0, name: 'PNJ' },
  { min: 150, name: 'Aventurier' },
  { min: 400, name: 'Casse-cou' },
  { min: 900, name: 'Légende locale' },
  { min: 2000, name: 'Mythe vivant' },
  { min: 5000, name: 'Divinité' },
];
export const titleFor = (aura) => [...TITLES].reverse().find((t) => aura >= t.min);
export const nextTitle = (aura) => TITLES.find((t) => t.min > aura);

// ─── Formule d'aura ─────────────────────────────────────────────────────
// poids d'un like = aura du likeur / 1000, entre 0.05 (compte neuf) et 1
export const likeWeight = (likerAura) => Math.max(0.05, Math.min(1, likerAura / 1000));

// aura du post = base × (1 + bonus), bonus = taux de likes pondéré × 2, plafonné à 2
export function computeAura(post) {
  const base = catById(post.cat).base;
  // post signalé par la communauté : 0 aura tant que l'admin ne l'a pas gardé
  if (post.flagged) return { base, rate: 0, bonus: 0, mult: 0, total: 0 };
  // les likes rapportés au nombre de vues (au moins 10, pour qu'un seul like sur 1 vue ne donne pas le bonus maximal)
  const seen = Math.max(10, post.views || 0, post.likes || 0);
  const rate = post.weightedLikes / seen;
  const bonus = Math.min(2, rate * 2);
  return { base, rate, bonus, mult: 1 + bonus, total: Math.round(base * (1 + bonus)) };
}

// ─── Reconnaître le type d'exploit dans le texte libre ──────────────────
const ACCENTS = { č: 'c', ć: 'c', š: 's', ž: 'z', đ: 'dj', à: 'a', â: 'a', ä: 'a', á: 'a', é: 'e', è: 'e', ê: 'e', ë: 'e', î: 'i', ï: 'i', í: 'i', ô: 'o', ö: 'o', ó: 'o', ù: 'u', û: 'u', ü: 'u', ú: 'u', ç: 'c', ñ: 'n', œ: 'oe' };
const normalize = (s) => s.toLowerCase().replace(/[čćšžđàâäáéèêëîïíôöóùûüúçñœ]/g, (c) => ACCENTS[c]).replace(/['’-]/g, ' ');
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// un mot doit commencer au début d'un mot du texte (« ski » reconnaît « skier », pas « kski ») ;
// avec $ il doit être entier (« ko » ne reconnaît pas « kommando »)
const MATCHERS = CATEGORIES.map((c) => ({
  cat: c,
  res: c.words.map((w) => {
    const whole = w.endsWith('$');
    const body = escapeRe(whole ? w.slice(0, -1) : w);
    return new RegExp(`(^|[^a-z0-9])${body}${whole ? '(?![a-z0-9])' : ''}`);
  }),
}));

// si plusieurs types correspondent, on garde celui qui rapporte le plus
// (« vélo jusqu'au départ de mon marathon » = marathon). Rien de reconnu : exploit perso.
export function guessCategory(text) {
  const t = normalize(text || '');
  if (!t.trim()) return null;
  const hits = MATCHERS.filter((m) => m.res.some((re) => re.test(t))).map((m) => m.cat);
  if (!hits.length) return 'autre';
  return hits.reduce((best, c) => (c.base > best.base ? c : best)).id;
}

// ─── Dates (au format de la langue choisie) ──────────────────────────
export { formatDay, formatDate, formatMonth } from './i18n';
export function timeAgo(ms) {
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return t("à l'instant");
  if (s < 3600) return t('il y a {n} min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('il y a {n} h', { n: Math.floor(s / 3600) });
  if (s < 7 * 86400) return t('il y a {n} j', { n: Math.floor(s / 86400) });
  return t('le {date}', { date: formatDay(ms) });
}

// ─── Intensité du halo (0 → rien, 1 → aveuglant) ────────────────────────
// personne : racine de l'aura, 5000 (Divinité) = halo maximal
export const auraIntensity = (aura) => (aura <= 0 ? 0 : Math.max(0.06, Math.min(1, Math.sqrt(aura / 5000))));
// exploit : points de base, le parachute (50) = halo maximal
export const exploitIntensity = (base) => Math.min(1, base / 50);
