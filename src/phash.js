import { Platform } from 'react-native';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import jpeg from 'jpeg-js';

// Empreinte d'une photo (« dHash », 64 bits) pour repérer une photo déjà postée.
// Deux versions de la même image (recompressée, redimensionnée, un peu recadrée ou retouchée)
// donnent presque la même empreinte. La comparaison se fait dans la base (fonction photo_seen).
//
// Méthode : image réduite en 9 × 8 gris, puis 1 bit par case : « plus claire que sa voisine de droite ? »
// On passe par 72 × 64 puis on fait la moyenne par blocs, pour que le site et l'appli trouvent la même chose.
const W = 72;
const H = 64;

function hashFromGray(gray) {
  // moyenne par blocs de 8 × 8 → 9 × 8
  const small = new Float64Array(9 * 8);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) small[Math.floor(y / 8) * 9 + Math.floor(x / 8)] += gray[y * W + x];
  }
  let h = 0n;
  let ones = 0;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const bit = small[y * 9 + x] > small[y * 9 + x + 1];
      h = (h << 1n) | (bit ? 1n : 0n);
      if (bit) ones++;
    }
  }
  // image presque unie (photo noire, ciel uni…) : empreinte pas fiable, on ne s'en sert pas
  if (ones < 8 || ones > 56) return null;
  return BigInt.asIntN(64, h).toString(); // en texte : la base la range dans un bigint
}

function toGray(rgba) {
  const gray = new Float64Array(W * H);
  for (let i = 0; i < W * H; i++) gray[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return gray;
}

async function grayWeb(uri) {
  const img = await new Promise((resolve, reject) => {
    const i = new window.Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('image illisible'));
    i.src = uri;
  });
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, W, H);
  return toGray(ctx.getImageData(0, 0, W, H).data);
}

async function grayNative(uri) {
  const ctx = ImageManipulator.manipulate(uri).resize({ width: W, height: H });
  const image = await ctx.renderAsync();
  const out = await image.saveAsync({ format: SaveFormat.JPEG, compress: 1, base64: true });
  const bin = atob(out.base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const { data } = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
  return toGray(data);
}

// renvoie l'empreinte en texte, ou null si elle n'a pas pu être calculée
export async function photoHash(uri) {
  try {
    return hashFromGray(Platform.OS === 'web' ? await grayWeb(uri) : await grayNative(uri));
  } catch {
    return null;
  }
}
