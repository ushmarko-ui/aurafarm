import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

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

// envoie une photo (uri locale) dans photos/<id du compte>/ et renvoie son lien public
export async function uploadPhoto(userId, uri, prefix) {
  let file = uri;
  try {
    file = await compress(uri, SIZES[prefix] || SIZES.exploit);
  } catch {
    // compression impossible (format rare) : on envoie l'original, le stockage limite de toute façon la taille
  }
  const buf = await (await fetch(file)).arrayBuffer();
  const path = `${userId}/${prefix}-${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('photos').upload(path, buf, { contentType: 'image/jpeg' });
  if (error) throw error;
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl;
}
