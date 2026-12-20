import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { t } from './i18n';

// Les deux valeurs viennent du fichier .env (voir .env.example).
// La clé « publishable » (ou « anon ») est faite pour être dans l'appli : ce n'est pas un secret.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

// Sans ces valeurs, l'appli affiche « Configuration manquante » (voir le README).
export const ONLINE = !!(url && key);

export const supabase = ONLINE
  ? createClient(url, key, {
      auth: {
        storage: AsyncStorage, // garde la session : on reste connecté en rouvrant l'appli
        autoRefreshToken: true,
        persistSession: true,
        // sur le site, la connexion Google revient avec la session dans l'adresse : on la lit
        detectSessionInUrl: Platform.OS === 'web',
      },
    })
  : null;

// sur téléphone, on ne rafraîchit la session que quand l'appli est ouverte
if (ONLINE && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

// Compression avant l'envoi : une photo de téléphone (3 à 8 Mo) devient un JPEG d'environ 200 à 400 Ko.
// Exploits : 1440 px de côté max, assez net pour un écran de téléphone ou de PC.
// Photo de profil : 480 px, elle ne s'affiche jamais en grand.
const SIZES = {
  exploit: { maxSide: 1440, quality: 0.72 },
  avatar: { maxSide: 480, quality: 0.75 },
};

async function compress(uri, { maxSide, quality }) {
  const probe = await ImageManipulator.manipulate(uri).renderAsync(); // pour connaître la taille d'origine
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(probe.width, probe.height) > maxSide) {
    // un seul côté donné : l'autre suit, les proportions sont gardées
    ctx.resize(probe.width >= probe.height ? { width: maxSide, height: null } : { width: null, height: maxSide });
  }
  const image = await ctx.renderAsync();
  const out = await image.saveAsync({ compress: quality, format: SaveFormat.JPEG });
  return out.uri;
}

// Limite du stockage (voir supabase/schema.sql) : une photo plus lourde est refusée.
const MAX_BYTES = 3 * 1024 * 1024;

// Site : compression avec un canvas, réglée pour rester sous la limite quoi qu'il arrive.
// (Les photos des téléphones récents font 12 à 50 mégapixels : c'est elles qui faisaient échouer l'envoi.)
async function compressWeb(uri, { maxSide, quality }) {
  const img = await new Promise((resolve, reject) => {
    const i = new window.Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('image illisible'));
    i.src = uri;
  });
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  let blob = null;
  for (let q = quality; q >= 0.3; q -= 0.14) {
    blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= MAX_BYTES) break;
  }
  canvas.width = 0; // libère la mémoire tout de suite (important sur téléphone)
  canvas.height = 0;
  if (!blob) throw new Error('compression impossible');
  return blob;
}

const isNetworkError = (e) => /failed to fetch|load failed|network/i.test((e && e.message) || '');

// envoie une photo (uri locale) dans photos/<id du compte>/ et renvoie son lien public
export async function uploadPhoto(userId, uri, prefix) {
  const size = SIZES[prefix] || SIZES.exploit;
  let body;
  if (Platform.OS === 'web') {
    try { body = await compressWeb(uri, size); } catch { body = await (await fetch(uri)).blob(); }
  } else {
    let file = uri;
    try { file = await compress(uri, size); } catch { /* format rare : on tente l'original */ }
    body = await (await fetch(file)).arrayBuffer();
  }
  if ((body.size ?? body.byteLength) > MAX_BYTES) {
    throw new Error(t('Cette photo est trop lourde. Choisis-en une autre, ou fais une capture d’écran de la photo.'));
  }
  // une coupure réseau d'une seconde ne doit pas faire perdre le post : on réessaie une fois
  for (let attempt = 0; ; attempt++) {
    const path = `${userId}/${prefix}-${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('photos').upload(path, body, { contentType: 'image/jpeg' });
    if (!error) return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl;
    if (attempt >= 1 || !isNetworkError(error)) {
      throw new Error(isNetworkError(error) ? t('L’envoi de la photo a échoué. Vérifie ta connexion et réessaie.') : error.message);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}
